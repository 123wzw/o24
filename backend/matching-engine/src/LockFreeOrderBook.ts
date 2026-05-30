import {
  Order,
  OrderSide,
  OrderType,
  OrderStatus,
  Trade,
  OrderBook as IOrderBook,
  OrderBookLevel,
  MatchingResult,
  TimeInForce
} from '@hft/types';
import { generateId, microtime, formatPrice, formatQuantity } from '@hft/types';
import {
  AtomicReference,
  ImmutableOrderBookSnapshot,
  LockFreeOrderPool
} from './LockFreeStructures';

interface PriceLevel {
  price: number;
  orders: Order[];
  totalQuantity: number;
  version: number;
}

export class LockFreeOrderBook {
  private symbol: string;
  private bidLevels: Map<number, PriceLevel>;
  private askLevels: Map<number, PriceLevel>;
  private sortedBidPrices: number[];
  private sortedAskPrices: number[];
  private orderPool: LockFreeOrderPool;
  private snapshotRef: AtomicReference<ImmutableOrderBookSnapshot>;
  private sequence: number;
  private lastUpdate: number;
  private pendingQueue: Order[];
  private batchSize: number;
  private stats: {
    totalProcessed: number;
    totalMatches: number;
    avgBatchSize: number;
    batchCount: number;
  };

  constructor(symbol: string, batchSize: number = 64) {
    this.symbol = symbol;
    this.bidLevels = new Map();
    this.askLevels = new Map();
    this.sortedBidPrices = [];
    this.sortedAskPrices = [];
    this.orderPool = new LockFreeOrderPool();
    this.snapshotRef = new AtomicReference(new ImmutableOrderBookSnapshot(new Map(), new Map(), 0));
    this.sequence = 0;
    this.lastUpdate = microtime();
    this.pendingQueue = [];
    this.batchSize = batchSize;
    this.stats = {
      totalProcessed: 0,
      totalMatches: 0,
      avgBatchSize: 0,
      batchCount: 0
    };
  }

  submitOrder(order: Order): void {
    this.pendingQueue.push(order);
  }

  processBatch(): MatchingResult[] {
    const batch = this.pendingQueue.splice(0, this.batchSize);
    if (batch.length === 0) return [];

    const results: MatchingResult[] = [];

    for (const order of batch) {
      const result = this.matchOrder(order);
      results.push(result);
    }

    this.stats.totalProcessed += batch.length;
    this.stats.batchCount++;
    this.stats.avgBatchSize = this.stats.totalProcessed / this.stats.batchCount;

    this.publishSnapshot();

    return results;
  }

  processAll(): MatchingResult[] {
    const results: MatchingResult[] = [];

    while (this.pendingQueue.length > 0) {
      const batch = this.pendingQueue.splice(0, this.batchSize);
      for (const order of batch) {
        const result = this.matchOrder(order);
        results.push(result);
      }
    }

    if (results.length > 0) {
      this.publishSnapshot();
    }

    return results;
  }

  private matchOrder(order: Order): MatchingResult {
    const startTime = microtime();
    const trades: Trade[] = [];
    const updatedOrders: Order[] = [];

    if (order.type === OrderType.MARKET) {
      this.matchMarketOrder(order, trades, updatedOrders);
    } else {
      this.matchLimitOrder(order, trades, updatedOrders);
    }

    this.lastUpdate = microtime();
    this.sequence++;

    if (trades.length > 0) {
      this.stats.totalMatches += trades.length;
    }

    return { trades, updatedOrders, takerOrder: order };
  }

  private matchMarketOrder(
    order: Order,
    trades: Trade[],
    updatedOrders: Order[]
  ): void {
    const isBuy = order.side === OrderSide.BUY;
    const levels = isBuy ? this.askLevels : this.bidLevels;
    const prices = isBuy ? this.sortedAskPrices : this.sortedBidPrices;

    while (order.remainingQuantity > 0 && prices.length > 0) {
      const bestPrice = prices[0];
      const level = levels.get(bestPrice);
      if (!level || level.orders.length === 0) {
        this.removePriceLevel(levels, prices, bestPrice);
        continue;
      }

      const matchPrice = level.price;

      for (let i = level.orders.length - 1; i >= 0 && order.remainingQuantity > 0; i--) {
        const makerOrder = level.orders[i];
        if (!makerOrder || makerOrder.remainingQuantity <= 0) {
          level.orders.splice(i, 1);
          continue;
        }

        const tradeQuantity = Math.min(order.remainingQuantity, makerOrder.remainingQuantity);

        const trade = this.createTrade(order, makerOrder, matchPrice, tradeQuantity);
        trades.push(trade);

        order.filledQuantity += tradeQuantity;
        order.remainingQuantity -= tradeQuantity;
        order.updatedAt = microtime();

        makerOrder.filledQuantity += tradeQuantity;
        makerOrder.remainingQuantity -= tradeQuantity;
        makerOrder.updatedAt = microtime();

        if (makerOrder.remainingQuantity === 0) {
          makerOrder.status = OrderStatus.FILLED;
          level.orders.splice(i, 1);
          level.totalQuantity -= tradeQuantity;
          this.orderPool.remove(makerOrder.id);
        } else {
          makerOrder.status = OrderStatus.PARTIALLY_FILLED;
          level.totalQuantity -= tradeQuantity;
          this.orderPool.update(makerOrder.id, o => {
            o.filledQuantity = makerOrder.filledQuantity;
            o.remainingQuantity = makerOrder.remainingQuantity;
            o.status = makerOrder.status;
            o.updatedAt = makerOrder.updatedAt;
            return o;
          });
        }
        updatedOrders.push({ ...makerOrder });
      }

      if (level.orders.length === 0) {
        this.removePriceLevel(levels, prices, bestPrice);
      } else {
        level.version++;
      }
    }

    order.status = order.remainingQuantity > 0 ? OrderStatus.CANCELLED : OrderStatus.FILLED;
  }

