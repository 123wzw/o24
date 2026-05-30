import EventEmitter from 'eventemitter3';
import {
  Order,
  OrderSide,
  OrderType,
  OrderStatus,
  Trade,
  MatchingResult,
  TimeInForce,
  MarketData
} from '@hft/types';
import { generateId, microtime, timestamp } from '@hft/types';
import { LockFreeFIFOQueue, StripedCounter } from './LockFreeStructures';
import { LockFreeOrderBook } from './LockFreeOrderBook';

interface EngineStats {
  totalOrders: number;
  totalTrades: number;
  totalVolume: number;
  avgLatency: number;
  peakLatency: number;
  ordersPerSecond: number;
  avgBatchSize: number;
  batchProcessCount: number;
  queueUtilization: number;
  startTime: number;
}

export class LockFreeMatchingEngine extends EventEmitter {
  private orderBooks: Map<string, LockFreeOrderBook>;
  private orders: Map<string, Order>;
  private trades: Trade[];
  private symbolConfigs: Map<string, { baseAsset: string; quoteAsset: string }>;
  private orderQueue: LockFreeFIFOQueue<Order>;
  private stats: EngineStats;
  private latencyHistory: number[];
  private orderHistory: { count: number; timestamp: number }[];
  private processingInterval?: NodeJS.Timeout;
  private batchSize: number;
  private processingIntervalMs: number;
  private orderCounter: StripedCounter;
  private tradeCounter: StripedCounter;
  private volumeCounter: StripedCounter;
  private isProcessing: boolean;
  private pendingResults: MatchingResult[];

  constructor(
    batchSize: number = 128,
    processingIntervalMs: number = 1
  ) {
    super();
    this.orderBooks = new Map();
    this.orders = new Map();
    this.trades = [];
    this.symbolConfigs = new Map();
    this.orderQueue = new LockFreeFIFOQueue<Order>(131072);
    this.batchSize = batchSize;
    this.processingIntervalMs = processingIntervalMs;
    this.orderCounter = new StripedCounter(32);
    this.tradeCounter = new StripedCounter(32);
    this.volumeCounter = new StripedCounter(32);
    this.isProcessing = false;
    this.pendingResults = [];
    this.latencyHistory = [];
    this.orderHistory = [];
    this.stats = {
      totalOrders: 0,
      totalTrades: 0,
      totalVolume: 0,
      avgLatency: 0,
      peakLatency: 0,
      ordersPerSecond: 0,
      avgBatchSize: 0,
      batchProcessCount: 0,
      queueUtilization: 0,
      startTime: timestamp()
    };
  }

  addSymbol(symbol: string, baseAsset: string, quoteAsset: string): void {
    if (this.orderBooks.has(symbol)) {
      throw new Error(`Symbol ${symbol} already exists`);
    }
    this.orderBooks.set(symbol, new LockFreeOrderBook(symbol, this.batchSize));
    this.symbolConfigs.set(symbol, { baseAsset, quoteAsset });
  }

  createOrder(params: {
    symbol: string;
    side: OrderSide;
    type: OrderType;
    price?: number;
    quantity: number;
    accountId: string;
    clientOrderId?: string;
    timeInForce?: TimeInForce;
    stopPrice?: number;
  }): Order {
    const orderBook = this.orderBooks.get(params.symbol);
    if (!orderBook) {
      throw new Error(`Symbol ${params.symbol} not found`);
    }

    const now = microtime();
    const order: Order = {
      id: generateId(),
      clientOrderId: params.clientOrderId,
      symbol: params.symbol,
      side: params.side,
      type: params.type,
      price: params.type === OrderType.MARKET ? 0 : (params.price || 0),
      quantity: params.quantity,
      filledQuantity: 0,
      remainingQuantity: params.quantity,
      status: OrderStatus.PENDING,
      timeInForce: params.timeInForce || TimeInForce.GTC,
      createdAt: now,
      updatedAt: now,
      accountId: params.accountId,
      stopPrice: params.stopPrice
    };

    return order;
  }

  submitOrder(order: Order): void {
    const orderBook = this.orderBooks.get(order.symbol);
    if (!orderBook) {
      throw new Error(`Symbol ${order.symbol} not found`);
    }

    orderBook.submitOrder(order);
    this.orderCounter.increment();
  }

  processOrder(order: Order): MatchingResult {
    const startTime = microtime();
    const orderBook = this.orderBooks.get(order.symbol);
    if (!orderBook) {
      throw new Error(`Symbol ${order.symbol} not found`);
    }

    orderBook.submitOrder(order);
    const results = orderBook.processAll();
    const result = results[0] || { trades: [], updatedOrders: [], takerOrder: order };

    this.handleResults([result]);

    const latency = microtime() - startTime;
    this.updateStats(latency);

    return result;
  }

  submitAndProcess(order: Order): MatchingResult {
    const startTime = microtime();
    const orderBook = this.orderBooks.get(order.symbol);
    if (!orderBook) {
      throw new Error(`Symbol ${order.symbol} not found`);
    }

    orderBook.submitOrder(order);
    const results = orderBook.processAll();
    const result = results[0] || { trades: [], updatedOrders: [], takerOrder: order };

    this.handleResults([result]);

    const latency = microtime() - startTime;
    this.updateStats(latency);

    return result;
  }

  processBatch(): MatchingResult[] {
    const allResults: MatchingResult[] = [];

    for (const [, orderBook] of this.orderBooks) {
      const results = orderBook.processBatch();
      allResults.push(...results);
    }

    if (allResults.length > 0) {
      this.handleResults(allResults);
    }

    return allResults;
  }

