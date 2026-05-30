import EventEmitter from 'eventemitter3';
import { generateId, generateHash, timestamp } from '@hft/types';
import { PaymentChannel } from './PaymentChannel';
import {
  Channel,
  ChannelStatus,
  HTLC,
  HTLCStatus,
  PaymentRoute,
  PaymentResult,
  RouteFindOptions,
  LightningNode,
  ChannelStats
} from './types';

export class LightningNetwork extends EventEmitter {
  private channels: Map<string, PaymentChannel>;
  private nodes: Map<string, LightningNode>;
  private nodeChannels: Map<string, Set<string>>;
  private preimages: Map<string, string>;
  private totalVolume: number;

  constructor() {
    super();
    this.channels = new Map();
    this.nodes = new Map();
    this.nodeChannels = new Map();
    this.preimages = new Map();
    this.totalVolume = 0;
  }

  registerNode(address: string, publicKey: string, alias: string): LightningNode {
    const node: LightningNode = {
      address,
      publicKey,
      alias,
      channels: [],
      capacity: 0,
      isOnline: true,
      lastSeen: timestamp()
    };
    this.nodes.set(address, node);
    this.nodeChannels.set(address, new Set());
    return node;
  }

  openChannel(
    nodeA: string,
    nodeB: string,
    balanceA: number,
    balanceB: number,
    feeRate: number = 0.001
  ): Channel | null {
    if (!this.nodes.has(nodeA) || !this.nodes.has(nodeB)) {
      return null;
    }

    const channel = new PaymentChannel(nodeA, nodeB, balanceA, balanceB, feeRate);
    
    channel.on('channelOpened', (ch) => {
      this.emit('channelOpened', ch);
    });

    channel.on('paymentSent', (data) => {
      this.totalVolume += data.amount;
      this.emit('paymentSent', data);
    });

    channel.on('htlcRedeemed', (htlc) => {
      this.totalVolume += htlc.amount;
    });

    channel.open();

    this.channels.set(channel.getChannel().id, channel);
    this.nodeChannels.get(nodeA)?.add(channel.getChannel().id);
    this.nodeChannels.get(nodeB)?.add(channel.getChannel().id);

    const nodeAData = this.nodes.get(nodeA)!;
    const nodeBData = this.nodes.get(nodeB)!;
    nodeAData.channels.push(channel.getChannel().id);
    nodeBData.channels.push(channel.getChannel().id);
    nodeAData.capacity += balanceA;
    nodeBData.capacity += balanceB;

    return channel.getChannel();
  }

  closeChannel(channelId: string, initiator: string): boolean {
    const channel = this.channels.get(channelId);
    if (!channel) return false;

    const result = channel.close(initiator);
    if (result && channel.getChannel().status === ChannelStatus.CLOSED) {
      this.cleanupChannel(channelId);
    }
    return result;
  }

  private cleanupChannel(channelId: string): void {
    const channel = this.channels.get(channelId);
    if (!channel) return;

    const participants = channel.getParticipants();
    this.nodeChannels.get(participants.a.address)?.delete(channelId);
    this.nodeChannels.get(participants.b.address)?.delete(channelId);
  }

  findRoute(
    sender: string,
    recipient: string,
    amount: number,
    options: RouteFindOptions = {}
  ): PaymentRoute | null {
    const {
      maxHops = 5,
      maxFee = Infinity,
      minChannelCapacity = 0
    } = options;

    if (sender === recipient) return null;

    const visited = new Set<string>();
    const queue: Array<{
      node: string;
      path: string[];
      channels: string[];
      amount: number;
      fee: number;
    }> = [{
      node: sender,
      path: [sender],
      channels: [],
      amount,
      fee: 0
    }];

    while (queue.length > 0) {
      const current = queue.shift()!;
      
      if (current.node === recipient) {
        const hops = current.path.slice(0, -1).map((node, i) => ({
          channelId: current.channels[i],
          fromNode: node,
          toNode: current.path[i + 1],
          amount: current.amount,
          fee: current.fee / current.channels.length
        }));

        return {
          id: generateId(),
          path: current.path,
          channels: current.channels,
          totalAmount: current.amount + current.fee,
          totalFees: current.fee,
          expiry: timestamp() + 3600000,
          hops
        };
      }

      if (current.path.length > maxHops) continue;
      if (visited.has(current.node)) continue;
      visited.add(current.node);

      const channelIds = this.nodeChannels.get(current.node) || new Set();
      
      for (const channelId of channelIds) {
        const channel = this.channels.get(channelId);
        if (!channel) continue;

        const ch = channel.getChannel();
        if (ch.status !== ChannelStatus.OPEN) continue;
        if (ch.capacity < minChannelCapacity) continue;

        const participants = channel.getParticipants();
        const nextNode = participants.a.address === current.node 
          ? participants.b.address 
          : participants.a.address;

        const availableBalance = channel.getAvailableBalance(current.node) || 0;
        const fee = current.amount * ch.feeRate;
        const totalNeeded = current.amount + fee;

        if (availableBalance >= totalNeeded && current.fee + fee <= maxFee) {
          queue.push({
            node: nextNode,
            path: [...current.path, nextNode],
            channels: [...current.channels, channelId],
            amount: current.amount,
            fee: current.fee + fee
          });
        }
      }
    }

    return null;
  }

