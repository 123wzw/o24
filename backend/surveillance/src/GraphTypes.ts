import { Trade, Transaction } from '@hft/types';
import { timestamp } from '@hft/types';

export interface GraphNode {
  id: string;
  type: 'account' | 'exchange' | 'contract';
  metadata: Record<string, unknown>;
  metrics: NodeMetrics;
}

export interface NodeMetrics {
  degree: number;
  inDegree: number;
  outDegree: number;
  betweennessCentrality: number;
  eigenvectorCentrality: number;
  clusteringCoeff: number;
  totalVolume: number;
  tradeCount: number;
}

export interface GraphEdge {
  from: string;
  to: string;
  weight: number;
  type: 'trade' | 'transfer' | 'contract_call';
  timestamp: number;
  metadata: Record<string, unknown>;
}

export interface Community {
  id: string;
  nodes: Set<string>;
  modularity: number;
  riskScore: number;
  labels: string[];
}

export interface AnomalyScore {
  accountId: string;
  score: number;
  factors: AnomalyFactor[];
  timestamp: number;
}

export interface AnomalyFactor {
  name: string;
  contribution: number;
  description: string;
  evidence: Record<string, unknown>;
}

export interface FlashCrashEvent {
  symbol: string;
  startTime: number;
  endTime: number;
  priceDrop: number;
  recoveryTime: number;
  volumeSpike: number;
  suspiciousAccounts: string[];
  severity: 'low' | 'medium' | 'high' | 'critical';
  confidence: number;
}

export interface NetworkPattern {
  type: 'circular_flow' | 'star_pattern' | 'chain_layering' | 'coordinated_trading';
  accounts: string[];
  confidence: number;
  description: string;
  evidence: Record<string, unknown>;
}

export interface GraphAnalyticsResult {
  communities: Community[];
  anomalies: AnomalyScore[];
  patterns: NetworkPattern[];
  flashCrashes: FlashCrashEvent[];
  highRiskAccounts: string[];
  graphMetrics: GlobalGraphMetrics;
}

export interface GlobalGraphMetrics {
  nodeCount: number;
  edgeCount: number;
  avgDegree: number;
  density: number;
  avgClusteringCoeff: number;
  connectedComponents: number;
  modularity: number;
}
