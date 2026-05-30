import { Trade, Transaction, timestamp } from '@hft/types';
import {
  GraphNode,
  GraphEdge,
  Community,
  NodeMetrics,
  GlobalGraphMetrics,
  NetworkPattern
} from './GraphTypes';

export class TransactionGraph {
  private nodes: Map<string, GraphNode>;
  private edges: Map<string, GraphEdge>;
  private adjacency: Map<string, Map<string, GraphEdge[]>>;
  private reverseAdjacency: Map<string, Map<string, GraphEdge[]>>;
  private edgeTimeIndex: Map<number, string[]>;

  constructor() {
    this.nodes = new Map();
    this.edges = new Map();
    this.adjacency = new Map();
    this.reverseAdjacency = new Map();
    this.edgeTimeIndex = new Map();
  }

  addNode(id: string, type: GraphNode['type'] = 'account', metadata: Record<string, unknown> = {}): void {
    if (!this.nodes.has(id)) {
      this.nodes.set(id, {
        id,
        type,
        metadata,
        metrics: {
          degree: 0,
          inDegree: 0,
          outDegree: 0,
          betweennessCentrality: 0,
          eigenvectorCentrality: 0,
          clusteringCoeff: 0,
          totalVolume: 0,
          tradeCount: 0
        }
      });
      this.adjacency.set(id, new Map());
      this.reverseAdjacency.set(id, new Map());
    }
  }

  addEdge(from: string, to: string, weight: number, type: GraphEdge['type'], metadata: Record<string, unknown> = {}): void {
    this.addNode(from);
    this.addNode(to);

    const edgeKey = `${from}->${to}:${type}`;
    const existing = this.edges.get(edgeKey);
    if (existing) {
      existing.weight += weight;
      existing.metadata = { ...existing.metadata, ...metadata };
      return;
    }

    const edge: GraphEdge = {
      from,
      to,
      weight,
      type,
      timestamp: timestamp(),
      metadata
    };

    this.edges.set(edgeKey, edge);

    if (!this.adjacency.get(from)!.has(to)) {
      this.adjacency.get(from)!.set(to, []);
    }
    this.adjacency.get(from)!.get(to)!.push(edge);

    if (!this.reverseAdjacency.get(to)!.has(from)) {
      this.reverseAdjacency.get(to)!.set(from, []);
    }
    this.reverseAdjacency.get(to)!.get(from)!.push(edge);

    const fromNode = this.nodes.get(from)!;
    const toNode = this.nodes.get(to)!;
    fromNode.metrics.outDegree++;
    fromNode.metrics.degree++;
    toNode.metrics.inDegree++;
    toNode.metrics.degree++;
    fromNode.metrics.totalVolume += weight;
    fromNode.metrics.tradeCount++;
    toNode.metrics.totalVolume += weight;
    toNode.metrics.tradeCount++;

    const timeBucket = Math.floor(edge.timestamp / 3600000);
    if (!this.edgeTimeIndex.has(timeBucket)) {
      this.edgeTimeIndex.set(timeBucket, []);
    }
    this.edgeTimeIndex.get(timeBucket)!.push(edgeKey);
  }

  addTrade(trade: Trade): void {
    this.addEdge(
      trade.sellerAccountId,
      trade.buyerAccountId,
      trade.quantity * trade.price,
      'trade',
      {
        tradeId: trade.id,
        symbol: trade.symbol,
        price: trade.price,
        quantity: trade.quantity,
        takerSide: trade.takerSide
      }
    );
  }

  addTransaction(tx: Transaction): void {
    this.addEdge(tx.from, tx.to, tx.amount, 'transfer', {
      txId: tx.id,
      symbol: tx.symbol,
      hash: tx.hash
    });
  }

  getNode(id: string): GraphNode | undefined {
    return this.nodes.get(id);
  }

