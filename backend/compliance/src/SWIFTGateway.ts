import EventEmitter from 'eventemitter3';
import { generateId, generateHash, timestamp } from '@hft/types';
import {
  SWIFTMessage,
  SWIFTPaymentTracker,
  SWIFTHop,
  Jurisdiction,
  JurisdictionRule,
  ComplianceCheckResult,
  ComplianceViolation
} from './types';

const SWIFT_BIC_CODES: Record<string, string> = {
  'BOFAUS3N': 'Bank of America',
  'CHASUS33': 'JPMorgan Chase',
  'CITIUS33': 'Citibank',
  'HSBCUS44': 'HSBC USA',
  'BARCGB22': 'Barclays',
  'DEUTDEFF': 'Deutsche Bank',
  'BNPFRPPA': 'BNP Paribas',
  'UBSWCHZH80': 'UBS',
  'ICBKCNBJ': 'ICBC China',
  'BKCHCNBJ': 'Bank of China',
  'CMBCCNBS': 'China Merchants Bank',
  'SPDBCNBS': 'Shanghai Pudong Dev Bank',
  'SMBCJPJT': 'Sumitomo Mitsui',
  'MIZUJPJT': 'Mizuho Bank',
  'BOTKJPJT': 'Bank of Tokyo-Mitsubishi'
};

