import { microtime } from '@hft/types';

export class LockFreeFIFOQueue<T> {
  private buffer: (T | undefined)[];
  private mask: number;
  private head: number;
  private tail: number;
  private capacity: number;

  constructor(capacity: number = 65536) {
    this.capacity = this.nextPowerOf2(capacity);
    this.mask = this.capacity - 1;
    this.buffer = new Array(this.capacity).fill(undefined);
    this.head = 0;
    this.tail = 0;
  }

  private nextPowerOf2(n: number): number {
    let p = 1;
    while (p < n) p <<= 1;
    return p;
  }

  enqueue(item: T): boolean {
    const currentTail = this.tail;
    const nextTail = (currentTail + 1) & this.mask;

    if (nextTail === this.head) {
      return false;
    }

    this.buffer[currentTail] = item;
    this.tail = nextTail;
    return true;
  }

  dequeue(): T | undefined {
    if (this.head === this.tail) {
      return undefined;
    }

    const item = this.buffer[this.head];
    this.buffer[this.head] = undefined;
    this.head = (this.head + 1) & this.mask;
    return item;
  }

  peek(): T | undefined {
    if (this.head === this.tail) {
      return undefined;
    }
    return this.buffer[this.head];
  }

  isEmpty(): boolean {
    return this.head === this.tail;
  }

  isFull(): boolean {
    return ((this.tail + 1) & this.mask) === this.head;
  }

  size(): number {
    return (this.tail - this.head + this.capacity) & this.mask;
  }

  drain(maxItems: number = Number.MAX_SAFE_INTEGER): T[] {
    const items: T[] = [];
    const limit = Math.min(maxItems, this.size());

    for (let i = 0; i < limit; i++) {
      const item = this.dequeue();
      if (item === undefined) break;
      items.push(item);
    }

    return items;
  }

  getCapacity(): number {
    return this.capacity - 1;
  }

  getUtilization(): number {
    return this.size() / (this.capacity - 1);
  }
}

export class AtomicReference<T> {
  private value: T;
  private version: number;

  constructor(initialValue: T) {
    this.value = initialValue;
    this.version = 0;
  }

  get(): { value: T; version: number } {
    return { value: this.value, version: this.version };
  }

  compareAndSwap(expectedVersion: number, newValue: T): boolean {
    if (this.version === expectedVersion) {
      this.value = newValue;
      this.version++;
      return true;
    }
    return false;
  }

  set(newValue: T): void {
    this.value = newValue;
    this.version++;
  }

  getVersion(): number {
    return this.version;
  }
}

export class StripedCounter {
  private counters: Float64Array;
  private stripeCount: number;

  constructor(stripes: number = 16) {
    this.stripeCount = stripes;
    this.counters = new Float64Array(stripes);
  }

  increment(value: number = 1): void {
    const stripe = this.getStripe();
    this.counters[stripe] += value;
  }

  get(): number {
    let total = 0;
    for (let i = 0; i < this.stripeCount; i++) {
      total += this.counters[i];
    }
    return total;
  }

  reset(): void {
    this.counters.fill(0);
  }

  private getStripe(): number {
    return Math.floor(Math.random() * this.stripeCount);
  }
}

export class LockFreeOrderPool {
  private orders: Map<string, { order: import('@hft/types').Order; version: number }>;
  private freeList: string[];
  private counter: StripedCounter;

  constructor() {
    this.orders = new Map();
    this.freeList = [];
    this.counter = new StripedCounter();
  }

  add(order: import('@hft/types').Order): void {
    this.orders.set(order.id, { order, version: 0 });
    this.counter.increment();
  }

  get(orderId: string): import('@hft/types').Order | undefined {
    return this.orders.get(orderId)?.order;
  }

  update(orderId: string, updater: (order: import('@hft/types').Order) => import('@hft/types').Order): boolean {
    const entry = this.orders.get(orderId);
    if (!entry) return false;

    const updated = updater({ ...entry.order });
    this.orders.set(orderId, { order: updated, version: entry.version + 1 });
    return true;
  }

  remove(orderId: string): import('@hft/types').Order | undefined {
    const entry = this.orders.get(orderId);
    if (!entry) return undefined;

    this.orders.delete(orderId);
    this.freeList.push(orderId);
    this.counter.increment(-1);
    return entry.order;
  }

  size(): number {
    return this.counter.get();
  }

  forEach(callback: (order: import('@hft/types').Order) => void): void {
    this.orders.forEach(entry => callback(entry.order));
  }

  snapshot(): import('@hft/types').Order[] {
    const result: import('@hft/types').Order[] = [];
    this.orders.forEach(entry => result.push({ ...entry.order }));
    return result;
  }
}

export class ImmutableOrderBookSnapshot {
  readonly bids: ReadonlyMap<number, import('@hft/types').Order[]>;
  readonly asks: ReadonlyMap<number, import('@hft/types').Order[]>;
  readonly sequence: number;
  readonly timestamp: number;

  constructor(
    bids: Map<number, import('@hft/types').Order[]>,
    asks: Map<number, import('@hft/types').Order[]>,
    sequence: number
  ) {
    this.bids = new Map(bids);
    this.asks = new Map(asks);
    this.sequence = sequence;
    this.timestamp = microtime();
  }

  getBestBid(): number | undefined {
    const prices = Array.from(this.bids.keys());
    return prices.length > 0 ? Math.max(...prices) : undefined;
  }

  getBestAsk(): number | undefined {
    const prices = Array.from(this.asks.keys());
    return prices.length > 0 ? Math.min(...prices) : undefined;
  }

  getSpread(): number | undefined {
    const bid = this.getBestBid();
    const ask = this.getBestAsk();
    if (bid === undefined || ask === undefined) return undefined;
    return ask - bid;
  }

  getDepth(side: 'bid' | 'ask', levels: number = 20): { price: number; quantity: number; orderCount: number }[] {
    const book = side === 'bid' ? this.bids : this.asks;
    const prices = Array.from(book.keys());
    const sorted = side === 'bid' ? prices.sort((a, b) => b - a) : prices.sort((a, b) => a - b);

    return sorted.slice(0, levels).map(price => {
      const orders = book.get(price) || [];
      return {
        price,
        quantity: orders.reduce((sum, o) => sum + o.remainingQuantity, 0),
        orderCount: orders.length
      };
    });
  }
}
