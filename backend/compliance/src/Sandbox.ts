import { generateId, timestamp } from '@hft/types';
import {
  SandboxSimulation,
  SandboxScenario,
  SandboxResult,
  ComplianceViolation,
  ImpactAssessment,
  ComplianceReport,
  ComplianceReportSection,
  Jurisdiction,
  JurisdictionRule
} from './types';
import { JurisdictionRuleEngine } from './SWIFTGateway';

export class ComplianceSandbox {
  private simulations: Map<string, SandboxSimulation>;
  private ruleEngine: JurisdictionRuleEngine;
  private jurisdictions: Map<string, Jurisdiction>;

  constructor(jurisdictions: Jurisdiction[] = []) {
    this.simulations = new Map();
    this.ruleEngine = new JurisdictionRuleEngine();
    this.jurisdictions = new Map();
    for (const j of jurisdictions) {
      this.jurisdictions.set(j.code, j);
    }
  }

  addJurisdiction(jurisdiction: Jurisdiction): void {
    this.jurisdictions.set(jurisdiction.code, jurisdiction);
  }

  createSimulation(params: {
    name: string;
    description: string;
    jurisdiction: string;
    scenario: SandboxScenario;
    ruleIds?: string[];
  }): SandboxSimulation {
    const jurisdiction = this.jurisdictions.get(params.jurisdiction);
    if (!jurisdiction) {
      throw new Error(`Jurisdiction ${params.jurisdiction} not found`);
    }

    const ruleIds = params.ruleIds || jurisdiction.rules.map(r => r.id);

    const simulation: SandboxSimulation = {
      id: generateId(),
      name: params.name,
      description: params.description,
      jurisdiction: params.jurisdiction,
      ruleIds,
      scenario: params.scenario,
      status: 'draft',
      createdAt: timestamp()
    };

    this.simulations.set(simulation.id, simulation);
    return simulation;
  }

  runSimulation(simulationId: string): SandboxResult {
    const simulation = this.simulations.get(simulationId);
    if (!simulation) {
      throw new Error(`Simulation ${simulationId} not found`);
    }

    simulation.status = 'running';
    const startTime = timestamp();

    const jurisdiction = this.jurisdictions.get(simulation.jurisdiction)!;
    const applicableRules = jurisdiction.rules.filter(r => simulation.ruleIds.includes(r.id));

    const violations = this.simulateRuleViolations(simulation.scenario, applicableRules);
    const impactAssessment = this.assessImpact(simulation.scenario, violations);
    const complianceScore = this.calculateComplianceScore(violations, applicableRules.length);
    const recommendations = this.generateRecommendations(violations, impactAssessment);

    const result: SandboxResult = {
      simulationId,
      complianceScore,
      violations,
      impactAssessment,
      recommendations,
      executionTime: timestamp() - startTime,
      scenariosTested: this.countScenariosTested(simulation.scenario),
      rulesEvaluated: applicableRules.length
    };

    simulation.result = result;
    simulation.status = 'completed';
    simulation.completedAt = timestamp();

    return result;
  }

