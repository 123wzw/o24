import { Trade, Transaction, Alert } from '@hft/types';

export interface DetectionRule {
  id: string;
  name: string;
  type: Alert['type'];
  severity: Alert['severity'];
  enabled: boolean;
  parameters: Record<string, number>;
}

export interface AccountActivity {
  accountId: string;
  trades: Trade[];
  transactions: Transaction[];
  orderCount: number;
  cancelCount: number;
  volume24h: number;
  firstSeen: number;
  lastSeen: number;
}

export interface WindowData {
  trades: Trade[];
  transactions: Transaction[];
  startTime: number;
  endTime: number;
}

export interface MarketManipulationEvidence {
  priceDeviation: number;
  volumeSpike: number;
  orderBookImbalance: number;
  washTradeScore: number;
  spoofingScore: number;
}

export interface MoneyLaunderingEvidence {
  structuringScore: number;
  layeringScore: number;
  integrationScore: number;
  unusualFlowPattern: boolean;
  highRiskJurisdiction: boolean;
}

export interface DetectionResult {
  ruleId: string;
  accountId: string;
  alertId: string;
  type: Alert['type'];
  severity: Alert['severity'];
  description: string;
  evidence: Record<string, unknown>;
  timestamp: number;
}

export interface SurveillanceStats {
  totalAlerts: number;
  alertsByType: Record<string, number>;
  alertsBySeverity: Record<string, number>;
  monitoredAccounts: number;
  monitoredTrades: number;
  falsePositiveRate: number;
  avgDetectionTime: number;
}
