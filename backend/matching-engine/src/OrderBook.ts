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
import { PriorityQueue, generateId, microtime, formatPrice, formatQuantity } from '@hft/types';

interface OrderLevel {
  price: number;
  orders: Order[];
  totalQuantity: number;
}

export class OrderBook {
  private symbol: string;
  private bids: PriorityQueue<OrderLevel>;
  private asks: PriorityQueue<OrderLevel>;
  private priceLevelBids: Map<number, OrderLevel>;
  private priceLevelAsks: Map<number, OrderLevel>;
  private orderMap: Map<string, Order>;
  private sequence: number;
  private lastUpdate: number;

  constructor(symbol: string) {
    this.symbol = symbol;
    this.bids = new PriorityQueue<OrderLevel>((a, b) => b.price - a.price);
    this.asks = new PriorityQueue<OrderLevel>((a, b) => a.price - b.price);
    this.priceLevelBids = new Map();
    this.priceLevelAsks = new Map();
    this.orderMap = new Map();
    this.sequence = 0;
    this.lastUpdate = microtime();
  }

  addOrder(order: Order): MatchingResult {
    const startTime = microtime();
    const trades: Trade[] = [];
    const updatedOrders: Order[] = [];

    if (order.type === OrderType.MARKET) {
      const result = this.matchMarketOrder(order, trades, updatedOrders);
      order = result.takerOrder;
    } else {
      const result = this.matchLimitOrder(order, trades, updatedOrders);
      order = result.takerOrder;
      
      if (order.remainingQuantity > 0 && order.status !== OrderStatus.CANCELLED) {
        this.addToOrderBook(order);
      }
    }

    this.lastUpdate = microtime();
    this.sequence++;

    const latency = this.lastUpdate - startTime;
    console.debug(`Order ${order.id} matched in ${latency.toFixed(2)}μs`);

    return {
      trades,
      updatedOrders,
      takerOrder: order
    };
  }

  private matchMarketOrder(
    order: Order,
    trades: Trade[],
    updatedOrders: Order[]
  ): MatchingResult {
    const oppositeSide = order.side === OrderSide.BUY ? this.asks : this.bids;
    const isBuy = order.side === OrderSide.BUY;

    while (order.remainingQuantity > 0 && !oppositeSide.isEmpty()) {
      const bestLevel = oppositeSide.peek()!;
      const matchPrice = bestLevel.price;
      
      for (let i = bestLevel.orders.length - 1; i >= 0 && order.remainingQuantity > 0; i--) {
        const makerOrder = bestLevel.orders[i];
        const tradeQuantity = Math.min(order.remainingQuantity, makerOrder.remainingQuantity);
        
        const trade = this.createTrade(
          order,
          makerOrder,
          matchPrice,
          tradeQuantity
        );
        trades.push(trade);

        order.filledQuantity += tradeQuantity;
        order.remainingQuantity -= tradeQuantity;
        order.updatedAt = microtime();

        makerOrder.filledQuantity += tradeQuantity;
        makerOrder.remainingQuantity -= tradeQuantity;
        makerOrder.updatedAt = microtime();

        if (makerOrder.remainingQuantity === 0) {
          makerOrder.status = OrderStatus.FILLED;
          bestLevel.orders.splice(i, 1);
          bestLevel.totalQuantity -= tradeQuantity;
        } else {
          makerOrder.status = OrderStatus.PARTIALLY_FILLED;
          bestLevel.totalQuantity -= tradeQuantity;
        }
        updatedOrders.push({ ...makerOrder });
      }

      if (bestLevel.orders.length === 0) {
        oppositeSide.pop();
        if (isBuy) {
          this.priceLevelAsks.delete(bestLevel.price);
        } else {
          this.priceLevelBids.delete(bestLevel.price);
        }
      }
    }

    if (order.remainingQuantity > 0) {
      order.status = OrderStatus.CANCELLED;
    } else {
      order.status = OrderStatus.FILLED;
    }

    return { trades, updatedOrders, takerOrder: order };
  }