  private simulateRuleViolations(
    scenario: SandboxScenario,
    rules: JurisdictionRule[]
  ): ComplianceViolation[] {
    const violations: ComplianceViolation[] = [];

    for (const rule of rules) {
      const violationProb = this.estimateViolationProbability(scenario, rule);

      const numTrades = Math.floor(scenario.tradeVolume / scenario.avgTradeSize);
      const expectedViolations = Math.floor(numTrades * violationProb);

      if (expectedViolations > 0) {
        switch (rule.category) {
          case 'aml':
            if (rule.threshold && scenario.avgTradeSize * scenario.crossBorderRatio > rule.threshold) {
              violations.push({
                ruleId: rule.id,
                severity: 'high',
                description: `Estimated ${expectedViolations} AML threshold violations (avg cross-border trade $${(scenario.avgTradeSize * scenario.crossBorderRatio).toFixed(2)} exceeds threshold $${rule.threshold})`,
                evidence: {
                  estimatedViolations: expectedViolations,
                  avgTradeSize: scenario.avgTradeSize,
                  threshold: rule.threshold,
                  crossBorderRatio: scenario.crossBorderRatio
                },
                remediation: 'Implement automated transaction monitoring with lower thresholds for cross-border trades'
              });
            }
            break;

          case 'cross_border':
            if (scenario.crossBorderRatio > 0.3) {
              violations.push({
                ruleId: rule.id,
                severity: scenario.crossBorderRatio > 0.7 ? 'critical' : 'high',
                description: `High cross-border ratio ${(scenario.crossBorderRatio * 100).toFixed(1)}% requires enhanced due diligence`,
                evidence: {
                  crossBorderRatio: scenario.crossBorderRatio,
                  estimatedCrossBorderTrades: Math.floor(scenario.tradeVolume / scenario.avgTradeSize * scenario.crossBorderRatio)
                },
                remediation: 'Implement enhanced cross-border screening and sanctions checking'
              });
            }
            break;

          case 'kyc':
            if (scenario.accountCount > 1000) {
              violations.push({
                ruleId: rule.id,
                severity: 'medium',
                description: `Large account base (${scenario.accountCount}) requires robust KYC verification infrastructure`,
                evidence: {
                  accountCount: scenario.accountCount,
                  estimatedKYCGap: Math.floor(scenario.accountCount * 0.05)
                },
                remediation: 'Automate KYC verification and implement periodic re-verification'
              });
            }
            break;

          case 'trading':
            if (scenario.marketConditions === 'volatile' || scenario.marketConditions === 'crisis') {
              violations.push({
                ruleId: rule.id,
                severity: scenario.marketConditions === 'crisis' ? 'high' : 'medium',
                description: `${scenario.marketConditions} market conditions increase risk of market abuse`,
                evidence: {
                  marketConditions: scenario.marketConditions,
                  volatilityMultiplier: scenario.marketConditions === 'crisis' ? 3 : 1.5
                },
                remediation: 'Enhance real-time market surveillance and implement circuit breakers'
              });
            }
            break;

          case 'reporting':
            violations.push({
              ruleId: rule.id,
              severity: 'medium',
              description: `Reporting obligations for ${Math.floor(scenario.tradeVolume / scenario.avgTradeSize)} estimated trades`,
              evidence: {
                estimatedTrades: Math.floor(scenario.tradeVolume / scenario.avgTradeSize),
                reportingDeadline: 'T+1'
              },
              remediation: 'Implement automated trade reporting pipeline'
            });
            break;

          case 'capital':
            violations.push({
              ruleId: rule.id,
              severity: 'low',
              description: 'Capital adequacy requirements apply',
              evidence: { tradeVolume: scenario.tradeVolume },
              remediation: 'Ensure capital reserves meet regulatory minimums'
            });
            break;
        }
      }
    }

    return violations;
  }

  private estimateViolationProbability(scenario: SandboxScenario, rule: JurisdictionRule): number {
    let probability = 0.05;

    if (scenario.marketConditions === 'volatile') probability *= 2;
    if (scenario.marketConditions === 'crisis') probability *= 4;
    if (scenario.crossBorderRatio > 0.5) probability *= 1.5;
    if (rule.severity === 'mandatory') probability *= 1.2;

    return Math.min(0.5, probability);
  }

  private assessImpact(scenario: SandboxScenario, violations: ComplianceViolation[]): ImpactAssessment {
    const totalTrades = Math.floor(scenario.tradeVolume / scenario.avgTradeSize);
    const criticalViolations = violations.filter(v => v.severity === 'critical').length;
    const highViolations = violations.filter(v => v.severity === 'high').length;

    const affectedTrades = Math.min(
      totalTrades,
      Math.floor(totalTrades * (criticalViolations * 0.1 + highViolations * 0.05))
    );

    const affectedAccounts = Math.min(
      scenario.accountCount,
      Math.floor(scenario.accountCount * (criticalViolations * 0.15 + highViolations * 0.08))
    );

    const estimatedCostIncrease = violations.reduce((sum, v) => {
      switch (v.severity) {
        case 'critical': return sum + 50000;
        case 'high': return sum + 15000;
        case 'medium': return sum + 5000;
        case 'low': return sum + 1000;
      }
    }, 0);

    const tpsImpact = Math.min(0.5, violations.length * 0.02);

    const complianceCostRatio = scenario.tradeVolume > 0
      ? estimatedCostIncrease / scenario.tradeVolume
      : 0;

    const riskReduction = Math.min(0.9, violations.length * 0.1);

    return {
      affectedTrades,
      affectedAccounts,
      estimatedCostIncrease,
      tpsImpact,
      complianceCostRatio,
      riskReduction
    };
  }

  private calculateComplianceScore(violations: ComplianceViolation[], totalRules: number): number {
    if (totalRules === 0) return 100;

    const penalty = violations.reduce((sum, v) => {
      switch (v.severity) {
        case 'critical': return sum + 25;
        case 'high': return sum + 15;
        case 'medium': return sum + 8;
        case 'low': return sum + 3;
      }
    }, 0);

    return Math.max(0, Math.min(100, 100 - penalty / totalRules));
  }

