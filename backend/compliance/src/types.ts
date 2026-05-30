export interface ComplianceTypes {
  DataFingerprint: DataFingerprint;
  OffChainBatch: OffChainBatch;
  Jurisdiction: Jurisdiction;
  JurisdictionRule: JurisdictionRule;
  ComplianceCheckResult: ComplianceCheckResult;
  SWIFTMessage: SWIFTMessage;
  SWIFTPaymentTracker: SWIFTPaymentTracker;
  SandboxSimulation: SandboxSimulation;
  SandboxResult: SandboxResult;
  ComplianceReport: ComplianceReport;
  ComplianceReportSection: ComplianceReportSection;
}

export interface DataFingerprint {
  id: string;
  dataType: 'trade' | 'transaction' | 'order' | 'kyc' | 'surveillance';
  dataHash: string;
  merkleRoot: string;
  batchId: string;
  timestamp: number;
  dataSize: number;
  recordCount: number;
  metadata: Record<string, unknown>;
}

export interface OffChainBatch {
  id: string;
  dataType: DataFingerprint['dataType'];
  records: unknown[];
  fingerprint: DataFingerprint;
  createdAt: number;
  committedAt?: number;
  blockNumber?: number;
  status: 'pending' | 'committed' | 'verified';
}

export interface Jurisdiction {
  code: string;
  name: string;
  region: string;
  regulatoryBody: string;
  rules: JurisdictionRule[];
  active: boolean;
}

export interface JurisdictionRule {
  id: string;
  category: 'aml' | 'kyc' | 'reporting' | 'trading' | 'capital' | 'cross_border';
  name: string;
  description: string;
  threshold?: number;
  parameters: Record<string, unknown>;
  severity: 'advisory' | 'mandatory' | 'prohibited';
  version: string;
  effectiveDate: number;
}

export interface ComplianceCheckResult {
  jurisdiction: string;
  ruleId: string;
  passed: boolean;
  score: number;
  details: string;
  violations: ComplianceViolation[];
  timestamp: number;
}

export interface ComplianceViolation {
  ruleId: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  accountId?: string;
  evidence: Record<string, unknown>;
  remediation: string;
}

export interface SWIFTMessage {
  messageType: string;
  senderBIC: string;
  receiverBIC: string;
  transactionReference: string;
  amount: number;
  currency: string;
  valueDate: string;
  senderAccount: string;
  receiverAccount: string;
  remittanceInfo?: string;
  gpiTracker?: SWIFTPaymentTracker;
  timestamp: number;
}

export interface SWIFTPaymentTracker {
  uetr: string;
  status: 'accepted' | 'in_transit' | 'completed' | 'rejected' | 'returned';
  hops: SWIFTHop[];
  totalFees: number;
  estimatedArrival: number;
}

export interface SWIFTHop {
  bic: string;
  institutionName: string;
  timestamp: number;
  action: 'received' | 'validated' | 'forwarded' | 'settled' | 'rejected';
  fees?: number;
  duration?: number;
}

export interface SandboxSimulation {
  id: string;
  name: string;
  description: string;
  jurisdiction: string;
  ruleIds: string[];
  scenario: SandboxScenario;
  status: 'draft' | 'running' | 'completed' | 'failed';
  createdAt: number;
  completedAt?: number;
  result?: SandboxResult;
}

export interface SandboxScenario {
  tradeVolume: number;
  accountCount: number;
  avgTradeSize: number;
  crossBorderRatio: number;
  timeHorizon: number;
  marketConditions: 'normal' | 'volatile' | 'crisis';
  customRules?: JurisdictionRule[];
}

export interface SandboxResult {
  simulationId: string;
  complianceScore: number;
  violations: ComplianceViolation[];
  impactAssessment: ImpactAssessment;
  recommendations: string[];
  executionTime: number;
  scenariosTested: number;
  rulesEvaluated: number;
}

export interface ImpactAssessment {
  affectedTrades: number;
  affectedAccounts: number;
  estimatedCostIncrease: number;
  tpsImpact: number;
  complianceCostRatio: number;
  riskReduction: number;
}

export interface ComplianceReport {
  id: string;
  title: string;
  jurisdiction: string;
  period: { start: number; end: number };
  generatedAt: number;
  sections: ComplianceReportSection[];
  overallScore: number;
  summary: string;
  signOff: {
    generatedBy: string;
    reviewedBy?: string;
    approvedBy?: string;
  };
}

export interface ComplianceReportSection {
  title: string;
  category: 'summary' | 'aml' | 'kyc' | 'trading' | 'cross_border' | 'recommendations';
  content: string;
  metrics: Record<string, number>;
  status: 'pass' | 'warning' | 'fail';
}