  processAllPending(): MatchingResult[] {
    const allResults: MatchingResult[] = [];

    for (const [, orderBook] of this.orderBooks) {
      const results = orderBook.processAll();
      allResults.push(...results);
    }

    if (allResults.length > 0) {
      this.handleResults(allResults);
    }

    return allResults;
  }

  private handleResults(results: MatchingResult[]): void {
    for (const result of results) {
      for (const trade of result.trades) {
        this.trades.push(trade);
        this.tradeCounter.increment();
        this.volumeCounter.increment(trade.quantity * trade.price);
        this.emit('trade', trade);
      }

      for (const updatedOrder of result.updatedOrders) {
        this.orders.set(updatedOrder.id, updatedOrder);
        this.emit('orderUpdate', updatedOrder);
      }

      this.orders.set(result.takerOrder.id, result.takerOrder);
      this.emit('orderUpdate', result.takerOrder);
    }
  }

  startAutoProcessing(): void {
    if (this.processingInterval) return;

    this.isProcessing = true;
    this.processingInterval = setInterval(() => {
      if (!this.isProcessing) return;

      const startTime = microtime();
      const results = this.processBatch();

      if (results.length > 0) {
        const latency = microtime() - startTime;
        this.updateStats(latency / results.length);
      }
    }, this.processingIntervalMs);
  }

  stopAutoProcessing(): void {
    this.isProcessing = false;
    if (this.processingInterval) {
      clearInterval(this.processingInterval);
      this.processingInterval = undefined;
    }
  }

  cancelOrder(orderId: string): Order | null {
    const order = this.orders.get(orderId);
    if (!order) return null;

    const orderBook = this.orderBooks.get(order.symbol);
    if (!orderBook) return null;

    const cancelled = orderBook.cancelOrder(orderId);
    if (cancelled) {
      this.orders.set(orderId, cancelled);
      this.emit('orderUpdate', cancelled);
    }

    return cancelled;
  }

  getOrder(orderId: string): Order | undefined {
    return this.orders.get(orderId);
  }

  getOrderBook(symbol: string, depth: number = 20) {
    const orderBook = this.orderBooks.get(symbol);
    if (!orderBook) {
      throw new Error(`Symbol ${symbol} not found`);
    }
    return orderBook.getOrderBook(depth);
  }

  getMarketData(symbol: string): MarketData {
    const orderBook = this.orderBooks.get(symbol);
    if (!orderBook) {
      throw new Error(`Symbol ${symbol} not found`);
    }

    const symbolTrades = this.trades.filter(t => t.symbol === symbol);
    const last24h = symbolTrades.filter(t => t.createdAt > timestamp() - 86400000);

    const prices = last24h.map(t => t.price);
    const lastTrade = symbolTrades[symbolTrades.length - 1];

    return {
      symbol,
      bestBid: orderBook.getBestBid(),
      bestAsk: orderBook.getBestAsk(),
      lastPrice: lastTrade?.price,
      volume24h: last24h.reduce((sum, t) => sum + t.quantity, 0),
      high24h: prices.length > 0 ? Math.max(...prices) : 0,
      low24h: prices.length > 0 ? Math.min(...prices) : 0,
      open24h: last24h[0]?.price || 0,
      timestamp: timestamp()
    };
  }

  getTrades(symbol?: string, limit: number = 100): Trade[] {
    let trades = this.trades;
    if (symbol) {
      trades = trades.filter(t => t.symbol === symbol);
    }
    return trades.slice(-limit).reverse();
  }

  getSymbols(): string[] {
    return Array.from(this.orderBooks.keys());
  }

  getStats(): EngineStats {
    return {
      ...this.stats,
      totalOrders: this.orderCounter.get(),
      totalTrades: this.tradeCounter.get(),
      totalVolume: this.volumeCounter.get(),
      queueUtilization: this.orderQueue.getUtilization()
    };
  }

  getPendingOrderCount(): number {
    let total = 0;
    for (const [, orderBook] of this.orderBooks) {
      total += orderBook.getPendingCount();
    }
    return total;
  }

  private updateStats(latency: number): void {
    this.stats.totalOrders++;
    this.latencyHistory.push(latency);

    if (this.latencyHistory.length > 1000) {
      this.latencyHistory.shift();
    }

    this.stats.avgLatency =
      this.latencyHistory.reduce((a, b) => a + b, 0) / this.latencyHistory.length;
    this.stats.peakLatency = Math.max(...this.latencyHistory);

    const now = timestamp();
    this.orderHistory.push({ count: this.stats.totalOrders, timestamp: now });

    const windowStart = now - 1000;
    this.orderHistory = this.orderHistory.filter(o => o.timestamp > windowStart);

    if (this.orderHistory.length >= 2) {
      const first = this.orderHistory[0];
      const last = this.orderHistory[this.orderHistory.length - 1];
      const duration = (last.timestamp - first.timestamp) / 1000;
      if (duration > 0) {
        this.stats.ordersPerSecond = (last.count - first.count) / duration;
      }
    }
  }

  getBookStats(): Record<string, ReturnType<LockFreeOrderBook['getStats']>> {
    const result: Record<string, ReturnType<LockFreeOrderBook['getStats']>> = {};
    for (const [symbol, orderBook] of this.orderBooks) {
      result[symbol] = orderBook.getStats();
    }
    return result;
  }
}