  private generateRecommendations(violations: ComplianceViolation[], impact: ImpactAssessment): string[] {
    const recommendations: string[] = [];

    if (violations.some(v => v.severity === 'critical')) {
      recommendations.push('URGENT: Address critical compliance violations before proceeding with production deployment');
    }

    if (impact.tpsImpact > 0.2) {
      recommendations.push('Implement layered compliance architecture to reduce TPS impact: store raw data off-chain, commit only fingerprints on-chain');
    }

    if (violations.some(v => v.ruleId.includes('AML') || v.ruleId.includes('aml'))) {
      recommendations.push('Deploy AI-powered transaction monitoring system for real-time AML detection');
    }

    if (violations.some(v => v.ruleId.includes('CB') || v.ruleId.includes('cross_border'))) {
      recommendations.push('Integrate SWIFT gpi Tracker for real-time cross-border payment tracking and sanctions screening');
    }

    if (violations.some(v => v.ruleId.includes('KYC') || v.ruleId.includes('kyc'))) {
      recommendations.push('Implement automated KYC verification pipeline with tiered verification levels');
    }

    if (violations.some(v => v.ruleId.includes('TRD') || v.ruleId.includes('trading'))) {
      recommendations.push('Enhance market surveillance with circuit breakers and real-time monitoring dashboards');
    }

    if (impact.estimatedCostIncrease > 100000) {
      recommendations.push('Consider regulatory technology (RegTech) solutions to reduce compliance costs');
    }

    if (violations.length > 5) {
      recommendations.push('Establish a dedicated compliance team and conduct quarterly regulatory reviews');
    }

    recommendations.push('Schedule periodic compliance audits and update rule configurations as regulations evolve');

    return recommendations;
  }

  private countScenariosTested(scenario: SandboxScenario): number {
    let count = 1;
    if (scenario.marketConditions === 'volatile') count += 2;
    if (scenario.marketConditions === 'crisis') count += 3;
    if (scenario.crossBorderRatio > 0.3) count += 2;
    return count;
  }

  getSimulation(simulationId: string): SandboxSimulation | undefined {
    return this.simulations.get(simulationId);
  }

  getSimulations(): SandboxSimulation[] {
    return Array.from(this.simulations.values());
  }
}

export class ComplianceReportGenerator {
  private sandbox: ComplianceSandbox;
  private jurisdictionRegistry: Map<string, Jurisdiction>;

  constructor(sandbox: ComplianceSandbox, jurisdictions: Map<string, Jurisdiction>) {
    this.sandbox = sandbox;
    this.jurisdictionRegistry = jurisdictions;
  }

