import { Trade, Transaction, Alert, generateId, timestamp } from '@hft/types';
import { TransactionGraph } from './TransactionGraph';
import {
  AnomalyScore,
  AnomalyFactor,
  FlashCrashEvent,
  GraphAnalyticsResult,
  NetworkPattern
} from './GraphTypes';

interface PricePoint {
  price: number;
  volume: number;
  timestamp: number;
}

interface StatModel {
  mean: number;
  stdDev: number;
  sampleCount: number;
  lastUpdate: number;
}

export class AIAnomalyDetector {
  private graph: TransactionGraph;
  private priceHistory: Map<string, PricePoint[]>;
  private volumeHistory: Map<string, number[]>;
  private accountAnomalyScores: Map<string, AnomalyScore>;
  private statModels: Map<string, StatModel>;
  private flashCrashWindow: number;
  private zScoreThreshold: number;
  private anomalyDecayFactor: number;
  private lastAnalysisTime: number;

  constructor(
    flashCrashWindow: number = 60000,
    zScoreThreshold: number = 3.0,
    anomalyDecayFactor: number = 0.95
  ) {
    this.graph = new TransactionGraph();
    this.priceHistory = new Map();
    this.volumeHistory = new Map();
    this.accountAnomalyScores = new Map();
    this.statModels = new Map();
    this.flashCrashWindow = flashCrashWindow;
    this.zScoreThreshold = zScoreThreshold;
    this.anomalyDecayFactor = anomalyDecayFactor;
    this.lastAnalysisTime = 0;
  }

  addTrade(trade: Trade): void {
    this.graph.addTrade(trade);

    const symbol = trade.symbol;
    if (!this.priceHistory.has(symbol)) {
      this.priceHistory.set(symbol, []);
      this.volumeHistory.set(symbol, []);
    }

    this.priceHistory.get(symbol)!.push({
      price: trade.price,
      volume: trade.quantity,
      timestamp: trade.createdAt
    });

    this.updateStatModel(symbol, trade.price, trade.quantity);

    const prices = this.priceHistory.get(symbol)!;
    if (prices.length > 10000) {
      this.priceHistory.set(symbol, prices.slice(-5000));
    }
  }

  addTransaction(tx: Transaction): void {
    this.graph.addTransaction(tx);
  }

  private updateStatModel(symbol: string, price: number, volume: number): void {
    const key = `${symbol}:price`;
    let model = this.statModels.get(key);

    if (!model) {
      model = { mean: price, stdDev: price * 0.02, sampleCount: 1, lastUpdate: timestamp() };
      this.statModels.set(key, model);
      return;
    }

    const delta = price - model.mean;
    model.sampleCount++;
    model.mean += delta / model.sampleCount;
    const delta2 = price - model.mean;
    model.stdDev = Math.sqrt(
      ((model.sampleCount - 2) * model.stdDev * model.stdDev + delta * delta2) / Math.max(1, model.sampleCount - 1)
    );
    model.lastUpdate = timestamp();

    const volKey = `${symbol}:volume`;
    if (!this.statModels.has(volKey)) {
      this.statModels.set(volKey, { mean: volume, stdDev: volume, sampleCount: 1, lastUpdate: timestamp() });
    } else {
      const volModel = this.statModels.get(volKey)!;
      const vDelta = volume - volModel.mean;
      volModel.sampleCount++;
      volModel.mean += vDelta / volModel.sampleCount;
      const vDelta2 = volume - volModel.mean;
      volModel.stdDev = Math.sqrt(
        ((volModel.sampleCount - 2) * volModel.stdDev * volModel.stdDev + vDelta * vDelta2) / Math.max(1, volModel.sampleCount - 1)
      );
    }
  }