const JURISDICTIONS: Jurisdiction[] = [
  {
    code: 'US',
    name: 'United States',
    region: 'North America',
    regulatoryBody: 'SEC / FinCEN / CFTC',
    active: true,
    rules: [
      {
        id: 'US-AML-001',
        category: 'aml',
        name: 'BSA/AML Transaction Monitoring',
        description: 'Monitor transactions exceeding $10,000 for suspicious activity reporting',
        threshold: 10000,
        parameters: { reportingThreshold: 10000, ctrRequired: true, sarThreshold: 5000 },
        severity: 'mandatory',
        version: '3.0',
        effectiveDate: 20240101
      },
      {
        id: 'US-KYC-001',
        category: 'kyc',
        name: 'CDD/EDD Requirements',
        description: 'Customer Due Diligence and Enhanced Due Diligence for high-risk customers',
        parameters: { minKYCLevel: 2, eddForPep: true, eddForHighRisk: true },
        severity: 'mandatory',
        version: '2.1',
        effectiveDate: 20240101
      },
      {
        id: 'US-TRD-001',
        category: 'trading',
        name: 'Reg NMS Order Protection',
        description: 'National Market System order protection rules',
        parameters: { tradeThroughProtection: true, bestExecution: true },
        severity: 'mandatory',
        version: '1.5',
        effectiveDate: 20240101
      },
      {
        id: 'US-CB-001',
        category: 'cross_border',
        name: 'OFAC Sanctions Screening',
        description: 'Screen all cross-border transactions against OFAC SDN list',
        parameters: { screeningRequired: true, blockedCountries: ['CU', 'IR', 'KP', 'SY'] },
        severity: 'mandatory',
        version: '4.0',
        effectiveDate: 20240101
      },
      {
        id: 'US-RPT-001',
        category: 'reporting',
        name: 'FinCEN SAR/CTR Reporting',
        description: 'Suspicious Activity Reports and Currency Transaction Reports',
        parameters: { ctrThreshold: 10000, sarFilingDays: 30, cbrFilingDays: 15 },
        severity: 'mandatory',
        version: '2.0',
        effectiveDate: 20240101
      }
    ]
  },
  {
    code: 'EU',
    name: 'European Union',
    region: 'Europe',
    regulatoryBody: 'ESMA / EBA / National FIs',
    active: true,
    rules: [
      {
        id: 'EU-AML-001',
        category: 'aml',
        name: 'AMLD6 Compliance',
        description: '6th Anti-Money Laundering Directive compliance',
        threshold: 10000,
        parameters: { reportingThreshold: 10000, travelRule: true, beneficialOwnership: true },
        severity: 'mandatory',
        version: '1.0',
        effectiveDate: 20240101
      },
      {
        id: 'EU-TRD-001',
        category: 'trading',
        name: 'MiFID II / MiFIR',
        description: 'Markets in Financial Instruments Directive compliance',
        parameters: { bestExecution: true, preTradeTransparency: true, postTradeTransparency: true, darkPoolCap: 0.5 },
        severity: 'mandatory',
        version: '2.0',
        effectiveDate: 20240101
      },
      {
        id: 'EU-CB-001',
        category: 'cross_border',
        name: 'EU Sanctions Regulation',
        description: 'EU consolidated sanctions list screening',
        parameters: { screeningRequired: true, restrictedEntities: [] },
        severity: 'mandatory',
        version: '3.0',
        effectiveDate: 20240101
      },
      {
        id: 'EU-RPT-001',
        category: 'reporting',
        name: 'EMIR Trade Reporting',
        description: 'European Market Infrastructure Regulation reporting',
        parameters: { tPlus1Reporting: true, uniqueTradeId: true },
        severity: 'mandatory',
        version: '1.2',
        effectiveDate: 20240101
      }
    ]
  },
  {
    code: 'UK',
    name: 'United Kingdom',
    region: 'Europe',
    regulatoryBody: 'FCA / PRA / NCA',
    active: true,
    rules: [
      {
        id: 'UK-AML-001',
        category: 'aml',
        name: 'MLR 2017 Compliance',
        description: 'Money Laundering Regulations 2017 (as amended)',
        threshold: 15000,
        parameters: { reportingThreshold: 15000, travelRule: true, riskBasedApproach: true },
        severity: 'mandatory',
        version: '1.5',
        effectiveDate: 20240101
      },
      {
        id: 'UK-TRD-001',
        category: 'trading',
        name: 'FCA Conduct Rules',
        description: 'Financial Conduct Authority conduct of business rules',
        parameters: { bestExecution: true, clientMoney: true, fairClear: true },
        severity: 'mandatory',
        version: '2.0',
        effectiveDate: 20240101
      }
    ]
  },
  {
    code: 'SG',
    name: 'Singapore',
    region: 'Asia Pacific',
    regulatoryBody: 'MAS',
    active: true,
    rules: [
      {
        id: 'SG-AML-001',
        category: 'aml',
        name: 'MAS AML/CFT Guidelines',
        description: 'Monetary Authority of Singapore AML/CFT guidelines',
        threshold: 20000,
        parameters: { reportingThreshold: 20000, travelRule: true, wireTransferRules: true },
        severity: 'mandatory',
        version: '2.0',
        effectiveDate: 20240101
      },
      {
        id: 'SG-TRD-001',
        category: 'trading',
        name: 'SFA Market Conduct',
        description: 'Securities and Futures Act market conduct rules',
        parameters: { marketAbuse: true, shortSellingDisclosure: true },
        severity: 'mandatory',
        version: '1.0',
        effectiveDate: 20240101
      }
    ]
  },
  {
    code: 'JP',
    name: 'Japan',
    region: 'Asia Pacific',
    regulatoryBody: 'FSA / JFSA',
    active: true,
    rules: [
      {
        id: 'JP-AML-001',
        category: 'aml',
        name: 'JFSA AML Guidelines',
        description: 'Japan Financial Services Agency AML/CFT guidelines',
        threshold: 3000000,
        parameters: { reportingThreshold: 3000000, suspiciousThreshold: 1000000 },
        severity: 'mandatory',
        version: '1.0',
        effectiveDate: 20240101
      }
    ]
  },
  {
    code: 'CN',
    name: 'China',
    region: 'Asia Pacific',
    regulatoryBody: 'PBOC / CSRC / SAFE',
    active: true,
    rules: [
      {
        id: 'CN-AML-001',
        category: 'aml',
        name: 'PBOC AML Regulations',
        description: 'People\'s Bank of China anti-money laundering regulations',
        threshold: 50000,
        parameters: { reportingThreshold: 50000, largeCashReporting: 50000, suspiciousReporting: true },
        severity: 'mandatory',
        version: '3.0',
        effectiveDate: 20240101
      },
      {
        id: 'CN-CB-001',
        category: 'cross_border',
        name: 'SAFE Foreign Exchange Controls',
        description: 'State Administration of Foreign Exchange cross-border controls',
        parameters: { annualQuota: 50000, qdiiRequired: true, registrationRequired: true },
        severity: 'mandatory',
        version: '2.0',
        effectiveDate: 20240101
      }
    ]
  }
];

export class SWIFTGateway extends EventEmitter {
  private messages: Map<string, SWIFTMessage>;
  private trackers: Map<string, SWIFTPaymentTracker>;
  private jurisdictionRegistry: Map<string, Jurisdiction>;
  private ruleEngine: JurisdictionRuleEngine;
  private connectedBICs: Set<string>;

  constructor() {
    super();
    this.messages = new Map();
    this.trackers = new Map();
    this.jurisdictionRegistry = new Map();
    this.ruleEngine = new JurisdictionRuleEngine();
    this.connectedBICs = new Set(Object.keys(SWIFT_BIC_CODES));

    for (const jurisdiction of JURISDICTIONS) {
      this.jurisdictionRegistry.set(jurisdiction.code, jurisdiction);
    }
  }

