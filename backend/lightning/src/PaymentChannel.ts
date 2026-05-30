import EventEmitter from 'eventemitter3';
import { generateId, generateHash, timestamp } from '@hft/types';
import {
  Channel,
  ChannelStatus,
  HTLC,
  HTLCStatus,
  ChannelStateUpdate,
  ChannelParticipant
} from './types';

export class PaymentChannel extends EventEmitter {
  private channel: Channel;
  private htlcs: Map<string, HTLC>;
  private stateHistory: ChannelStateUpdate[];
  private readonly disputeTimeout: number = 86400000;

  constructor(
    private participantA: string,
    private participantB: string,
    private initialBalanceA: number,
    private initialBalanceB: number,
    private feeRate: number = 0.001
  ) {
    super();
    this.htlcs = new Map();
    this.stateHistory = [];
    
    this.channel = {
      id: generateId(),
      fundingTxHash: generateHash(`${participantA}${participantB}${timestamp()}`),
      status: ChannelStatus.PENDING,
      participants: {
        a: {
          address: participantA,
          balance: initialBalanceA,
          reservedBalance: 0
        },
        b: {
          address: participantB,
          balance: initialBalanceB,
          reservedBalance: 0
        }
      },
      capacity: initialBalanceA + initialBalanceB,
      feeRate,
      createdAt: timestamp(),
      updatedAt: timestamp(),
      currentStateNonce: 0
    };
  }

  open(): boolean {
    if (this.channel.status !== ChannelStatus.PENDING) {
      return false;
    }
    
    this.channel.status = ChannelStatus.OPEN;
    this.channel.updatedAt = timestamp();
    this.emit('channelOpened', this.channel);
    return true;
  }

  close(initiator: string): boolean {
    if (this.channel.status !== ChannelStatus.OPEN) {
      return false;
    }

    if (initiator !== this.participantA && initiator !== this.participantB) {
      return false;
    }

    const pendingHtlcs = Array.from(this.htlcs.values()).filter(
      h => h.status === HTLCStatus.LOCKED || h.status === HTLCStatus.PENDING
    );

    if (pendingHtlcs.length > 0) {
      this.channel.status = ChannelStatus.CLOSING;
      this.channel.expiryHeight = timestamp() + this.disputeTimeout;
      this.emit('channelClosing', this.channel);
    } else {
      this.finalClose();
    }

    return true;
  }

  private finalClose(): void {
    this.channel.status = ChannelStatus.CLOSED;
    this.channel.updatedAt = timestamp();
    this.channel.lastSettlementTx = generateHash(`settle_${this.channel.id}_${timestamp()}`);
    this.emit('channelClosed', this.channel);
  }

  initiatePayment(
    sender: string,
    recipient: string,
    amount: number,
    hashLock: string,
    expiry: number
  ): HTLC | null {
    if (this.channel.status !== ChannelStatus.OPEN) {
      return null;
    }

    const isSenderA = sender === this.participantA;
    const senderBalance = isSenderA 
      ? this.channel.participants.a.balance - this.channel.participants.a.reservedBalance
      : this.channel.participants.b.balance - this.channel.participants.b.reservedBalance;

    const fee = amount * this.feeRate;
    const totalAmount = amount + fee;

    if (senderBalance < totalAmount) {
      return null;
    }

    const htlc: HTLC = {
      id: generateId(),
      channelId: this.channel.id,
      sender,
      recipient,
      amount,
      hashLock,
      expiry,
      status: HTLCStatus.PENDING,
      createdAt: timestamp(),
      updatedAt: timestamp()
    };

    if (isSenderA) {
      this.channel.participants.a.reservedBalance += totalAmount;
    } else {
      this.channel.participants.b.reservedBalance += totalAmount;
    }

    this.htlcs.set(htlc.id, htlc);
    this.emit('htlcCreated', htlc);

    return htlc;
  }

  acceptHTLC(htlcId: string): boolean {
    const htlc = this.htlcs.get(htlcId);
    if (!htlc || htlc.status !== HTLCStatus.PENDING) {
      return false;
    }

    if (timestamp() > htlc.expiry) {
      htlc.status = HTLCStatus.EXPIRED;
      this.releaseReservedBalance(htlc);
      this.emit('htlcExpired', htlc);
      return false;
    }

    htlc.status = HTLCStatus.LOCKED;
    htlc.updatedAt = timestamp();
    this.emit('htlcLocked', htlc);
    return true;
  }

  redeemHTLC(htlcId: string, preimage: string): boolean {
    const htlc = this.htlcs.get(htlcId);
    if (!htlc || htlc.status !== HTLCStatus.LOCKED) {
      return false;
    }

    const computedHash = generateHash(preimage);
    if (computedHash !== htlc.hashLock) {
      return false;
    }

    const isSenderA = htlc.sender === this.participantA;
    const fee = htlc.amount * this.feeRate;
    const totalAmount = htlc.amount + fee;

    if (isSenderA) {
      this.channel.participants.a.balance -= totalAmount;
      this.channel.participants.a.reservedBalance -= totalAmount;
      this.channel.participants.b.balance += htlc.amount;
    } else {
      this.channel.participants.b.balance -= totalAmount;
      this.channel.participants.b.reservedBalance -= totalAmount;
      this.channel.participants.a.balance += htlc.amount;
    }

    htlc.preimage = preimage;
    htlc.status = HTLCStatus.REDEEMED;
    htlc.updatedAt = timestamp();
    this.channel.updatedAt = timestamp();
    this.channel.currentStateNonce++;

    this.recordStateUpdate();
    this.emit('htlcRedeemed', htlc);
    this.emit('balanceUpdated', this.channel.participants);

    return true;
  }