  detectFlashCrash(symbol: string): FlashCrashEvent | null {
    const prices = this.priceHistory.get(symbol);
    if (!prices || prices.length < 10) return null;

    const now = timestamp();
    const windowPrices = prices.filter(p => p.timestamp > now - this.flashCrashWindow);
    if (windowPrices.length < 5) return null;

    const priceModel = this.statModels.get(`${symbol}:price`);
    if (!priceModel || priceModel.sampleCount < 30) return null;

    const startPrice = windowPrices[0].price;
    const pricesOnly = windowPrices.map(p => p.price);
    const minPrice = Math.min(...pricesOnly);
    const maxPrice = Math.max(...pricesOnly);

    const priceDrop = ((startPrice - minPrice) / startPrice) * 100;
    const recoveryPrice = windowPrices[windowPrices.length - 1].price;
    const recoveryPercent = ((recoveryPrice - minPrice) / (startPrice - minPrice)) * 100;

    const volumes = windowPrices.map(p => p.volume);
    const avgVolume = volumes.reduce((a, b) => a + b, 0) / volumes.length;
    const volModel = this.statModels.get(`${symbol}:volume`);
    const normalVolume = volModel ? volModel.mean : avgVolume;
    const volumeSpike = avgVolume / (normalVolume || 1);

    const zScore = Math.abs(startPrice - minPrice) / (priceModel.stdDev || 1);

    const isFlashCrash = priceDrop > 5 && zScore > this.zScoreThreshold;
    if (!isFlashCrash) return null;

    const suspiciousAccounts = this.findFlashCrashActors(symbol, windowPrices);

    let severity: FlashCrashEvent['severity'] = 'low';
    if (priceDrop > 20 || zScore > 6) severity = 'critical';
    else if (priceDrop > 10 || zScore > 4.5) severity = 'high';
    else severity = 'medium';

    const minPriceIdx = pricesOnly.indexOf(minPrice);
    const crashEnd = windowPrices[Math.min(minPriceIdx + 10, windowPrices.length - 1)];

    return {
      symbol,
      startTime: windowPrices[0].timestamp,
      endTime: crashEnd.timestamp,
      priceDrop,
      recoveryTime: recoveryPercent > 70 ? (crashEnd.timestamp - windowPrices[0].timestamp) : -1,
      volumeSpike,
      suspiciousAccounts,
      severity,
      confidence: Math.min(1, zScore / 6)
    };
  }

