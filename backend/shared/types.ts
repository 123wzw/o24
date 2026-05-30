export enum OrderSide {
  BUY = 'buy',
  SELL = 'sell'
}

export enum OrderType {
  LIMIT = 'limit',
  MARKET = 'market',
  STOP = 'stop',
  STOP_LIMIT = 'stop_limit'
}

export enum OrderStatus {
  PENDING = 'pending',
  OPEN = 'open',
  PARTIALLY_FILLED = 'partially_filled',
  FILLED = 'filled',
  CANCELLED = 'cancelled',
  REJECTED = 'rejected'
}

export enum TimeInForce {
  GTC = 'GTC',
  IOC = 'IOC',
  FOK = 'FOK',
  GTD = 'GTD'
}

export interface Order {
  id: string;
  clientOrderId?: string;
  symbol: string;
  side: OrderSide;
  type: OrderType;
  price: number;
  quantity: number;
  filledQuantity: number;
  remainingQuantity: number;
  status: OrderStatus;
  timeInForce: TimeInForce;
  createdAt: number;
  updatedAt: number;
  accountId: string;
  stopPrice?: number;
  fee?: number;
}

export interface Trade {
  id: string;
  symbol: string;
  price: number;
  quantity: number;
  buyerOrderId: string;
  sellerOrderId: string;
  buyerAccountId: string;
  sellerAccountId: string;
  createdAt: number;
  takerSide: OrderSide;
  feeBuyer: number;
  feeSeller: number;
}

export interface OrderBookLevel {
  price: number;
  quantity: number;
  orderCount: number;
}

export interface OrderBook {
  symbol: string;
  bids: OrderBookLevel[];
  asks: OrderBookLevel[];
  lastUpdate: number;
  sequence: number;
}

export interface MatchingResult {
  trades: Trade[];
  updatedOrders: Order[];
  takerOrder: Order;
}

export interface MarketData {
  symbol: string;
  bestBid?: number;
  bestAsk?: number;
  lastPrice?: number;
  volume24h: number;
  high24h: number;
  low24h: number;
  open24h: number;
  timestamp: number;
}

export interface Account {
  id: string;
  balances: Map<string, number>;
  createdAt: number;
  updatedAt: number;
}

export interface Transaction {
  id: string;
  from: string;
  to: string;
  symbol: string;
  amount: number;
  type: 'deposit' | 'withdrawal' | 'trade' | 'transfer';
  timestamp: number;
  hash: string;
  blockNumber?: number;
}

export interface Alert {
  id: string;
  type: 'money_laundering' | 'market_manipulation' | 'wash_trading' | 'spoofing' | 'insider_trading';
  severity: 'low' | 'medium' | 'high' | 'critical';
  accountId: string;
  description: string;
  evidence: Record<string, unknown>;
  timestamp: number;
  status: 'open' | 'investigating' | 'resolved' | 'dismissed';
}