  private matchLimitOrder(
    order: Order,
    trades: Trade[],
    updatedOrders: Order[]
  ): void {
    const isBuy = order.side === OrderSide.BUY;
    const levels = isBuy ? this.askLevels : this.bidLevels;
    const prices = isBuy ? this.sortedAskPrices : this.sortedBidPrices;

    while (order.remainingQuantity > 0 && prices.length > 0) {
      const bestPrice = prices[0];
      const level = levels.get(bestPrice);
      if (!level || level.orders.length === 0) {
        this.removePriceLevel(levels, prices, bestPrice);
        continue;
      }

      const canMatch = isBuy
        ? order.price >= level.price
        : order.price <= level.price;

      if (!canMatch) break;

      const matchPrice = level.price;

      for (let i = level.orders.length - 1; i >= 0 && order.remainingQuantity > 0; i--) {
        const makerOrder = level.orders[i];
        if (!makerOrder || makerOrder.remainingQuantity <= 0) {
          level.orders.splice(i, 1);
          continue;
        }

        const tradeQuantity = Math.min(order.remainingQuantity, makerOrder.remainingQuantity);

        const trade = this.createTrade(order, makerOrder, matchPrice, tradeQuantity);
        trades.push(trade);

        order.filledQuantity += tradeQuantity;
        order.remainingQuantity -= tradeQuantity;
        order.updatedAt = microtime();

        makerOrder.filledQuantity += tradeQuantity;
        makerOrder.remainingQuantity -= tradeQuantity;
        makerOrder.updatedAt = microtime();

        if (makerOrder.remainingQuantity === 0) {
          makerOrder.status = OrderStatus.FILLED;
          level.orders.splice(i, 1);
          level.totalQuantity -= tradeQuantity;
          this.orderPool.remove(makerOrder.id);
        } else {
          makerOrder.status = OrderStatus.PARTIALLY_FILLED;
          level.totalQuantity -= tradeQuantity;
          this.orderPool.update(makerOrder.id, o => {
            o.filledQuantity = makerOrder.filledQuantity;
            o.remainingQuantity = makerOrder.remainingQuantity;
            o.status = makerOrder.status;
            o.updatedAt = makerOrder.updatedAt;
            return o;
          });
        }
        updatedOrders.push({ ...makerOrder });
      }

      if (level.orders.length === 0) {
        this.removePriceLevel(levels, prices, bestPrice);
      } else {
        level.version++;
      }
    }

    if (order.timeInForce === TimeInForce.IOC && order.remainingQuantity > 0) {
      order.status = OrderStatus.CANCELLED;
    } else if (order.timeInForce === TimeInForce.FOK && order.remainingQuantity > 0) {
      this.undoTrades(trades, updatedOrders, order);
      trades.length = 0;
      updatedOrders.length = 0;
      order.status = OrderStatus.CANCELLED;
    } else if (order.remainingQuantity === 0) {
      order.status = OrderStatus.FILLED;
    } else if (order.filledQuantity > 0) {
      order.status = OrderStatus.PARTIALLY_FILLED;
    } else {
      order.status = OrderStatus.OPEN;
      this.addToBook(order);
    }
  }

  private undoTrades(
    trades: Trade[],
    updatedOrders: Order[],
    takerOrder: Order
  ): void {
    for (const trade of trades) {
      const buyerIdx = updatedOrders.findIndex(o => o.id === trade.buyerOrderId);
      const sellerIdx = updatedOrders.findIndex(o => o.id === trade.sellerOrderId);

      if (buyerIdx !== -1) {
        const order = updatedOrders[buyerIdx];
        order.filledQuantity -= trade.quantity;
        order.remainingQuantity += trade.quantity;
        order.status = order.remainingQuantity === order.quantity
          ? OrderStatus.OPEN
          : OrderStatus.PARTIALLY_FILLED;
      }

      if (sellerIdx !== -1) {
        const order = updatedOrders[sellerIdx];
        order.filledQuantity -= trade.quantity;
        order.remainingQuantity += trade.quantity;
        order.status = order.remainingQuantity === order.quantity
          ? OrderStatus.OPEN
          : OrderStatus.PARTIALLY_FILLED;
      }
    }

    takerOrder.filledQuantity = 0;
    takerOrder.remainingQuantity = takerOrder.quantity;
  }