  sendPayment(
    sender: string,
    recipient: string,
    amount: number
  ): Promise<PaymentResult> {
    return new Promise((resolve) => {
      const route = this.findRoute(sender, recipient, amount);
      
      if (!route) {
        resolve({
          success: false,
          error: 'No route found',
          timestamp: timestamp()
        });
        return;
      }

      const preimage = generateHash(`${sender}${recipient}${amount}${timestamp()}${Math.random()}`);
      const paymentHash = generateHash(preimage);
      this.preimages.set(paymentHash, preimage);

      if (route.path.length === 2) {
        const channelId = route.channels[0];
        const channel = this.channels.get(channelId);
        
        if (!channel) {
          resolve({ success: false, error: 'Channel not found', timestamp: timestamp() });
          return;
        }

        const success = channel.directPayment(sender, recipient, amount);
        resolve({
          success,
          paymentHash,
          preimage: success ? preimage : undefined,
          error: success ? undefined : 'Payment failed',
          route,
          timestamp: timestamp()
        });
        return;
      }

      this.sendMultiHopPayment(route, amount, paymentHash, preimage)
        .then((result) => {
          resolve({
            ...result,
            paymentHash,
            route,
            timestamp: timestamp()
          });
        });
    });
  }

  private async sendMultiHopPayment(
    route: PaymentRoute,
    amount: number,
    paymentHash: string,
    preimage: string
  ): Promise<PaymentResult> {
    const htlcs: { channel: PaymentChannel; htlc: HTLC }[] = [];

    try {
      for (let i = 0; i < route.hops.length; i++) {
        const hop = route.hops[i];
        const channel = this.channels.get(hop.channelId);
        
        if (!channel) {
          throw new Error(`Channel ${hop.channelId} not found`);
        }

        const expiry = timestamp() + (route.hops.length - i) * 3600000;
        const htlc = channel.initiatePayment(
          hop.fromNode,
          hop.toNode,
          amount,
          paymentHash,
          expiry
        );

        if (!htlc) {
          throw new Error(`Failed to create HTLC on channel ${hop.channelId}`);
        }

        channel.acceptHTLC(htlc.id);
        htlcs.push({ channel, htlc });
      }

      for (let i = htlcs.length - 1; i >= 0; i--) {
        const { channel, htlc } = htlcs[i];
        const redeemed = channel.redeemHTLC(htlc.id, preimage);
        
        if (!redeemed) {
          throw new Error(`Failed to redeem HTLC ${htlc.id}`);
        }
      }

      return {
        success: true,
        preimage
      };
    } catch (error) {
      for (const { channel, htlc } of htlcs) {
        channel.expireHTLC(htlc.id);
      }
      return {
        success: false,
        error: (error as Error).message
      };
    }
  }

  getChannel(channelId: string): Channel | undefined {
    return this.channels.get(channelId)?.getChannel();
  }

  getNodeChannels(nodeAddress: string): Channel[] {
    const channelIds = this.nodeChannels.get(nodeAddress) || new Set();
    const channels: Channel[] = [];
    
    for (const channelId of channelIds) {
      const channel = this.channels.get(channelId);
      if (channel) {
        channels.push(channel.getChannel());
      }
    }
    
    return channels;
  }

  getNode(address: string): LightningNode | undefined {
    return this.nodes.get(address);
  }

  getStats(): ChannelStats {
    let openChannels = 0;
    let totalCapacity = 0;
    let totalAge = 0;
    const now = timestamp();

    for (const channel of this.channels.values()) {
      const ch = channel.getChannel();
      if (ch.status === ChannelStatus.OPEN) {
        openChannels++;
      }
      totalCapacity += ch.capacity;
      totalAge += now - ch.createdAt;
    }

    return {
      totalChannels: this.channels.size,
      openChannels,
      totalCapacity,
      totalVolume: this.totalVolume,
      averageChannelAge: this.channels.size > 0 ? totalAge / this.channels.size : 0
    };
  }

  getAllChannels(): Channel[] {
    return Array.from(this.channels.values()).map(c => c.getChannel());
  }

  getAllNodes(): LightningNode[] {
    return Array.from(this.nodes.values());
  }

  checkExpiredHTLCs(): void {
    for (const channel of this.channels.values()) {
      channel.checkExpiredHTLCs();
    }
  }

  getNodeBalance(nodeAddress: string): { total: number; available: number } {
    let total = 0;
    let available = 0;

    const channelIds = this.nodeChannels.get(nodeAddress) || new Set();
    for (const channelId of channelIds) {
      const channel = this.channels.get(channelId);
      if (channel) {
        total += channel.getBalance(nodeAddress) || 0;
        available += channel.getAvailableBalance(nodeAddress) || 0;
      }
    }

    return { total, available };
  }
}
