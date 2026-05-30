import EventEmitter from 'eventemitter3';
import { Trade, Transaction, Alert, timestamp } from '@hft/types';
import { Ledger } from '@hft/blockchain';
import { DetectionRules } from './DetectionRules';
import { AIAnomalyDetector } from './AIAnomalyDetector';
import { AccountActivity, SurveillanceStats, DetectionResult } from './types';
import { GraphAnalyticsResult } from './GraphTypes';

export class SurveillanceEngine extends EventEmitter {
  private detectionRules: DetectionRules;
  private aiDetector: AIAnomalyDetector;
  private ledger: Ledger;
  private alerts: Alert[];
  private accountActivities: Map<string, AccountActivity>;
  private tradeHistory: Trade[];
  private transactionHistory: Transaction[];
  private relatedAccounts: Map<string, Set<string>>;
  private scanInterval?: NodeJS.Timeout;
  private aiAnalysisInterval?: NodeJS.Timeout;
  private lastAIAnalysis: GraphAnalyticsResult | null;

  constructor(ledger: Ledger) {
    super();
    this.ledger = ledger;
    this.detectionRules = new DetectionRules();
    this.aiDetector = new AIAnomalyDetector();
    this.alerts = [];
    this.accountActivities = new Map();
    this.tradeHistory = [];
    this.transactionHistory = [];
    this.relatedAccounts = new Map();
    this.lastAIAnalysis = null;
    this.setupEventListeners();
  }

  private setupEventListeners(): void {
    this.ledger.on('transactionAdded', (tx: Transaction) => {
      this.transactionHistory.push(tx);
      this.processTransaction(tx);
    });
  }

  addTrade(trade: Trade): void {
    this.tradeHistory.push(trade);
    this.updateAccountActivity(trade.buyerAccountId, trade);
    this.updateAccountActivity(trade.sellerAccountId, trade);
    this.aiDetector.addTrade(trade);
  }

  private updateAccountActivity(accountId: string, trade: Trade): void {
    let activity = this.accountActivities.get(accountId);
    if (!activity) {
      activity = {
        accountId,
        trades: [],
        transactions: [],
        orderCount: 0,
        cancelCount: 0,
        volume24h: 0,
        firstSeen: timestamp(),
        lastSeen: timestamp()
      };
      this.accountActivities.set(accountId, activity);
    }
    
    activity.trades.push(trade);
    activity.lastSeen = timestamp();
    activity.volume24h += trade.quantity * trade.price;
  }

  addOrderActivity(accountId: string, isCancel: boolean = false): void {
    let activity = this.accountActivities.get(accountId);
    if (!activity) {
      activity = {
        accountId,
        trades: [],
        transactions: [],
        orderCount: 0,
        cancelCount: 0,
        volume24h: 0,
        firstSeen: timestamp(),
        lastSeen: timestamp()
      };
      this.accountActivities.set(accountId, activity);
    }
    
    if (isCancel) {
      activity.cancelCount++;
    } else {
      activity.orderCount++;
    }
  }

  private processTransaction(tx: Transaction): void {
    const accounts = [tx.from, tx.to];
    
    for (const accountId of accounts) {
      if (accountId === 'SYSTEM') continue;
      
      let activity = this.accountActivities.get(accountId);
      if (!activity) {
        activity = {
          accountId,
          trades: [],
          transactions: [],
          orderCount: 0,
          cancelCount: 0,
          volume24h: 0,
          firstSeen: timestamp(),
          lastSeen: timestamp()
        };
        this.accountActivities.set(accountId, activity);
      }
      activity.transactions.push(tx);
      activity.lastSeen = timestamp();
    }
  }

  linkRelatedAccounts(account1: string, account2: string): void {
    let related1 = this.relatedAccounts.get(account1);
    let related2 = this.relatedAccounts.get(account2);
    
    if (!related1) {
      related1 = new Set([account1]);
      this.relatedAccounts.set(account1, related1);
    }
    if (!related2) {
      related2 = new Set([account2]);
      this.relatedAccounts.set(account2, related2);
    }
    
    related1.add(account2);
    related2.add(account1);
    
    const merged = new Set([...related1, ...related2]);
    for (const account of merged) {
      this.relatedAccounts.set(account, merged);
    }
  }