  getNeighbors(nodeId: string): string[] {
    const neighbors: string[] = [];
    const outgoing = this.adjacency.get(nodeId);
    if (outgoing) {
      for (const [target] of outgoing) {
        neighbors.push(target);
      }
    }
    const incoming = this.reverseAdjacency.get(nodeId);
    if (incoming) {
      for (const [source] of incoming) {
        if (!neighbors.includes(source)) {
          neighbors.push(source);
        }
      }
    }
    return neighbors;
  }

  getOutgoingEdges(nodeId: string): GraphEdge[] {
    const edges: GraphEdge[] = [];
    const outgoing = this.adjacency.get(nodeId);
    if (outgoing) {
      for (const [, edgeList] of outgoing) {
        edges.push(...edgeList);
      }
    }
    return edges;
  }

  getIncomingEdges(nodeId: string): GraphEdge[] {
    const edges: GraphEdge[] = [];
    const incoming = this.reverseAdjacency.get(nodeId);
    if (incoming) {
      for (const [, edgeList] of incoming) {
        edges.push(...edgeList);
      }
    }
    return edges;
  }

  computeClusteringCoefficient(nodeId: string): number {
    const neighbors = this.getNeighbors(nodeId);
    if (neighbors.length < 2) return 0;

    let actualConnections = 0;
    const possibleConnections = neighbors.length * (neighbors.length - 1) / 2;

    for (let i = 0; i < neighbors.length; i++) {
      for (let j = i + 1; j < neighbors.length; j++) {
        const n1 = neighbors[i];
        const n2 = neighbors[j];
        if (this.adjacency.get(n1)?.has(n2) || this.adjacency.get(n2)?.has(n1)) {
          actualConnections++;
        }
      }
    }

    return possibleConnections > 0 ? actualConnections / possibleConnections : 0;
  }

  computeBetweennessCentrality(sampleSize: number = 100): Map<string, number> {
    const betweenness = new Map<string, number>();
    for (const [id] of this.nodes) {
      betweenness.set(id, 0);
    }

    const allNodes = Array.from(this.nodes.keys());
    const sampleNodes = allNodes.length <= sampleSize
      ? allNodes
      : this.randomSample(allNodes, sampleSize);

    for (const source of sampleNodes) {
      const { predecessors, sigma } = this.bfsShortestPath(source);

      const delta = new Map<string, number>();
      for (const [id] of this.nodes) {
        delta.set(id, 0);
      }

      const stack = Array.from(this.nodes.keys()).sort((a, b) =>
        (this.nodes.get(b)?.metrics.degree || 0) - (this.nodes.get(a)?.metrics.degree || 0)
      );

      for (const w of stack) {
        if (w === source) continue;
        const preds = predecessors.get(w) || [];
        for (const v of preds) {
          const sigmaV = sigma.get(v) || 1;
          const sigmaW = sigma.get(w) || 1;
          const deltaV = delta.get(v) || 0;
          const deltaW = delta.get(w) || 0;
          delta.set(v, deltaV + (sigmaV / sigmaW) * (1 + deltaW));
        }
        if (w !== source) {
          betweenness.set(w, (betweenness.get(w) || 0) + (delta.get(w) || 0));
        }
      }
    }

    const scale = (sampleNodes.length - 1) * (sampleNodes.length - 2) / 2;
    if (scale > 0) {
      for (const [id, val] of betweenness) {
        betweenness.set(id, val / scale);
      }
    }

    return betweenness;
  }

  private bfsShortestPath(source: string): {
    predecessors: Map<string, string[]>;
    sigma: Map<string, number>;
  } {
    const predecessors = new Map<string, string[]>();
    const sigma = new Map<string, number>();
    const dist = new Map<string, number>();
    const queue: string[] = [source];

    sigma.set(source, 1);
    dist.set(source, 0);

    while (queue.length > 0) {
      const v = queue.shift()!;
      const neighbors = this.getNeighbors(v);

      for (const w of neighbors) {
        if (!dist.has(w)) {
          dist.set(w, dist.get(v)! + 1);
          queue.push(w);
        }

        if (dist.get(w) === dist.get(v)! + 1) {
          sigma.set(w, (sigma.get(w) || 0) + (sigma.get(v) || 0));
          if (!predecessors.has(w)) {
            predecessors.set(w, []);
          }
          predecessors.get(w)!.push(v);
        }
      }
    }

    return { predecessors, sigma };
  }

