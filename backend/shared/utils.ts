import { v4 as uuidv4 } from 'uuid';
import { createHash } from 'crypto';

export function generateId(): string {
  return uuidv4();
}

export function generateHash(data: string): string {
  return createHash('sha256').update(data).digest('hex');
}

export function microtime(): number {
  return Number(process.hrtime.bigint()) / 1000;
}

export function timestamp(): number {
  return Date.now();
}

export function formatPrice(price: number, decimals: number = 8): number {
  return Number(price.toFixed(decimals));
}

export function formatQuantity(quantity: number, decimals: number = 8): number {
  return Number(quantity.toFixed(decimals));
}

export class PriorityQueue<T> {
  private heap: T[];
  private comparator: (a: T, b: T) => number;

  constructor(comparator: (a: T, b: T) => number) {
    this.heap = [];
    this.comparator = comparator;
  }

  push(item: T): void {
    this.heap.push(item);
    this.bubbleUp();
  }

  pop(): T | undefined {
    if (this.heap.length === 0) return undefined;
    const root = this.heap[0];
    const last = this.heap.pop();
    if (this.heap.length > 0 && last !== undefined) {
      this.heap[0] = last;
      this.bubbleDown();
    }
    return root;
  }

  peek(): T | undefined {
    return this.heap[0];
  }

  size(): number {
    return this.heap.length;
  }

  isEmpty(): boolean {
    return this.heap.length === 0;
  }

  remove(predicate: (item: T) => boolean): boolean {
    const index = this.heap.findIndex(predicate);
    if (index === -1) return false;
    
    const last = this.heap.pop();
    if (index === this.heap.length) return true;
    
    if (last !== undefined) {
      this.heap[index] = last;
      this.bubbleUp(index);
      this.bubbleDown(index);
    }
    return true;
  }

  toArray(): T[] {
    return [...this.heap].sort(this.comparator);
  }

  private bubbleUp(index?: number): void {
    let current = index ?? this.heap.length - 1;
    while (current > 0) {
      const parent = Math.floor((current - 1) / 2);
      if (this.comparator(this.heap[current], this.heap[parent]) >= 0) break;
      [this.heap[current], this.heap[parent]] = [this.heap[parent], this.heap[current]];
      current = parent;
    }
  }

  private bubbleDown(index: number = 0): void {
    const length = this.heap.length;
    while (true) {
      let smallest = index;
      const left = 2 * index + 1;
      const right = 2 * index + 2;

      if (left < length && this.comparator(this.heap[left], this.heap[smallest]) < 0) {
        smallest = left;
      }
      if (right < length && this.comparator(this.heap[right], this.heap[smallest]) < 0) {
        smallest = right;
      }
      if (smallest === index) break;

      [this.heap[index], this.heap[smallest]] = [this.heap[smallest], this.heap[index]];
      index = smallest;
    }
  }
}