  private matchLimitOrder(
    order: Order,
    trades: Trade[],
    updatedOrders: Order[]
  ): MatchingResult {
    const isBuy = order.side === OrderSide.BUY;
    const oppositeSide = isBuy ? this.asks : this.bids;
    const oppositeLevels = isBuy ? this.priceLevelAsks : this.priceLevelBids;

    while (order.remainingQuantity > 0 && !oppositeSide.isEmpty()) {
      const bestLevel = oppositeSide.peek()!;
      
      const canMatch = isBuy 
        ? order.price >= bestLevel.price 
        : order.price <= bestLevel.price;
      
      if (!canMatch) break;

      const matchPrice = bestLevel.price;
      
      for (let i = bestLevel.orders.length - 1; i >= 0 && order.remainingQuantity > 0; i--) {
        const makerOrder = bestLevel.orders[i];
        const tradeQuantity = Math.min(order.remainingQuantity, makerOrder.remainingQuantity);
        
        const trade = this.createTrade(
          order,
          makerOrder,
          matchPrice,
          tradeQuantity
        );
        trades.push(trade);

        order.filledQuantity += tradeQuantity;
        order.remainingQuantity -= tradeQuantity;
        order.updatedAt = microtime();

        makerOrder.filledQuantity += tradeQuantity;
        makerOrder.remainingQuantity -= tradeQuantity;
        makerOrder.updatedAt = microtime();

        if (makerOrder.remainingQuantity === 0) {
          makerOrder.status = OrderStatus.FILLED;
          bestLevel.orders.splice(i, 1);
          bestLevel.totalQuantity -= tradeQuantity;
          this.orderMap.delete(makerOrder.id);
        } else {
          makerOrder.status = OrderStatus.PARTIALLY_FILLED;
          bestLevel.totalQuantity -= tradeQuantity;
        }
        updatedOrders.push({ ...makerOrder });
      }

      if (bestLevel.orders.length === 0) {
        oppositeSide.pop();
        oppositeLevels.delete(bestLevel.price);
      }
    }

    if (order.timeInForce === TimeInForce.IOC && order.remainingQuantity > 0) {
      order.status = OrderStatus.CANCELLED;
    } else if (order.timeInForce === TimeInForce.FOK && order.remainingQuantity > 0) {
      order.status = OrderStatus.CANCELLED;
      for (const trade of trades) {
        this.undoTrade(trade, updatedOrders);
      }
      trades.length = 0;
      updatedOrders.length = 0;
      order.filledQuantity = 0;
      order.remainingQuantity = order.quantity;
    } else if (order.remainingQuantity === 0) {
      order.status = OrderStatus.FILLED;
    } else if (order.filledQuantity > 0) {
      order.status = OrderStatus.PARTIALLY_FILLED;
    } else {
      order.status = OrderStatus.OPEN;
    }

    return { trades, updatedOrders, takerOrder: order };
  }

  private undoTrade(trade: Trade, updatedOrders: Order[]): void {
    const buyerIdx = updatedOrders.findIndex(o => o.id === trade.buyerOrderId);
    const sellerIdx = updatedOrders.findIndex(o => o.id === trade.sellerOrderId);
    
    if (buyerIdx !== -1) {
      const order = updatedOrders[buyerIdx];
      order.filledQuantity -= trade.quantity;
      order.remainingQuantity += trade.quantity;
      if (order.remainingQuantity === order.quantity) {
        order.status = OrderStatus.OPEN;
      } else {
        order.status = OrderStatus.PARTIALLY_FILLED;
      }
    }
    
    if (sellerIdx !== -1) {
      const order = updatedOrders[sellerIdx];
      order.filledQuantity -= trade.quantity;
      order.remainingQuantity += trade.quantity;
      if (order.remainingQuantity === order.quantity) {
        order.status = OrderStatus.OPEN;
      } else {
        order.status = OrderStatus.PARTIALLY_FILLED;
      }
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

  private addToOrderBook(order: Order): void {
    const isBuy = order.side === OrderSide.BUY;
    const priceLevels = isBuy ? this.priceLevelBids : this.priceLevelAsks;
    const queue = isBuy ? this.bids : this.asks;

    let level = priceLevels.get(order.price);
    
    if (!level) {
      level = {
        price: order.price,
        orders: [],
        totalQuantity: 0
      };
      priceLevels.set(order.price, level);
      queue.push(level);
    }

    level.orders.unshift(order);
    level.totalQuantity += order.remainingQuantity;
    this.orderMap.set(order.id, order);
  }

  cancelOrder(orderId: string): Order | null {
    const order = this.orderMap.get(orderId);
    if (!order) return null;

    const isBuy = order.side === OrderSide.BUY;
    const priceLevels = isBuy ? this.priceLevelBids : this.priceLevelAsks;
    const level = priceLevels.get(order.price);

    if (level) {
      const idx = level.orders.findIndex(o => o.id === orderId);
      if (idx !== -1) {
        level.orders.splice(idx, 1);
        level.totalQuantity -= order.remainingQuantity;
      }
      if (level.orders.length === 0) {
        priceLevels.delete(order.price);
        const queue = isBuy ? this.bids : this.asks;
        queue.remove(l => l.price === order.price);
      }
    }

    order.status = OrderStatus.CANCELLED;
    order.updatedAt = microtime();
    this.orderMap.delete(orderId);

    return order;
  }

  getOrder(orderId: string): Order | undefined {
    return this.orderMap.get(orderId);
  }

  getOrderBook(depth: number = 20): IOrderBook {
    const bids: OrderBookLevel[] = [];
    const asks: OrderBookLevel[] = [];

    const bidLevels = this.bids.toArray().slice(0, depth);
    const askLevels = this.asks.toArray().slice(0, depth);

    for (const level of bidLevels) {
      bids.push({
        price: level.price,
        quantity: level.totalQuantity,
        orderCount: level.orders.length
      });
    }

    for (const level of askLevels) {
      asks.push({
        price: level.price,
        quantity: level.totalQuantity,
        orderCount: level.orders.length
      });
    }

    return {
      symbol: this.symbol,
      bids,
      asks,
      lastUpdate: this.lastUpdate,
      sequence: this.sequence
    };
  }

  getBestBid(): number | undefined {
    return this.bids.peek()?.price;
  }

  getBestAsk(): number | undefined {
    return this.asks.peek()?.price;
  }

  getOrderCount(): number {
    return this.orderMap.size;
  }

  getSymbol(): string {
    return this.symbol;
  }
}