  detectCommunities(): Community[] {
    const nodeToCommunity = new Map<string, number>();
    const allNodes = Array.from(this.nodes.keys());

    allNodes.forEach((id, idx) => nodeToCommunity.set(id, idx));

    let improved = true;
    const maxIterations = 20;
    let iteration = 0;

    while (improved && iteration < maxIterations) {
      improved = false;
      iteration++;

      for (const nodeId of allNodes) {
        const currentCommunity = nodeToCommunity.get(nodeId)!;
        const neighbors = this.getNeighbors(nodeId);

        if (neighbors.length === 0) continue;

        const communityScores = new Map<number, number>();

        for (const neighbor of neighbors) {
          const neighborCommunity = nodeToCommunity.get(neighbor)!;
          const edgeWeight = this.getEdgeWeight(nodeId, neighbor);
          communityScores.set(
            neighborCommunity,
            (communityScores.get(neighborCommunity) || 0) + edgeWeight
          );
        }

        let bestCommunity = currentCommunity;
        let bestScore = communityScores.get(currentCommunity) || 0;

        for (const [community, score] of communityScores) {
          if (score > bestScore) {
            bestScore = score;
            bestCommunity = community;
          }
        }

        if (bestCommunity !== currentCommunity) {
          nodeToCommunity.set(nodeId, bestCommunity);
          improved = true;
        }
      }
    }

    const communityMap = new Map<number, Set<string>>();
    for (const [nodeId, community] of nodeToCommunity) {
      if (!communityMap.has(community)) {
        communityMap.set(community, new Set());
      }
      communityMap.get(community)!.add(nodeId);
    }

    const communities: Community[] = [];
    for (const [communityId, members] of communityMap) {
      if (members.size < 2) continue;

      const riskScore = this.computeCommunityRisk(members);
      const labels = this.labelCommunity(members);

      communities.push({
        id: `community_${communityId}`,
        nodes: members,
        modularity: this.computeModularity(members),
        riskScore,
        labels
      });
    }

    return communities.sort((a, b) => b.riskScore - a.riskScore);
  }

  private getEdgeWeight(from: string, to: string): number {
    const edges = this.adjacency.get(from)?.get(to);
    if (edges && edges.length > 0) {
      return edges.reduce((sum, e) => sum + e.weight, 0);
    }
    const reverseEdges = this.reverseAdjacency.get(from)?.get(to);
    if (reverseEdges && reverseEdges.length > 0) {
      return reverseEdges.reduce((sum, e) => sum + e.weight, 0);
    }
    return 0;
  }

  private computeCommunityRisk(members: Set<string>): number {
    let internalWeight = 0;
    let externalWeight = 0;
    let selfTradeScore = 0;

    for (const nodeId of members) {
      const outgoing = this.getOutgoingEdges(nodeId);
      for (const edge of outgoing) {
        if (members.has(edge.to)) {
          internalWeight += edge.weight;
          if (this.accountsAreRelated(nodeId, edge.to, members)) {
            selfTradeScore += edge.weight;
          }
        } else {
          externalWeight += edge.weight;
        }
      }
    }

    const totalWeight = internalWeight + externalWeight;
    if (totalWeight === 0) return 0;

    const internalRatio = internalWeight / totalWeight;
    const selfTradeRatio = internalWeight > 0 ? selfTradeScore / internalWeight : 0;
    const clusteringAvg = this.avgClusteringInCommunity(members);

    return Math.min(1, internalRatio * 0.4 + selfTradeRatio * 0.4 + clusteringAvg * 0.2);
  }

