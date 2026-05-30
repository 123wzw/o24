export enum ChannelStatus {
  PENDING = 'pending',
  OPEN = 'open',
  CLOSING = 'closing',
  CLOSED = 'closed',
  DISPUTED = 'disputed'
}

export enum HTLCStatus {
  PENDING = 'pending',
  LOCKED = 'locked',
  REDEEMED = 'redeemed',
  EXPIRED = 'expired',
  FAILED = 'failed'
}

export interface ChannelParticipant {
  address: string;
  balance: number;
  reservedBalance: number;
  publicKey?: string;
}

export interface Channel {
  id: string;
  fundingTxHash: string;
  status: ChannelStatus;
  participants: {
    a: ChannelParticipant;
    b: ChannelParticipant;
  };
  capacity: number;
  feeRate: number;
  createdAt: number;
  updatedAt: number;
  expiryHeight?: number;
  currentStateNonce: number;
  lastSettlementTx?: string;
}

export interface HTLC {
  id: string;
  channelId: string;
  sender: string;
  recipient: string;
  amount: number;
  hashLock: string;
  preimage?: string;
  expiry: number;
  status: HTLCStatus;
  createdAt: number;
  updatedAt: number;
  route?: string[];
  hopIndex?: number;
}

export interface ChannelStateUpdate {
  channelId: string;
  nonce: number;
  balanceA: number;
  balanceB: number;
  htlcs: HTLC[];
  signatureA?: string;
  signatureB?: string;
  timestamp: number;
}

export interface PaymentRoute {
  id: string;
  path: string[];
  channels: string[];
  totalAmount: number;
  totalFees: number;
  expiry: number;
  hops: HopInfo[];
}

export interface HopInfo {
  channelId: string;
  fromNode: string;
  toNode: string;
  amount: number;
  fee: number;
}

export interface PaymentResult {
  success: boolean;
  paymentHash?: string;
  preimage?: string;
  error?: string;
  route?: PaymentRoute;
  timestamp: number;
}

export interface ChannelStats {
  totalChannels: number;
  openChannels: number;
  totalCapacity: number;
  totalVolume: number;
  averageChannelAge: number;
}

export interface LightningNode {
  address: string;
  publicKey: string;
  alias: string;
  channels: string[];
  capacity: number;
  isOnline: boolean;
  lastSeen: number;
}

export interface RouteFindOptions {
  maxHops?: number;
  maxFee?: number;
  minChannelCapacity?: number;
  timeoutSeconds?: number;
}