  private addToBook(order: Order): void {
    const isBuy = order.side === OrderSide.BUY;
    const levels = isBuy ? this.bidLevels : this.askLevels;
    const prices = isBuy ? this.sortedBidPrices : this.sortedAskPrices;

    let level = levels.get(order.price);

    if (!level) {
      level = {
        price: order.price,
        orders: [],
        totalQuantity: 0,
        version: 0
      };
      levels.set(order.price, level);
      this.insertSortedPrice(prices, order.price, isBuy);
    }

    level.orders.unshift(order);
    level.totalQuantity += order.remainingQuantity;
    level.version++;
    this.orderPool.add(order);
  }

  private insertSortedPrice(prices: number[], price: number, isBuy: boolean): void {
    if (isBuy) {
      let i = 0;
      while (i < prices.length && prices[i] > price) i++;
      prices.splice(i, 0, price);
    } else {
      let i = 0;
      while (i < prices.length && prices[i] < price) i++;
      prices.splice(i, 0, price);
    }
  }

  private removePriceLevel(
    levels: Map<number, PriceLevel>,
    prices: number[],
    price: number
  ): void {
    levels.delete(price);
    const idx = prices.indexOf(price);
    if (idx !== -1) {
      prices.splice(idx, 1);
    }
  }

  private createTrade(
    takerOrder: Order,
    makerOrder: Order,
    price: number,
    quantity: number
  ): Trade {
    const isBuy = takerOrder.side === OrderSide.BUY;
    return {
      id: generateId(),
      symbol: this.symbol,
      price: formatPrice(price),
      quantity: formatQuantity(quantity),
      buyerOrderId: isBuy ? takerOrder.id : makerOrder.id,
      sellerOrderId: isBuy ? makerOrder.id : takerOrder.id,
      buyerAccountId: isBuy ? takerOrder.accountId : makerOrder.accountId,
      sellerAccountId: isBuy ? makerOrder.accountId : takerOrder.accountId,
      createdAt: microtime(),
      takerSide: takerOrder.side,
      feeBuyer: quantity * price * 0.001,
      feeSeller: quantity * price * 0.001
    };
  }

  cancelOrder(orderId: string): Order | null {
    const order = this.orderPool.get(orderId);
    if (!order) return null;

    const isBuy = order.side === OrderSide.BUY;
    const levels = isBuy ? this.bidLevels : this.askLevels;
    const prices = isBuy ? this.sortedBidPrices : this.sortedAskPrices;
    const level = levels.get(order.price);

    if (level) {
      const idx = level.orders.findIndex(o => o.id === orderId);
      if (idx !== -1) {
        level.orders.splice(idx, 1);
        level.totalQuantity -= order.remainingQuantity;
        level.version++;
      }
      if (level.orders.length === 0) {
        this.removePriceLevel(levels, prices, order.price);
      }
    }

    order.status = OrderStatus.CANCELLED;
    order.updatedAt = microtime();
    this.orderPool.remove(orderId);

    return order;
  }

  private publishSnapshot(): void {
    const bidMap = new Map<number, Order[]>();
    const askMap = new Map<number, Order[]>();

    this.bidLevels.forEach((level, price) => {
      bidMap.set(price, level.orders.map(o => ({ ...o })));
    });
    this.askLevels.forEach((level, price) => {
      askMap.set(price, level.orders.map(o => ({ ...o })));
    });

    const snapshot = new ImmutableOrderBookSnapshot(bidMap, askMap, this.sequence);
    this.snapshotRef.set(snapshot);
  }

  getSnapshot(): ImmutableOrderBookSnapshot {
    return this.snapshotRef.get().value;
  }

  getOrder(orderId: string): Order | undefined {
    return this.orderPool.get(orderId);
  }

  getOrderBook(depth: number = 20): IOrderBook {
    const snapshot = this.getSnapshot();
    const bids: OrderBookLevel[] = snapshot.getDepth('bid', depth).map(l => ({
      price: l.price,
      quantity: l.quantity,
      orderCount: l.orderCount
    }));
    const asks: OrderBookLevel[] = snapshot.getDepth('ask', depth).map(l => ({
      price: l.price,
      quantity: l.quantity,
      orderCount: l.orderCount
    }));

    return {
      symbol: this.symbol,
      bids,
      asks,
      lastUpdate: this.lastUpdate,
      sequence: this.sequence
    };
  }

  getBestBid(): number | undefined {
    return this.sortedBidPrices.length > 0 ? this.sortedBidPrices[0] : undefined;
  }

  getBestAsk(): number | undefined {
    return this.sortedAskPrices.length > 0 ? this.sortedAskPrices[0] : undefined;
  }

  getOrderCount(): number {
    return this.orderPool.size();
  }

  getPendingCount(): number {
    return this.pendingQueue.length;
  }

  getSymbol(): string {
    return this.symbol;
  }

  getStats() {
    return { ...this.stats };
  }
}
