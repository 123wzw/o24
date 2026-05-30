import { Trade, Transaction, Alert, generateId, timestamp } from '@hft/types';
import { DetectionRule, AccountActivity, DetectionResult } from './types';

export class DetectionRules {
  private rules: Map<string, DetectionRule>;

  constructor() {
    this.rules = new Map();
    this.initializeDefaultRules();
  }

  private initializeDefaultRules(): void {
    this.addRule({
      id: 'wash_trade_001',
      name: 'Wash Trading Detection',
      type: 'wash_trading',
      severity: 'high',
      enabled: true,
      parameters: {
        minTrades: 5,
        timeWindowMs: 3600000,
        selfTradeThreshold: 0.8
      }
    });

    this.addRule({
      id: 'spoofing_001',
      name: 'Order Book Spoofing Detection',
      type: 'spoofing',
      severity: 'high',
      enabled: true,
      parameters: {
        orderCancelRatio: 0.9,
        minOrders: 10,
        timeWindowMs: 300000
      }
    });

    this.addRule({
      id: 'ml_structuring_001',
      name: 'Structuring Detection (Smurfing)',
      type: 'money_laundering',
      severity: 'medium',
      enabled: true,
      parameters: {
        thresholdAmount: 10000,
        minTransactions: 5,
        timeWindowMs: 86400000
      }
    });

    this.addRule({
      id: 'market_manip_001',
      name: 'Pump and Dump Detection',
      type: 'market_manipulation',
      severity: 'critical',
      enabled: true,
      parameters: {
        priceSpikePercent: 20,
        volumeIncrease: 5,
        timeWindowMs: 3600000
      }
    });

    this.addRule({
      id: 'insider_001',
      name: 'Insider Trading Detection',
      type: 'insider_trading',
      severity: 'critical',
      enabled: true,
      parameters: {
        abnormalVolume: 3,
        newsWindowMs: 86400000
      }
    });
  }

  addRule(rule: DetectionRule): void {
    this.rules.set(rule.id, rule);
  }

  getRule(id: string): DetectionRule | undefined {
    return this.rules.get(id);
  }

  getAllRules(): DetectionRule[] {
    return Array.from(this.rules.values());
  }

  enableRule(id: string): boolean {
    const rule = this.rules.get(id);
    if (rule) {
      rule.enabled = true;
      return true;
    }
    return false;
  }

  disableRule(id: string): boolean {
    const rule = this.rules.get(id);
    if (rule) {
      rule.enabled = false;
      return true;
    }
    return false;
  }

  detectWashTrading(
    accountActivity: AccountActivity,
    relatedAccounts: Set<string>
  ): DetectionResult | null {
    const rule = this.rules.get('wash_trade_001');
    if (!rule || !rule.enabled) return null;

    const { minTrades, timeWindowMs, selfTradeThreshold } = rule.parameters;
    const now = timestamp();
    
    const recentTrades = accountActivity.trades.filter(
      t => t.createdAt > now - timeWindowMs
    );

    if (recentTrades.length < minTrades) return null;

    let selfTradeCount = 0;
    for (const trade of recentTrades) {
      if (relatedAccounts.has(trade.buyerAccountId) && relatedAccounts.has(trade.sellerAccountId)) {
        selfTradeCount++;
      }
    }

    const selfTradeRatio = selfTradeCount / recentTrades.length;
    
    if (selfTradeRatio >= selfTradeThreshold) {
      return {
        ruleId: rule.id,
        accountId: accountActivity.accountId,
        alertId: generateId(),
        type: rule.type,
        severity: rule.severity,
        description: `Detected potential wash trading: ${selfTradeCount} of ${recentTrades.length} trades involve related accounts`,
        evidence: {
          selfTradeCount,
          totalTrades: recentTrades.length,
          selfTradeRatio,
          relatedAccounts: Array.from(relatedAccounts),
          timeWindowMs
        },
        timestamp: now
      };
    }

    return null;
  }

  detectSpoofing(accountActivity: AccountActivity): DetectionResult | null {
    const rule = this.rules.get('spoofing_001');
    if (!rule || !rule.enabled) return null;

    const { orderCancelRatio, minOrders, timeWindowMs } = rule.parameters;
    const now = timestamp();

    const totalOrders = accountActivity.orderCount;
    if (totalOrders < minOrders) return null;

    const cancelRatio = accountActivity.cancelCount / totalOrders;
    
    if (cancelRatio >= orderCancelRatio) {
      return {
        ruleId: rule.id,
        accountId: accountActivity.accountId,
        alertId: generateId(),
        type: rule.type,
        severity: rule.severity,
        description: `Detected potential spoofing: ${(cancelRatio * 100).toFixed(1)}% order cancellation rate`,
        evidence: {
          orderCount: accountActivity.orderCount,
          cancelCount: accountActivity.cancelCount,
          cancelRatio,
          timeWindowMs
        },
        timestamp: now
      };
    }

    return null;
  }