  private findFlashCrashActors(symbol: string, pricePoints: PricePoint[]): string[] {
    const suspicious: Map<string, number> = new Map();
    const crashTime = pricePoints.reduce((min, p) => p.price < min.price ? p : min, pricePoints[0]);
    const crashWindowStart = crashTime.timestamp - 30000;
    const crashWindowEnd = crashTime.timestamp + 30000;

    const allEdges = this.graph.getAllEdges();
    for (const edge of allEdges) {
      if (edge.type !== 'trade') continue;
      if (edge.metadata.symbol !== symbol) continue;
      if (edge.timestamp >= crashWindowStart && edge.timestamp <= crashWindowEnd) {
        const fromScore = (suspicious.get(edge.from) || 0) + edge.weight;
        const toScore = (suspicious.get(edge.to) || 0) + edge.weight;
        suspicious.set(edge.from, fromScore);
        suspicious.set(edge.to, toScore);
      }
    }

    const avgScore = Array.from(suspicious.values()).reduce((a, b) => a + b, 0) / (suspicious.size || 1);
    const threshold = avgScore * 2;

    return Array.from(suspicious.entries())
      .filter(([, score]) => score > threshold)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([id]) => id);
  }

  detectAnomalies(): AnomalyScore[] {
    this.graph.updateNodeMetrics();
    const anomalies: AnomalyScore[] = [];

    for (const node of this.graph.getAllNodes()) {
      const factors: AnomalyFactor[] = [];

      const centralityScore = this.computeCentralityAnomaly(node.id);
      if (centralityScore > 0) {
        factors.push(centralityScore);
      }

      const volumeAnomaly = this.computeVolumeAnomaly(node.id);
      if (volumeAnomaly > 0) {
        factors.push(volumeAnomaly);
      }

      const clusteringAnomaly = this.computeClusteringAnomaly(node.id);
      if (clusteringAnomaly > 0) {
        factors.push(clusteringAnomaly);
      }

      const degreeAnomaly = this.computeDegreeAnomaly(node.id);
      if (degreeAnomaly > 0) {
        factors.push(degreeAnomaly);
      }

      const timingAnomaly = this.computeTimingAnomaly(node.id);
      if (timingAnomaly > 0) {
        factors.push(timingAnomaly);
      }

      if (factors.length === 0) continue;

      const totalScore = Math.min(1, factors.reduce((sum, f) => sum + f.contribution, 0) / factors.length);

      if (totalScore >= 0.3) {
        const anomaly: AnomalyScore = {
          accountId: node.id,
          score: totalScore,
          factors,
          timestamp: timestamp()
        };
        anomalies.push(anomaly);
        this.accountAnomalyScores.set(node.id, anomaly);
      }
    }

    return anomalies.sort((a, b) => b.score - a.score);
  }

  private computeCentralityAnomaly(accountId: string): AnomalyFactor | null {
    const node = this.graph.getNode(accountId);
    if (!node) return null;

    const betweenness = node.metrics.betweennessCentrality;
    const eigenvector = node.metrics.eigenvectorCentrality;

    const allNodes = this.graph.getAllNodes();
    const allBetweenness = allNodes.map(n => n.metrics.betweennessCentrality);
    const allEigenvector = allNodes.map(n => n.metrics.eigenvectorCentrality);

    const avgBetweenness = allBetweenness.reduce((a, b) => a + b, 0) / allBetweenness.length;
    const stdBetweenness = Math.sqrt(
      allBetweenness.reduce((sum, v) => sum + (v - avgBetweenness) ** 2, 0) / allBetweenness.length
    );

    const avgEigenvector = allEigenvector.reduce((a, b) => a + b, 0) / allEigenvector.length;
    const stdEigenvector = Math.sqrt(
      allEigenvector.reduce((sum, v) => sum + (v - avgEigenvector) ** 2, 0) / allEigenvector.length
    );

    const betweennessZ = stdBetweenness > 0 ? (betweenness - avgBetweenness) / stdBetweenness : 0;
    const eigenvectorZ = stdEigenvector > 0 ? (eigenvector - avgEigenvector) / stdEigenvector : 0;

    if (betweennessZ <= this.zScoreThreshold && eigenvectorZ <= this.zScoreThreshold) {
      return null;
    }

    const contribution = Math.min(1, Math.max(betweennessZ, eigenvectorZ) / (2 * this.zScoreThreshold));

    return {
      name: 'centrality_anomaly',
      contribution,
      description: `Abnormal centrality: betweenness z=${betweennessZ.toFixed(2)}, eigenvector z=${eigenvectorZ.toFixed(2)}`,
      evidence: {
        betweennessCentrality: betweenness,
        eigenvectorCentrality: eigenvector,
        betweennessZ,
        eigenvectorZ,
        avgBetweenness,
        avgEigenvector
      }
    };
  }

  private computeVolumeAnomaly(accountId: string): AnomalyFactor | null {
    const node = this.graph.getNode(accountId);
    if (!node || node.metrics.totalVolume === 0) return null;

    const allNodes = this.graph.getAllNodes();
    const allVolumes = allNodes.map(n => n.metrics.totalVolume).filter(v => v > 0);

    if (allVolumes.length < 5) return null;

    const logVolumes = allVolumes.map(v => Math.log(v + 1));
    const avgLog = logVolumes.reduce((a, b) => a + b, 0) / logVolumes.length;
    const stdLog = Math.sqrt(
      logVolumes.reduce((sum, v) => sum + (v - avgLog) ** 2, 0) / logVolumes.length
    );

    const accountLogVol = Math.log(node.metrics.totalVolume + 1);
    const zScore = stdLog > 0 ? (accountLogVol - avgLog) / stdLog : 0;

    if (zScore <= this.zScoreThreshold) return null;

    return {
      name: 'volume_anomaly',
      contribution: Math.min(1, zScore / (2 * this.zScoreThreshold)),
      description: `Abnormal trading volume: z=${zScore.toFixed(2)} (volume: $${node.metrics.totalVolume.toFixed(2)})`,
      evidence: {
        totalVolume: node.metrics.totalVolume,
        tradeCount: node.metrics.tradeCount,
        zScore,
        avgVolume: Math.exp(avgLog) - 1
      }
    };
  }

  private computeClusteringAnomaly(accountId: string): AnomalyFactor | null {
    const node = this.graph.getNode(accountId);
    if (!node) return null;

    const clustering = node.metrics.clusteringCoeff;

    const allNodes = this.graph.getAllNodes();
    const allClustering = allNodes.map(n => n.metrics.clusteringCoeff);

    const avgClustering = allClustering.reduce((a, b) => a + b, 0) / allClustering.length;
    const stdClustering = Math.sqrt(
      allClustering.reduce((sum, v) => sum + (v - avgClustering) ** 2, 0) / allClustering.length
    );

    const zScore = stdClustering > 0 ? (clustering - avgClustering) / stdClustering : 0;

    if (zScore <= this.zScoreThreshold) return null;

    return {
      name: 'clustering_anomaly',
      contribution: Math.min(1, zScore / (2 * this.zScoreThreshold)),
      description: `Abnormal clustering coefficient: z=${zScore.toFixed(2)} (coeff: ${clustering.toFixed(4)})`,
      evidence: {
        clusteringCoeff: clustering,
        zScore,
        avgClustering,
        degree: node.metrics.degree
      }
    };
  }

  private computeDegreeAnomaly(accountId: string): AnomalyFactor | null {
    const node = this.graph.getNode(accountId);
    if (!node) return null;

    const allNodes = this.graph.getAllNodes();
    const inOutRatios = allNodes
      .map(n => n.metrics.inDegree > 0 ? n.metrics.outDegree / n.metrics.inDegree : 0)
      .filter(r => r > 0);

    if (inOutRatios.length < 5) return null;

    const ratio = node.metrics.inDegree > 0 ? node.metrics.outDegree / node.metrics.inDegree : 0;
    const logRatios = inOutRatios.map(r => Math.log(r + 1));
    const avgLogRatio = logRatios.reduce((a, b) => a + b, 0) / logRatios.length;
    const stdLogRatio = Math.sqrt(
      logRatios.reduce((sum, v) => sum + (v - avgLogRatio) ** 2, 0) / logRatios.length
    );

    const accountLogRatio = Math.log(ratio + 1);
    const zScore = stdLogRatio > 0 ? Math.abs(accountLogRatio - avgLogRatio) / stdLogRatio : 0;

    if (zScore <= this.zScoreThreshold) return null;

    return {
      name: 'degree_anomaly',
      contribution: Math.min(1, zScore / (2 * this.zScoreThreshold)),
      description: `Abnormal in/out degree ratio: z=${zScore.toFixed(2)} (in: ${node.metrics.inDegree}, out: ${node.metrics.outDegree})`,
      evidence: {
        inDegree: node.metrics.inDegree,
        outDegree: node.metrics.outDegree,
        ratio,
        zScore
      }
    };
  }

  private computeTimingAnomaly(accountId: string): AnomalyFactor | null {
    const outEdges = this.graph.getOutgoingEdges(accountId);
    const inEdges = this.graph.getIncomingEdges(accountId);

    const allTimestamps = [
      ...outEdges.map(e => e.timestamp),
      ...inEdges.map(e => e.timestamp)
    ].sort((a, b) => a - b);

    if (allTimestamps.length < 5) return null;

    const intervals: number[] = [];
    for (let i = 1; i < allTimestamps.length; i++) {
      intervals.push(allTimestamps[i] - allTimestamps[i - 1]);
    }

    const avgInterval = intervals.reduce((a, b) => a + b, 0) / intervals.length;
    const stdInterval = Math.sqrt(
      intervals.reduce((sum, v) => sum + (v - avgInterval) ** 2, 0) / intervals.length
    );

    const isVeryRegular = stdInterval < avgInterval * 0.1 && avgInterval < 10000;

    if (!isVeryRegular) return null;

    return {
      name: 'timing_anomaly',
      contribution: 0.6,
      description: `Suspiciously regular trading pattern: avg interval ${avgInterval.toFixed(0)}ms, std ${stdInterval.toFixed(0)}ms`,
      evidence: {
        avgInterval,
        stdInterval,
        coefficientOfVariation: stdInterval / (avgInterval || 1),
        tradeCount: allTimestamps.length
      }
    };
  }

  runFullAnalysis(): GraphAnalyticsResult {
    this.graph.updateNodeMetrics();

    const communities = this.graph.detectCommunities();
    const anomalies = this.detectAnomalies();
    const patterns = this.graph.detectNetworkPatterns();

    const flashCrashes: FlashCrashEvent[] = [];
    for (const [symbol] of this.priceHistory) {
      const event = this.detectFlashCrash(symbol);
      if (event) {
        flashCrashes.push(event);
      }
    }

    const highRiskAccounts = this.identifyHighRiskAccounts(communities, anomalies, patterns);

    this.lastAnalysisTime = timestamp();

    return {
      communities,
      anomalies,
      patterns,
      flashCrashes,
      highRiskAccounts,
      graphMetrics: this.graph.computeGlobalMetrics()
    };
  }

  private identifyHighRiskAccounts(
    communities: { nodes: Set<string>; riskScore: number }[],
    anomalies: AnomalyScore[],
    patterns: NetworkPattern[]
  ): string[] {
    const riskScores = new Map<string, number>();

    for (const community of communities) {
      if (community.riskScore > 0.5) {
        for (const accountId of community.nodes) {
          riskScores.set(accountId, (riskScores.get(accountId) || 0) + community.riskScore * 0.4);
        }
      }
    }

    for (const anomaly of anomalies) {
      riskScores.set(anomaly.accountId, (riskScores.get(anomaly.accountId) || 0) + anomaly.score * 0.4);
    }

    for (const pattern of patterns) {
      const weight = pattern.confidence * 0.2;
      for (const accountId of pattern.accounts) {
        riskScores.set(accountId, (riskScores.get(accountId) || 0) + weight);
      }
    }

    return Array.from(riskScores.entries())
      .filter(([, score]) => score >= 0.5)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 50)
      .map(([id]) => id);
  }

  getGraph(): TransactionGraph {
    return this.graph;
  }

  getAnomalyScore(accountId: string): AnomalyScore | undefined {
    return this.accountAnomalyScores.get(accountId);
  }

  generateAlerts(result: GraphAnalyticsResult): Alert[] {
    const alerts: Alert[] = [];

    for (const flashCrash of result.flashCrashes) {
      alerts.push({
        id: generateId(),
        type: 'market_manipulation',
        severity: flashCrash.severity,
        accountId: flashCrash.suspiciousAccounts[0] || 'SYSTEM',
        description: `Flash crash detected on ${flashCrash.symbol}: ${flashCrash.priceDrop.toFixed(2)}% drop in ${((flashCrash.endTime - flashCrash.startTime) / 1000).toFixed(1)}s, confidence: ${(flashCrash.confidence * 100).toFixed(1)}%`,
        evidence: {
          symbol: flashCrash.symbol,
          priceDrop: flashCrash.priceDrop,
          volumeSpike: flashCrash.volumeSpike,
          suspiciousAccounts: flashCrash.suspiciousAccounts,
          confidence: flashCrash.confidence,
          detectionType: 'ai_flash_crash'
        },
        timestamp: timestamp(),
        status: 'open'
      });
    }

    for (const pattern of result.patterns) {
      const alertType = this.patternToAlertType(pattern.type);
      alerts.push({
        id: generateId(),
        type: alertType,
        severity: pattern.confidence > 0.7 ? 'high' : 'medium',
        accountId: pattern.accounts[0] || 'SYSTEM',
        description: `AI detected ${pattern.type.replace(/_/g, ' ')} pattern: ${pattern.description}`,
        evidence: {
          patternType: pattern.type,
          accounts: pattern.accounts,
          confidence: pattern.confidence,
          detectionType: 'ai_graph_analysis'
        },
        timestamp: timestamp(),
        status: 'open'
      });
    }

    for (const anomaly of result.anomalies.slice(0, 20)) {
      if (anomaly.score >= 0.7) {
        const topFactors = anomaly.factors
          .sort((a, b) => b.contribution - a.contribution)
          .slice(0, 3);

        alerts.push({
          id: generateId(),
          type: this.factorToAlertType(topFactors),
          severity: anomaly.score >= 0.9 ? 'critical' : anomaly.score >= 0.7 ? 'high' : 'medium',
          accountId: anomaly.accountId,
          description: `AI anomaly score ${(anomaly.score * 100).toFixed(1)}%: ${topFactors.map(f => f.description).join('; ')}`,
          evidence: {
            anomalyScore: anomaly.score,
            factors: topFactors.map(f => ({ name: f.name, contribution: f.contribution, description: f.description })),
            detectionType: 'ai_statistical_anomaly'
          },
          timestamp: timestamp(),
          status: 'open'
        });
      }
    }

    for (const community of result.communities) {
      if (community.riskScore >= 0.7 && community.labels.includes('wash_trading_network')) {
        alerts.push({
          id: generateId(),
          type: 'wash_trading',
          severity: 'high',
          accountId: Array.from(community.nodes)[0] || 'SYSTEM',
          description: `AI detected wash trading network: ${community.nodes.size} accounts in coordinated group (risk: ${(community.riskScore * 100).toFixed(1)}%)`,
          evidence: {
            communityId: community.id,
            accountCount: community.nodes.size,
            riskScore: community.riskScore,
            labels: community.labels,
            accounts: Array.from(community.nodes),
            detectionType: 'ai_community_detection'
          },
          timestamp: timestamp(),
          status: 'open'
        });
      }
    }

    return alerts;
  }

  private patternToAlertType(patternType: NetworkPattern['type']): Alert['type'] {
    switch (patternType) {
      case 'circular_flow': return 'money_laundering';
      case 'star_pattern': return 'market_manipulation';
      case 'chain_layering': return 'money_laundering';
      case 'coordinated_trading': return 'market_manipulation';
    }
  }

  private factorToAlertType(factors: AnomalyFactor[]): Alert['type'] {
    for (const factor of factors) {
      switch (factor.name) {
        case 'volume_anomaly': return 'market_manipulation';
        case 'centrality_anomaly': return 'insider_trading';
        case 'clustering_anomaly': return 'wash_trading';
        case 'degree_anomaly': return 'spoofing';
        case 'timing_anomaly': return 'spoofing';
      }
    }
    return 'market_manipulation';
  }
}