  private accountsAreRelated(account1: string, account2: string, community: Set<string>): boolean {
    const edges1to2 = this.adjacency.get(account1)?.get(account2) || [];
    const edges2to1 = this.adjacency.get(account2)?.get(account1) || [];
    const hasBidirectional = edges1to2.length > 0 && edges2to1.length > 0;

    const commonNeighbors = this.getNeighbors(account1).filter(n =>
      community.has(n) && this.getNeighbors(account2).includes(n)
    );

    return hasBidirectional || commonNeighbors.length >= 2;
  }

  private avgClusteringInCommunity(members: Set<string>): number {
    let total = 0;
    let count = 0;
    for (const nodeId of members) {
      total += this.computeClusteringCoefficient(nodeId);
      count++;
    }
    return count > 0 ? total / count : 0;
  }

  private computeModularity(members: Set<string>): number {
    let internalWeight = 0;
    let totalWeight = 0;

    for (const nodeId of members) {
      const outgoing = this.getOutgoingEdges(nodeId);
      for (const edge of outgoing) {
        totalWeight += edge.weight;
        if (members.has(edge.to)) {
          internalWeight += edge.weight;
        }
      }
    }

    if (totalWeight === 0) return 0;
    const allEdgesWeight = this.getTotalEdgeWeight();
    const expected = (totalWeight / allEdgesWeight) ** 2;
    return (internalWeight / allEdgesWeight) - expected;
  }

  private labelCommunity(members: Set<string>): string[] {
    const labels: string[] = [];
    const memberArray = Array.from(members);

    const tradeEdges: GraphEdge[] = [];
    for (const nodeId of memberArray) {
      const edges = this.getOutgoingEdges(nodeId).filter(e => e.type === 'trade');
      tradeEdges.push(...edges.filter(e => members.has(e.to)));
    }

    const bidirectionalCount = tradeEdges.filter(e =>
      this.adjacency.get(e.to)?.has(e.from)
    ).length;
    const bidirectionalRatio = tradeEdges.length > 0 ? bidirectionalCount / tradeEdges.length : 0;

    if (bidirectionalRatio > 0.7) {
      labels.push('wash_trading_network');
    }

    const avgClustering = this.avgClusteringInCommunity(members);
    if (avgClustering > 0.6) {
      labels.push('tightly_connected');
    }

    const chainPattern = this.detectChainPattern(memberArray);
    if (chainPattern) {
      labels.push('layering_chain');
    }

    const starPattern = this.detectStarPattern(memberArray);
    if (starPattern) {
      labels.push('hub_spoke');
    }

    if (labels.length === 0) {
      labels.push('coordinated_activity');
    }

    return labels;
  }

  private detectChainPattern(accounts: string[]): boolean {
    if (accounts.length < 3) return false;

    const sorted = [...accounts].sort((a, b) => {
      const aOut = this.getOutgoingEdges(a).filter(e => accounts.includes(e.to)).length;
      const bOut = this.getOutgoingEdges(b).filter(e => accounts.includes(e.to)).length;
      return bOut - aOut;
    });

    let chainCount = 0;
    for (let i = 0; i < sorted.length - 1; i++) {
      const edges = this.adjacency.get(sorted[i])?.get(sorted[i + 1]);
      if (edges && edges.length > 0) {
        chainCount++;
      }
    }

    return chainCount >= accounts.length * 0.5;
  }

  private detectStarPattern(accounts: string[]): boolean {
    const connectionCounts = new Map<string, number>();
    for (const acc of accounts) {
      const inCommunity = this.getNeighbors(acc).filter(n => accounts.includes(n)).length;
      connectionCounts.set(acc, inCommunity);
    }

    const maxConnections = Math.max(...connectionCounts.values());
    const isStar = maxConnections >= accounts.length - 1 &&
      connectionCounts.filter(([, v]) => v === maxConnections).size === 1;

    return isStar;
  }