  detectStructuring(transactions: Transaction[], accountId: string): DetectionResult | null {
    const rule = this.rules.get('ml_structuring_001');
    if (!rule || !rule.enabled) return null;

    const { thresholdAmount, minTransactions, timeWindowMs } = rule.parameters;
    const now = timestamp();

    const recentTx = transactions.filter(
      t => (t.from === accountId || t.to === accountId) &&
           t.timestamp > now - timeWindowMs &&
           t.amount < thresholdAmount &&
           t.amount > thresholdAmount * 0.5
    );

    if (recentTx.length >= minTransactions) {
      const totalAmount = recentTx.reduce((sum, t) => sum + t.amount, 0);
      
      return {
        ruleId: rule.id,
        accountId,
        alertId: generateId(),
        type: rule.type,
        severity: rule.severity,
        description: `Detected potential structuring: ${recentTx.length} transactions totaling $${totalAmount.toFixed(2)}`,
        evidence: {
          transactionCount: recentTx.length,
          totalAmount,
          avgAmount: totalAmount / recentTx.length,
          thresholdAmount,
          timeWindowMs
        },
        timestamp: now
      };
    }

    return null;
  }

  detectPumpAndDump(
    trades: Trade[],
    symbol: string,
    historicalPrices: number[]
  ): DetectionResult | null {
    const rule = this.rules.get('market_manip_001');
    if (!rule || !rule.enabled) return null;

    const { priceSpikePercent, volumeIncrease, timeWindowMs } = rule.parameters;
    const now = timestamp();

    const recentTrades = trades.filter(t => t.symbol === symbol && t.createdAt > now - timeWindowMs);
    
    if (recentTrades.length < 10) return null;

    const prices = recentTrades.map(t => t.price);
    const minPrice = Math.min(...prices);
    const maxPrice = Math.max(...prices);
    const priceChange = ((maxPrice - minPrice) / minPrice) * 100;

    const recentVolume = recentTrades.reduce((sum, t) => sum + t.quantity, 0);
    const historicalAvgVolume = historicalPrices.length > 0 
      ? recentVolume / historicalPrices.length * 24 
      : recentVolume;

    if (priceChange >= priceSpikePercent && recentVolume > historicalAvgVolume * volumeIncrease) {
      const potentialAccounts = new Set<string>();
      recentTrades.forEach(t => {
        potentialAccounts.add(t.buyerAccountId);
        potentialAccounts.add(t.sellerAccountId);
      });

      return {
        ruleId: rule.id,
        accountId: 'SYSTEM',
        alertId: generateId(),
        type: rule.type,
        severity: rule.severity,
        description: `Detected potential pump and dump on ${symbol}: ${priceChange.toFixed(2)}% price change`,
        evidence: {
          symbol,
          priceChangePercent: priceChange,
          recentVolume,
          historicalAvgVolume,
          volumeRatio: recentVolume / historicalAvgVolume,
          involvedAccounts: Array.from(potentialAccounts),
          timeWindowMs
        },
        timestamp: now
      };
    }

    return null;
  }

  detectUnusualFlow(transactions: Transaction[], accountId: string): DetectionResult | null {
    const now = timestamp();
    const dayAgo = now - 86400000;

    const accountTx = transactions.filter(
      t => (t.from === accountId || t.to === accountId) && t.timestamp > dayAgo
    );

    if (accountTx.length < 3) return null;

    const totalInflow = accountTx.filter(t => t.to === accountId).reduce((sum, t) => sum + t.amount, 0);
    const totalOutflow = accountTx.filter(t => t.from === accountId).reduce((sum, t) => sum + t.amount, 0);
    
    const flowRatio = Math.abs(totalInflow - totalOutflow) / Math.max(totalInflow, totalOutflow, 1);

    if (flowRatio > 0.9 && totalInflow > 10000 && totalOutflow > 10000) {
      return {
        ruleId: 'ml_flow_001',
        accountId,
        alertId: generateId(),
        type: 'money_laundering',
        severity: 'high',
        description: `Detected unusual transaction flow pattern: rapid turnover of funds`,
        evidence: {
          totalInflow,
          totalOutflow,
          flowRatio,
          transactionCount: accountTx.length
        },
        timestamp: now
      };
    }

    return null;
  }
}