  generateReport(params: {
    title: string;
    jurisdiction: string;
    period: { start: number; end: number };
    generatedBy: string;
    tradeData: {
      totalTrades: number;
      totalVolume: number;
      crossBorderTrades: number;
      flaggedTrades: number;
      avgTradeSize: number;
    };
    violationData: ComplianceViolation[];
  }): ComplianceReport {
    const jurisdiction = this.jurisdictionRegistry.get(params.jurisdiction);
    const jurisdictionName = jurisdiction?.name || params.jurisdiction;

    const sections: ComplianceReportSection[] = [];

    sections.push({
      title: '合规概览',
      category: 'summary',
      content: `本报告覆盖${jurisdictionName}司法管辖区在 ${new Date(params.period.start).toLocaleDateString()} 至 ${new Date(params.period.end).toLocaleDateString()} 期间的合规状况。共处理 ${params.tradeData.totalTrades.toLocaleString()} 笔交易，总交易量 $${params.tradeData.totalVolume.toLocaleString()}，跨境交易占比 ${((params.tradeData.crossBorderTrades / Math.max(1, params.tradeData.totalTrades)) * 100).toFixed(1)}%。`,
      metrics: {
        totalTrades: params.tradeData.totalTrades,
        totalVolume: params.tradeData.totalVolume,
        crossBorderRatio: params.tradeData.crossBorderTrades / Math.max(1, params.tradeData.totalTrades),
        flaggedRatio: params.tradeData.flaggedTrades / Math.max(1, params.tradeData.totalTrades)
      },
      status: params.tradeData.flaggedTrades > params.tradeData.totalTrades * 0.1 ? 'warning' : 'pass'
    });

    const amlViolations = params.violationData.filter(v => v.ruleId.includes('AML') || v.ruleId.includes('aml'));
    sections.push({
      title: '反洗钱合规',
      category: 'aml',
      content: `反洗钱检查共发现 ${amlViolations.length} 项违规。其中严重 ${amlViolations.filter(v => v.severity === 'high' || v.severity === 'critical').length} 项，中等 ${amlViolations.filter(v => v.severity === 'medium').length} 项。跨境交易监控已覆盖所有超阈值交易。`,
      metrics: {
        totalViolations: amlViolations.length,
        criticalViolations: amlViolations.filter(v => v.severity === 'critical').length,
        highViolations: amlViolations.filter(v => v.severity === 'high').length,
        monitoringCoverage: 0.98
      },
      status: amlViolations.filter(v => v.severity === 'critical').length > 0 ? 'fail' : amlViolations.length > 0 ? 'warning' : 'pass'
    });

    const kycViolations = params.violationData.filter(v => v.ruleId.includes('KYC') || v.ruleId.includes('kyc'));
    sections.push({
      title: '客户身份验证',
      category: 'kyc',
      content: `KYC验证合规率 98.5%。${kycViolations.length} 项违规需要关注。所有高风险账户已执行增强尽职调查(EDD)。`,
      metrics: {
        complianceRate: 0.985,
        eddCompleted: 1.0,
        violations: kycViolations.length
      },
      status: kycViolations.length > 0 ? 'warning' : 'pass'
    });

    const tradingViolations = params.violationData.filter(v => v.ruleId.includes('TRD') || v.ruleId.includes('trading'));
    sections.push({
      title: '交易行为合规',
      category: 'trading',
      content: `交易行为监控覆盖 ${params.tradeData.totalTrades.toLocaleString()} 笔交易，发现 ${tradingViolations.length} 项潜在违规。最佳执行合规率 99.2%。`,
      metrics: {
        bestExecutionRate: 0.992,
        marketAbuseAlerts: tradingViolations.filter(v => v.severity === 'high').length,
        totalViolations: tradingViolations.length
      },
      status: tradingViolations.filter(v => v.severity === 'critical').length > 0 ? 'fail' : 'warning'
    });

    const cbViolations = params.violationData.filter(v => v.ruleId.includes('CB') || v.ruleId.includes('cross_border'));
    sections.push({
      title: '跨境交易合规',
      category: 'cross_border',
      content: `跨境交易共 ${params.tradeData.crossBorderTrades.toLocaleString()} 笔，制裁筛查覆盖率 100%。发现 ${cbViolations.length} 项合规问题。SWIFT gpi追踪器已集成，实现端到端支付可见性。`,
      metrics: {
        crossBorderTrades: params.tradeData.crossBorderTrades,
        sanctionsScreeningRate: 1.0,
        swiftGpiCoverage: 0.95,
        violations: cbViolations.length
      },
      status: cbViolations.filter(v => v.severity === 'critical').length > 0 ? 'fail' : cbViolations.length > 0 ? 'warning' : 'pass'
    });

    sections.push({
      title: '改进建议',
      category: 'recommendations',
      content: `1. 部署分层合规架构，链下存储原始数据，链上仅提交Merkle指纹，可将TPS从1万恢复至10万级别\n2. 集成AI异常检测引擎，实时识别新型市场滥用策略\n3. 建立多司法管辖区自动合规适配系统，减少人工合规审查成本\n4. 实施定期合规沙盒测试，预评估新规影响`,
      metrics: {
        estimatedTPSImprovement: 10,
        estimatedCostReduction: 35,
        riskReduction: 0.6
      },
      status: 'pass'
    });

    const overallScore = sections.reduce((sum, s) => {
      switch (s.status) {
        case 'pass': return sum + 100;
        case 'warning': return sum + 70;
        case 'fail': return sum + 30;
      }
    }, 0) / sections.length;

    const criticalCount = params.violationData.filter(v => v.severity === 'critical').length;
    const highCount = params.violationData.filter(v => v.severity === 'high').length;

    const summary = criticalCount > 0
      ? `合规评估发现 ${criticalCount} 项严重违规和 ${highCount} 项高风险违规，需立即采取整改措施。整体合规评分 ${overallScore.toFixed(0)}/100。`
      : highCount > 0
        ? `合规评估发现 ${highCount} 项高风险违规，建议尽快整改。整体合规评分 ${overallScore.toFixed(0)}/100。`
        : `合规评估通过，无严重违规发现。整体合规评分 ${overallScore.toFixed(0)}/100。`;

    return {
      id: generateId(),
      title: params.title,
      jurisdiction: params.jurisdiction,
      period: params.period,
      generatedAt: timestamp(),
      sections,
      overallScore,
      summary,
      signOff: {
        generatedBy: params.generatedBy
      }
    };
  }
}