  detectNetworkPatterns(): NetworkPattern[] {
    const patterns: NetworkPattern[] = [];
    const allNodes = Array.from(this.nodes.keys());

    for (const nodeId of allNodes) {
      const circularPattern = this.detectCircularFlow(nodeId);
      if (circularPattern) {
        patterns.push(circularPattern);
      }
    }

    for (const nodeId of allNodes) {
      const starPattern = this.detectStarNetworkPattern(nodeId);
      if (starPattern) {
        patterns.push(starPattern);
      }
    }

    const chainPattern = this.detectGlobalChainLayering();
    if (chainPattern) {
      patterns.push(chainPattern);
    }

    const coordinatedPattern = this.detectCoordinatedTrading();
    if (coordinatedPattern) {
      patterns.push(coordinatedPattern);
    }

    return patterns;
  }

  private detectCircularFlow(startNode: string, maxDepth: number = 6): NetworkPattern | null {
    const visited = new Set<string>();
    const path: string[] = [];

    const dfs = (current: string, depth: number): boolean => {
      if (depth > maxDepth) return false;
      if (current === startNode && depth > 1) return true;

      if (visited.has(current)) return false;
      visited.add(current);
      path.push(current);

      const neighbors = this.getOutgoingEdges(current)
        .map(e => e.to)
        .filter(n => !visited.has(n) || (n === startNode && depth > 1));

      for (const next of neighbors) {
        if (dfs(next, depth + 1)) {
          return true;
        }
      }

      path.pop();
      visited.delete(current);
      return false;
    };

    if (dfs(startNode, 0)) {
      const cyclePath = [...path, startNode];
      const cycleVolume = this.computePathVolume(cyclePath);

      return {
        type: 'circular_flow',
        accounts: cyclePath,
        confidence: Math.min(1, cyclePath.length / 3 * 0.5 + cycleVolume / 1000000 * 0.5),
        description: `Circular flow detected: ${cyclePath.join(' → ')} (volume: $${cycleVolume.toFixed(2)})`,
        evidence: {
          path: cyclePath,
          volume: cycleVolume,
          pathLength: cyclePath.length
        }
      };
    }

    return null;
  }

  private detectStarNetworkPattern(hubId: string): NetworkPattern | null {
    const neighbors = this.getNeighbors(hubId);
    if (neighbors.length < 4) return null;

    const inEdges = this.getIncomingEdges(hubId);
    const outEdges = this.getOutgoingEdges(hubId);

    const isHub = inEdges.length >= 3 && outEdges.length >= 3;
    if (!isHub) return null;

    const hubVolume = [...inEdges, ...outEdges].reduce((sum, e) => sum + e.weight, 0);
    const neighborVolumes = neighbors.map(n => {
      const edges = [...this.getIncomingEdges(n), ...this.getOutgoingEdges(n)];
      return edges.reduce((sum, e) => sum + e.weight, 0);
    });

    const avgNeighborVol = neighborVolumes.reduce((a, b) => a + b, 0) / neighborVolumes.length;
    const volumeImbalance = hubVolume / (avgNeighborVol || 1);

    if (volumeImbalance < 3) return null;

    return {
      type: 'star_pattern',
      accounts: [hubId, ...neighbors],
      confidence: Math.min(1, volumeImbalance / 10),
      description: `Star pattern around ${hubId}: hub volume is ${volumeImbalance.toFixed(1)}x average neighbor`,
      evidence: {
        hubAccount: hubId,
        hubVolume,
        avgNeighborVolume: avgNeighborVol,
        volumeImbalance,
        connectedAccounts: neighbors.length
      }
    };
  }