  sendMessage(params: {
    messageType: string;
    senderBIC: string;
    receiverBIC: string;
    amount: number;
    currency: string;
    senderAccount: string;
    receiverAccount: string;
    remittanceInfo?: string;
  }): SWIFTMessage {
    const uetr = generateId();

    const message: SWIFTMessage = {
      messageType: params.messageType,
      senderBIC: params.senderBIC,
      receiverBIC: params.receiverBIC,
      transactionReference: generateId().slice(0, 16),
      amount: params.amount,
      currency: params.currency,
      valueDate: new Date().toISOString().split('T')[0],
      senderAccount: params.senderAccount,
      receiverAccount: params.receiverAccount,
      remittanceInfo: params.remittanceInfo,
      timestamp: timestamp(),
      gpiTracker: {
        uetr,
        status: 'accepted',
        hops: [{
          bic: params.senderBIC,
          institutionName: SWIFT_BIC_CODES[params.senderBIC] || 'Unknown',
          timestamp: timestamp(),
          action: 'received',
          fees: 0
        }],
        totalFees: 0,
        estimatedArrival: timestamp() + 86400000
      }
    };

    this.messages.set(message.transactionReference, message);
    this.trackers.set(uetr, message.gpiTracker!);

    this.emit('messageSent', message);
    this.simulateGPITracking(message);

    return message;
  }

  private simulateGPITracking(message: SWIFTMessage): void {
    if (!message.gpiTracker) return;

    const senderCountry = this.bicToCountry(message.senderBIC);
    const receiverCountry = this.bicToCountry(message.receiverBIC);
    const isCrossBorder = senderCountry !== receiverCountry;

    const hops: SWIFTHop[] = [...message.gpiTracker.hops];

    if (isCrossBorder) {
      hops.push({
        bic: 'SWIFTHQ',
        institutionName: 'SWIFT Network',
        timestamp: timestamp() + 1000,
        action: 'validated',
        fees: message.amount * 0.001
      });
    }

    hops.push({
      bic: message.receiverBIC,
      institutionName: SWIFT_BIC_CODES[message.receiverBIC] || 'Unknown',
      timestamp: timestamp() + (isCrossBorder ? 3600000 : 300000),
      action: 'received',
      fees: message.amount * 0.0005
    });

    hops.push({
      bic: message.receiverBIC,
      institutionName: SWIFT_BIC_CODES[message.receiverBIC] || 'Unknown',
      timestamp: timestamp() + (isCrossBorder ? 7200000 : 600000),
      action: 'settled',
      fees: 0
    });

    message.gpiTracker.hops = hops;
    message.gpiTracker.status = 'completed';
    message.gpiTracker.totalFees = hops.reduce((sum, h) => sum + (h.fees || 0), 0);
    message.gpiTracker.estimatedArrival = hops[hops.length - 1].timestamp;

    this.emit('paymentCompleted', message);
  }

  trackPayment(uetr: string): SWIFTPaymentTracker | undefined {
    return this.trackers.get(uetr);
  }

  getMessage(transactionRef: string): SWIFTMessage | undefined {
    return this.messages.get(transactionRef);
  }

  getMessages(): SWIFTMessage[] {
    return Array.from(this.messages.values());
  }

  getJurisdiction(code: string): Jurisdiction | undefined {
    return this.jurisdictionRegistry.get(code);
  }

  getJurisdictions(): Jurisdiction[] {
    return Array.from(this.jurisdictionRegistry.values());
  }

  checkCrossBorderCompliance(
    senderJurisdiction: string,
    receiverJurisdiction: string,
    amount: number,
    currency: string,
    accountId: string
  ): ComplianceCheckResult[] {
    const results: ComplianceCheckResult[] = [];

    const senderRules = this.jurisdictionRegistry.get(senderJurisdiction);
    const receiverRules = this.jurisdictionRegistry.get(receiverJurisdiction);

    if (senderRules) {
      const crossBorderRules = senderRules.rules.filter(r =>
        r.category === 'cross_border' || r.category === 'aml'
      );
      for (const rule of crossBorderRules) {
        results.push(this.ruleEngine.evaluateRule(rule, { amount, currency, accountId, direction: 'outbound' }));
      }
    }

    if (receiverRules) {
      const crossBorderRules = receiverRules.rules.filter(r =>
        r.category === 'cross_border' || r.category === 'aml'
      );
      for (const rule of crossBorderRules) {
        results.push(this.ruleEngine.evaluateRule(rule, { amount, currency, accountId, direction: 'inbound' }));
      }
    }

    return results;
  }