  scanForViolations(): Alert[] {
    const newAlerts: Alert[] = [];

    for (const [accountId, activity] of this.accountActivities) {
      const related = this.relatedAccounts.get(accountId) || new Set([accountId]);
      
      const washTradeResult = this.detectionRules.detectWashTrading(activity, related);
      if (washTradeResult) {
        const alert = this.createAlert(washTradeResult);
        newAlerts.push(alert);
      }

      const spoofingResult = this.detectionRules.detectSpoofing(activity);
      if (spoofingResult) {
        const alert = this.createAlert(spoofingResult);
        newAlerts.push(alert);
      }

      const structuringResult = this.detectionRules.detectStructuring(
        this.transactionHistory,
        accountId
      );
      if (structuringResult) {
        const alert = this.createAlert(structuringResult);
        newAlerts.push(alert);
      }

      const flowResult = this.detectionRules.detectUnusualFlow(
        this.transactionHistory,
        accountId
      );
      if (flowResult) {
        const alert = this.createAlert(flowResult);
        newAlerts.push(alert);
      }
    }

    const symbols = [...new Set(this.tradeHistory.map(t => t.symbol))];
    for (const symbol of symbols) {
      const historicalPrices = this.getHistoricalPrices(symbol, 24);
      const pumpDumpResult = this.detectionRules.detectPumpAndDump(
        this.tradeHistory,
        symbol,
        historicalPrices
      );
      if (pumpDumpResult) {
        const alert = this.createAlert(pumpDumpResult);
        newAlerts.push(alert);
      }
    }

    for (const alert of newAlerts) {
      this.alerts.push(alert);
      this.emit('alert', alert);
    }

    return newAlerts;
  }

  private getHistoricalPrices(symbol: string, hours: number): number[] {
    const cutoff = timestamp() - hours * 3600000;
    return this.tradeHistory
      .filter(t => t.symbol === symbol && t.createdAt > cutoff)
      .map(t => t.price);
  }

  private createAlert(result: DetectionResult): Alert {
    const alert: Alert = {
      id: result.alertId,
      type: result.type,
      severity: result.severity,
      accountId: result.accountId,
      description: result.description,
      evidence: result.evidence,
      timestamp: result.timestamp,
      status: 'open'
    };
    return alert;
  }

  startRealTimeMonitoring(intervalMs: number = 5000): void {
    this.scanInterval = setInterval(() => {
      this.scanForViolations();
    }, intervalMs);
  }

  stopRealTimeMonitoring(): void {
    if (this.scanInterval) {
      clearInterval(this.scanInterval);
      this.scanInterval = undefined;
    }
  }

  getAlerts(
    status?: Alert['status'],
    type?: Alert['type'],
    severity?: Alert['severity'],
    limit: number = 100
  ): Alert[] {
    let filtered = [...this.alerts];
    
    if (status) {
      filtered = filtered.filter(a => a.status === status);
    }
    if (type) {
      filtered = filtered.filter(a => a.type === type);
    }
    if (severity) {
      filtered = filtered.filter(a => a.severity === severity);
    }
    
    return filtered.slice(-limit).reverse();
  }

  updateAlertStatus(alertId: string, status: Alert['status']): boolean {
    const alert = this.alerts.find(a => a.id === alertId);
    if (alert) {
      alert.status = status;
      return true;
    }
    return false;
  }

  getStats(): SurveillanceStats {
    const alertsByType: Record<string, number> = {};
    const alertsBySeverity: Record<string, number> = {};

    for (const alert of this.alerts) {
      alertsByType[alert.type] = (alertsByType[alert.type] || 0) + 1;
      alertsBySeverity[alert.severity] = (alertsBySeverity[alert.severity] || 0) + 1;
    }

    return {
      totalAlerts: this.alerts.length,
      alertsByType,
      alertsBySeverity,
      monitoredAccounts: this.accountActivities.size,
      monitoredTrades: this.tradeHistory.length,
      falsePositiveRate: 0,
      avgDetectionTime: 0
    };
  }

  getAccountActivity(accountId: string): AccountActivity | undefined {
    return this.accountActivities.get(accountId);
  }

  getDetectionRules() {
    return this.detectionRules;
  }

  runAIAnalysis(): GraphAnalyticsResult {
    const result = this.aiDetector.runFullAnalysis();
    this.lastAIAnalysis = result;

    const aiAlerts = this.aiDetector.generateAlerts(result);
    for (const alert of aiAlerts) {
      this.alerts.push(alert);
      this.emit('alert', alert);
    }

    return result;
  }

  getAIAnalysis(): GraphAnalyticsResult | null {
    return this.lastAIAnalysis;
  }

  getAIDetector(): AIAnomalyDetector {
    return this.aiDetector;
  }

  startAIAnalysis(intervalMs: number = 30000): void {
    this.aiAnalysisInterval = setInterval(() => {
      this.runAIAnalysis();
    }, intervalMs);
  }

  stopAIAnalysis(): void {
    if (this.aiAnalysisInterval) {
      clearInterval(this.aiAnalysisInterval);
      this.aiAnalysisInterval = undefined;
    }
  }

  detectFlashCrash(symbol: string) {
    return this.aiDetector.detectFlashCrash(symbol);
  }

  startFullMonitoring(ruleIntervalMs: number = 5000, aiIntervalMs: number = 30000): void {
    this.startRealTimeMonitoring(ruleIntervalMs);
    this.startAIAnalysis(aiIntervalMs);
  }

  stopFullMonitoring(): void {
    this.stopRealTimeMonitoring();
    this.stopAIAnalysis();
  }
}