  private detectGlobalChainLayering(): NetworkPattern | null {
    const allNodes = Array.from(this.nodes.keys());
    const chains: string[][] = [];

    for (const startNode of allNodes) {
      const outDegree = this.nodes.get(startNode)?.metrics.outDegree || 0;
      const inDegree = this.nodes.get(startNode)?.metrics.inDegree || 0;

      if (outDegree === 1 && inDegree === 0) {
        const chain = this.followChain(startNode);
        if (chain.length >= 3) {
          chains.push(chain);
        }
      }
    }

    if (chains.length === 0) return null;

    const longestChain = chains.reduce((a, b) => a.length > b.length ? a : b);
    const volume = this.computePathVolume(longestChain);

    return {
      type: 'chain_layering',
      accounts: longestChain,
      confidence: Math.min(1, longestChain.length / 5),
      description: `Chain layering detected: ${longestChain.length} accounts in sequence (volume: $${volume.toFixed(2)})`,
      evidence: {
        chain: longestChain,
        volume,
        chainLength: longestChain.length,
        totalChains: chains.length
      }
    };
  }

  private detectCoordinatedTrading(): NetworkPattern | null {
    const timeWindow = 300000;
    const now = timestamp();
    const recentEdges = Array.from(this.edges.values()).filter(
      e => e.timestamp > now - timeWindow && e.type === 'trade'
    );

    if (recentEdges.length < 10) return null;

    const accountsBySymbol = new Map<string, Set<string>>();
    for (const edge of recentEdges) {
      const symbol = edge.metadata.symbol as string;
      if (!symbol) continue;

      if (!accountsBySymbol.has(symbol)) {
        accountsBySymbol.set(symbol, new Set());
      }
      accountsBySymbol.get(symbol)!.add(edge.from);
      accountsBySymbol.get(symbol)!.add(edge.to);
    }

    for (const [symbol, accounts] of accountsBySymbol) {
      if (accounts.size < 3) continue;

      const sameDirectionCount = this.countSameDirectionTrades(
        Array.from(accounts),
        recentEdges.filter(e => e.metadata.symbol === symbol)
      );

      if (sameDirectionCount >= accounts.size * 2) {
        return {
          type: 'coordinated_trading',
          accounts: Array.from(accounts),
          confidence: Math.min(1, sameDirectionCount / (accounts.size * 3)),
          description: `Coordinated trading detected on ${symbol}: ${accounts.size} accounts with ${sameDirectionCount} same-direction trades`,
          evidence: {
            symbol,
            accountCount: accounts.size,
            sameDirectionTrades: sameDirectionCount,
            timeWindow
          }
        };
      }
    }

    return null;
  }

  private countSameDirectionTrades(accounts: string[], edges: GraphEdge[]): number {
    let count = 0;
    const directionMap = new Map<string, 'buy' | 'sell'>();

    for (const edge of edges) {
      const takerSide = edge.metadata.takerSide as string;
      if (!takerSide) continue;

      const dir = takerSide === 'buy' ? 'buy' : 'sell';
      const prevDir = directionMap.get(edge.from);

      if (prevDir && prevDir === dir) {
        count++;
      }
      directionMap.set(edge.from, dir);
    }

    return count;
  }

  private followChain(startNode: string, maxLen: number = 10): string[] {
    const chain: string[] = [startNode];
    let current = startNode;

    while (chain.length < maxLen) {
      const outEdges = this.getOutgoingEdges(current);
      if (outEdges.length !== 1) break;

      const next = outEdges[0].to;
      if (chain.includes(next)) break;

      const nextInDegree = this.nodes.get(next)?.metrics.inDegree || 0;
      if (nextInDegree > 1) break;

      chain.push(next);
      current = next;
    }

    return chain;
  }

  private computePathVolume(path: string[]): number {
    let volume = 0;
    for (let i = 0; i < path.length - 1; i++) {
      const edges = this.adjacency.get(path[i])?.get(path[i + 1]) || [];
      volume += edges.reduce((sum, e) => sum + e.weight, 0);
    }
    return volume;
  }

  private getTotalEdgeWeight(): number {
    let total = 0;
    for (const [, edge] of this.edges) {
      total += edge.weight;
    }
    return total;
  }