  private bicToCountry(bic: string): string {
    const code = bic.slice(4, 6);
    const countryMap: Record<string, string> = {
      'US': 'US', 'GB': 'UK', 'DE': 'EU', 'FR': 'EU',
      'CH': 'EU', 'CN': 'CN', 'JP': 'JP', 'SG': 'SG'
    };
    return countryMap[code] || code;
  }

  getConnectedInstitutions(): { bic: string; name: string }[] {
    return Object.entries(SWIFT_BIC_CODES).map(([bic, name]) => ({ bic, name }));
  }
}

export class JurisdictionRuleEngine {
  evaluateRule(
    rule: JurisdictionRule,
    context: { amount: number; currency: string; accountId: string; direction: string }
  ): ComplianceCheckResult {
    const violations: ComplianceViolation[] = [];
    let passed = true;
    let score = 100;

    switch (rule.category) {
      case 'aml':
        if (rule.threshold && context.amount >= rule.threshold) {
          const ctrRequired = rule.parameters.ctrRequired || rule.parameters.reportingThreshold;
          if (ctrRequired && context.amount >= (rule.parameters.reportingThreshold as number || rule.threshold)) {
            violations.push({
              ruleId: rule.id,
              severity: 'medium',
              description: `Transaction ${context.amount} ${context.currency} exceeds reporting threshold ${rule.threshold}`,
              accountId: context.accountId,
              evidence: { amount: context.amount, threshold: rule.threshold, currency: context.currency },
              remediation: 'File CTR/SAR report within required timeframe'
            });
            score -= 20;
          }
        }
        break;

      case 'cross_border':
        if (rule.parameters.screeningRequired) {
          const blocked = rule.parameters.blockedCountries as string[] || [];
          if (blocked.length > 0) {
            violations.push({
              ruleId: rule.id,
              severity: 'high',
              description: `Cross-border ${context.direction} transaction requires sanctions screening`,
              accountId: context.accountId,
              evidence: { blockedCountries: blocked, direction: context.direction },
              remediation: 'Complete OFAC/EU sanctions screening before processing'
            });
            score -= 30;
          }
        }
        if (rule.parameters.annualQuota) {
          violations.push({
            ruleId: rule.id,
            severity: 'medium',
            description: `Cross-border transfer subject to annual quota: ${rule.parameters.annualQuota} ${context.currency}`,
            accountId: context.accountId,
            evidence: { annualQuota: rule.parameters.annualQuota, amount: context.amount },
            remediation: 'Verify remaining annual quota before processing'
          });
          score -= 10;
        }
        break;

      case 'kyc':
        if (rule.parameters.minKYCLevel) {
          violations.push({
            ruleId: rule.id,
            severity: 'high',
            description: `Minimum KYC level ${rule.parameters.minKYCLevel} required`,
            accountId: context.accountId,
            evidence: { requiredLevel: rule.parameters.minKYCLevel },
            remediation: 'Upgrade account KYC verification level'
          });
          score -= 25;
        }
        break;

      case 'trading':
        if (rule.parameters.bestExecution) {
          passed = true;
          score -= 5;
        }
        break;

      case 'reporting':
        if (rule.parameters.tPlus1Reporting) {
          passed = true;
          violations.push({
            ruleId: rule.id,
            severity: 'low',
            description: 'T+1 trade reporting required',
            accountId: context.accountId,
            evidence: {},
            remediation: 'Ensure trade is reported within T+1 deadline'
          });
          score -= 5;
        }
        break;
    }

    if (violations.length === 0 && passed) {
      score = 100;
    }

    return {
      jurisdiction: rule.id.split('-')[0],
      ruleId: rule.id,
      passed: violations.filter(v => v.severity === 'high' || v.severity === 'critical').length === 0,
      score: Math.max(0, score),
      details: violations.length > 0
        ? `${violations.length} violation(s) detected for rule ${rule.name}`
        : `Compliant with ${rule.name}`,
      violations,
      timestamp: timestamp()
    };
  }

  evaluateAllRules(
    jurisdictionCode: string,
    jurisdictions: Map<string, Jurisdiction>,
    context: { amount: number; currency: string; accountId: string; direction: string }
  ): ComplianceCheckResult[] {
    const jurisdiction = jurisdictions.get(jurisdictionCode);
    if (!jurisdiction) return [];

    return jurisdiction.rules.map(rule => this.evaluateRule(rule, context));
  }
}