  expireHTLC(htlcId: string): boolean {
    const htlc = this.htlcs.get(htlcId);
    if (!htlc) {
      return false;
    }

    if (timestamp() <= htlc.expiry && htlc.status === HTLCStatus.LOCKED) {
      return false;
    }

    this.releaseReservedBalance(htlc);
    htlc.status = HTLCStatus.EXPIRED;
    htlc.updatedAt = timestamp();
    this.channel.updatedAt = timestamp();
    this.emit('htlcExpired', htlc);

    return true;
  }

  private releaseReservedBalance(htlc: HTLC): void {
    const isSenderA = htlc.sender === this.participantA;
    const fee = htlc.amount * this.feeRate;
    const totalAmount = htlc.amount + fee;

    if (isSenderA) {
      this.channel.participants.a.reservedBalance -= totalAmount;
    } else {
      this.channel.participants.b.reservedBalance -= totalAmount;
    }
  }

  private recordStateUpdate(): void {
    const update: ChannelStateUpdate = {
      channelId: this.channel.id,
      nonce: this.channel.currentStateNonce,
      balanceA: this.channel.participants.a.balance,
      balanceB: this.channel.participants.b.balance,
      htlcs: Array.from(this.htlcs.values()).filter(h => h.status === HTLCStatus.LOCKED),
      timestamp: timestamp()
    };
    this.stateHistory.push(update);

    if (this.stateHistory.length > 1000) {
      this.stateHistory.shift();
    }
  }

  directPayment(sender: string, recipient: string, amount: number): boolean {
    if (this.channel.status !== ChannelStatus.OPEN) {
      return false;
    }

    const isSenderA = sender === this.participantA;
    const senderParticipant = isSenderA ? this.channel.participants.a : this.channel.participants.b;
    const recipientParticipant = isSenderA ? this.channel.participants.b : this.channel.participants.a;

    const availableBalance = senderParticipant.balance - senderParticipant.reservedBalance;
    
    if (availableBalance < amount) {
      return false;
    }

    senderParticipant.balance -= amount;
    recipientParticipant.balance += amount;
    
    this.channel.updatedAt = timestamp();
    this.channel.currentStateNonce++;
    this.recordStateUpdate();
    
    this.emit('paymentSent', { sender, recipient, amount });
    this.emit('balanceUpdated', this.channel.participants);

    return true;
  }

  getBalance(address: string): number | null {
    if (address === this.participantA) {
      return this.channel.participants.a.balance;
    }
    if (address === this.participantB) {
      return this.channel.participants.b.balance;
    }
    return null;
  }

  getAvailableBalance(address: string): number | null {
    if (address === this.participantA) {
      return this.channel.participants.a.balance - this.channel.participants.a.reservedBalance;
    }
    if (address === this.participantB) {
      return this.channel.participants.b.balance - this.channel.participants.b.reservedBalance;
    }
    return null;
  }

  getChannel(): Channel {
    return { ...this.channel };
  }

  getHTLC(htlcId: string): HTLC | undefined {
    return this.htlcs.get(htlcId);
  }

  getActiveHTLCs(): HTLC[] {
    return Array.from(this.htlcs.values()).filter(
      h => h.status === HTLCStatus.LOCKED || h.status === HTLCStatus.PENDING
    );
  }

  getStateHistory(): ChannelStateUpdate[] {
    return [...this.stateHistory];
  }

  getParticipants(): { a: ChannelParticipant; b: ChannelParticipant } {
    return {
      a: { ...this.channel.participants.a },
      b: { ...this.channel.participants.b }
    };
  }

  dispute(oldState: ChannelStateUpdate): boolean {
    if (oldState.nonce >= this.channel.currentStateNonce) {
      return false;
    }

    this.channel.status = ChannelStatus.DISPUTED;
    this.channel.updatedAt = timestamp();
    this.emit('disputeStarted', { channel: this.channel, oldState });
    return true;
  }

  checkExpiredHTLCs(): void {
    const now = timestamp();
    for (const [htlcId, htlc] of this.htlcs) {
      if ((htlc.status === HTLCStatus.LOCKED || htlc.status === HTLCStatus.PENDING) && now > htlc.expiry) {
        this.expireHTLC(htlcId);
      }
    }
  }

  addFunds(address: string, amount: number): boolean {
    if (this.channel.status !== ChannelStatus.OPEN) {
      return false;
    }

    if (address === this.participantA) {
      this.channel.participants.a.balance += amount;
    } else if (address === this.participantB) {
      this.channel.participants.b.balance += amount;
    } else {
      return false;
    }

    this.channel.capacity += amount;
    this.channel.updatedAt = timestamp();
    this.emit('fundsAdded', { address, amount });
    return true;
  }
}