  private randomSample(arr: string[], n: number): string[] {
    const shuffled = [...arr].sort(() => Math.random() - 0.5);
    return shuffled.slice(0, n);
  }

  computeGlobalMetrics(): GlobalGraphMetrics {
    const nodeCount = this.nodes.size;
    const edgeCount = this.edges.size;

    let totalDegree = 0;
    let totalClustering = 0;

    for (const [id] of this.nodes) {
      totalDegree += this.nodes.get(id)!.metrics.degree;
      totalClustering += this.computeClusteringCoefficient(id);
    }

    const avgDegree = nodeCount > 0 ? totalDegree / nodeCount : 0;
    const avgClusteringCoeff = nodeCount > 0 ? totalClustering / nodeCount : 0;
    const density = nodeCount > 1 ? edgeCount / (nodeCount * (nodeCount - 1)) : 0;

    const visited = new Set<string>();
    let components = 0;

    for (const [id] of this.nodes) {
      if (visited.has(id)) continue;
      components++;
      const stack = [id];
      while (stack.length > 0) {
        const current = stack.pop()!;
        if (visited.has(current)) continue;
        visited.add(current);
        for (const neighbor of this.getNeighbors(current)) {
          if (!visited.has(neighbor)) {
            stack.push(neighbor);
          }
        }
      }
    }

    const communities = this.detectCommunities();
    const modularity = communities.length > 0
      ? communities.reduce((sum, c) => sum + c.modularity, 0) / communities.length
      : 0;

    return {
      nodeCount,
      edgeCount,
      avgDegree,
      density,
      avgClusteringCoeff,
      connectedComponents: components,
      modularity
    };
  }

  getNodeCount(): number {
    return this.nodes.size;
  }

  getEdgeCount(): number {
    return this.edges.size;
  }

  getAllNodes(): GraphNode[] {
    return Array.from(this.nodes.values());
  }

  getAllEdges(): GraphEdge[] {
    return Array.from(this.edges.values());
  }

  getSubgraph(accountIds: Set<string>): TransactionGraph {
    const subgraph = new TransactionGraph();

    for (const accountId of accountIds) {
      const node = this.nodes.get(accountId);
      if (node) {
        subgraph.addNode(accountId, node.type, { ...node.metadata });
      }
    }

    for (const accountId of accountIds) {
      const edges = this.getOutgoingEdges(accountId);
      for (const edge of edges) {
        if (accountIds.has(edge.to)) {
          subgraph.addEdge(edge.from, edge.to, edge.weight, edge.type, { ...edge.metadata });
        }
      }
    }

    return subgraph;
  }

  updateNodeMetrics(): void {
    const betweenness = this.computeBetweennessCentrality();

    for (const [id, node] of this.nodes) {
      node.metrics.clusteringCoeff = this.computeClusteringCoefficient(id);
      node.metrics.betweennessCentrality = betweenness.get(id) || 0;
    }

    this.computeEigenvectorCentrality();
  }

  private computeEigenvectorCentrality(iterations: number = 20): void {
    const centrality = new Map<string, number>();
    for (const [id] of this.nodes) {
      centrality.set(id, 1 / this.nodes.size);
    }

    for (let iter = 0; iter < iterations; iter++) {
      const newCentrality = new Map<string, number>();

      for (const [id] of this.nodes) {
        let sum = 0;
        const incoming = this.getIncomingEdges(id);
        for (const edge of incoming) {
          sum += (centrality.get(edge.from) || 0) * edge.weight;
        }
        newCentrality.set(id, sum);
      }

      let norm = 0;
      for (const [, val] of newCentrality) {
        norm += val * val;
      }
      norm = Math.sqrt(norm);

      if (norm > 0) {
        for (const [id, val] of newCentrality) {
          centrality.set(id, val / norm);
        }
      }
    }

    for (const [id, node] of this.nodes) {
      node.metrics.eigenvectorCentrality = centrality.get(id) || 0;
    }
  }
}
