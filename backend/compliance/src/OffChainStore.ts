import EventEmitter from 'eventemitter3';
import { generateHash, generateId, timestamp, Trade, Transaction } from '@hft/types';
import { MerkleTree } from '@hft/blockchain';
import {
  DataFingerprint,
  OffChainBatch,
  OffChainBatch as OCBatch
} from './types';

export class OffChainStore extends EventEmitter {
  private batches: Map<string, OffChainBatch>;
  private pendingBatches: OffChainBatch[];
  private fingerprints: Map<string, DataFingerprint>;
  private dataStore: Map<string, Map<string, unknown[]>>;
  private batchSize: number;
  private flushInterval: number;
  private flushTimer?: NodeJS.Timeout;
  private stats: {
    totalRecords: number;
    totalBatches: number;
    pendingRecords: number;
    avgBatchSize: number;
    lastFlush: number;
  };

  constructor(batchSize: number = 1000, flushInterval: number = 5000) {
    super();
    this.batches = new Map();
    this.pendingBatches = [];
    this.fingerprints = new Map();
    this.dataStore = new Map();
    this.batchSize = batchSize;
    this.flushInterval = flushInterval;
    this.stats = {
      totalRecords: 0,
      totalBatches: 0,
      pendingRecords: 0,
      avgBatchSize: 0,
      lastFlush: 0
    };
  }

  startAutoFlush(): void {
    this.flushTimer = setInterval(() => {
      this.flushPending();
    }, this.flushInterval);
  }

  stopAutoFlush(): void {
    if (this.flushTimer) {
      clearInterval(this.flushTimer);
      this.flushTimer = undefined;
    }
  }

  storeTrade(trade: Trade): DataFingerprint {
    return this.storeRecord('trade', trade.id, trade);
  }

  storeTransaction(tx: Transaction): DataFingerprint {
    return this.storeRecord('transaction', tx.id, tx);
  }

  storeOrder(order: { id: string; [key: string]: unknown }): DataFingerprint {
    return this.storeRecord('order', order.id, order);
  }

  storeKYCData(accountId: string, data: unknown): DataFingerprint {
    return this.storeRecord('kyc', accountId, data);
  }

  storeSurveillanceData(alertId: string, data: unknown): DataFingerprint {
    return this.storeRecord('surveillance', alertId, data);
  }

  private storeRecord(
    dataType: DataFingerprint['dataType'],
    recordId: string,
    data: unknown
  ): DataFingerprint {
    if (!this.dataStore.has(dataType)) {
      this.dataStore.set(dataType, new Map());
    }
    this.dataStore.get(dataType)!.set(recordId, [data]);
    this.stats.totalRecords++;

    const fingerprint = this.generateFingerprint(dataType, recordId, data);

    let pendingBatch = this.pendingBatches.find(b => b.dataType === dataType && b.records.length < this.batchSize);

    if (!pendingBatch) {
      pendingBatch = this.createBatch(dataType);
      this.pendingBatches.push(pendingBatch);
    }

    pendingBatch.records.push(data);
    this.stats.pendingRecords = this.pendingBatches.reduce((sum, b) => sum + b.records.length, 0);

    this.fingerprints.set(recordId, fingerprint);

    if (pendingBatch.records.length >= this.batchSize) {
      this.commitBatch(pendingBatch.id);
    }

    this.emit('recordStored', { dataType, recordId, fingerprint });
    return fingerprint;
  }

  private generateFingerprint(
    dataType: DataFingerprint['dataType'],
    recordId: string,
    data: unknown
  ): DataFingerprint {
    const serialized = JSON.stringify(data);
    const dataHash = generateHash(serialized);
    const dataSize = new Blob([serialized]).size;

    return {
      id: generateId(),
      dataType,
      dataHash,
      merkleRoot: '',
      batchId: '',
      timestamp: timestamp(),
      dataSize,
      recordCount: 1,
      metadata: { recordId }
    };
  }

  private createBatch(dataType: DataFingerprint['dataType']): OffChainBatch {
    const batchId = generateId();
    const batch: OffChainBatch = {
      id: batchId,
      dataType,
      records: [],
      fingerprint: {
        id: generateId(),
        dataType,
        dataHash: '',
        merkleRoot: '',
        batchId,
        timestamp: timestamp(),
        dataSize: 0,
        recordCount: 0,
        metadata: {}
      },
      createdAt: timestamp(),
      status: 'pending'
    };

    this.batches.set(batchId, batch);
    this.stats.totalBatches++;
    return batch;
  }

  commitBatch(batchId: string): OffChainBatch | null {
    const batch = this.batches.get(batchId);
    if (!batch || batch.status !== 'pending') return null;

    const hashes = batch.records.map(r => generateHash(JSON.stringify(r)));
    const merkleTree = new MerkleTree(hashes);
    const merkleRoot = merkleTree.getRoot();

    const totalSize = batch.records.reduce((sum, r) => {
      return sum + new Blob([JSON.stringify(r)]).size;
    }, 0);

    batch.fingerprint.merkleRoot = merkleRoot;
    batch.fingerprint.batchId = batchId;
    batch.fingerprint.dataSize = totalSize;
    batch.fingerprint.recordCount = batch.records.length;
    batch.fingerprint.dataHash = generateHash(hashes.join(''));

    batch.status = 'committed';
    batch.committedAt = timestamp();

    this.pendingBatches = this.pendingBatches.filter(b => b.id !== batchId);
    this.stats.pendingRecords = this.pendingBatches.reduce((sum, b) => sum + b.records.length, 0);
    this.stats.avgBatchSize = this.stats.totalBatches > 0
      ? this.stats.totalRecords / this.stats.totalBatches
      : 0;
    this.stats.lastFlush = timestamp();

    this.emit('batchCommitted', batch);
    return batch;
  }

  flushPending(): OffChainBatch[] {
    const committed: OffChainBatch[] = [];

    for (const batch of [...this.pendingBatches]) {
      if (batch.records.length > 0) {
        const result = this.commitBatch(batch.id);
        if (result) committed.push(result);
      }
    }

    return committed;
  }

  getBatch(batchId: string): OffChainBatch | undefined {
    return this.batches.get(batchId);
  }

  getFingerprint(recordId: string): DataFingerprint | undefined {
    return this.fingerprints.get(recordId);
  }

  getRecord<T = unknown>(dataType: string, recordId: string): T | undefined {
    const records = this.dataStore.get(dataType)?.get(recordId);
    return records ? (records[0] as T) : undefined;
  }

  verifyFingerprint(recordId: string): boolean {
    const fingerprint = this.fingerprints.get(recordId);
    if (!fingerprint) return false;

    const record = this.dataStore.get(fingerprint.dataType)?.get(recordId);
    if (!record || !record[0]) return false;

    const currentHash = generateHash(JSON.stringify(record[0]));
    return currentHash === fingerprint.dataHash;
  }

  verifyBatch(batchId: string): boolean {
    const batch = this.batches.get(batchId);
    if (!batch || batch.status !== 'committed') return false;

    const hashes = batch.records.map(r => generateHash(JSON.stringify(r)));
    const merkleTree = new MerkleTree(hashes);
    const currentRoot = merkleTree.getRoot();

    return currentRoot === batch.fingerprint.merkleRoot;
  }

  generateOnChainPayload(maxBatches: number = 100): {
    fingerprints: DataFingerprint[];
    aggregateMerkleRoot: string;
    batchCount: number;
    totalRecords: number;
  } {
    const committedBatches = Array.from(this.batches.values())
      .filter(b => b.status === 'committed' && !b.blockNumber)
      .slice(0, maxBatches);

    if (committedBatches.length === 0) {
      return { fingerprints: [], aggregateMerkleRoot: '', batchCount: 0, totalRecords: 0 };
    }

    const fingerprints = committedBatches.map(b => b.fingerprint);
    const merkleRoots = fingerprints.map(f => f.merkleRoot);
    const aggregateTree = new MerkleTree(merkleRoots);

    const totalRecords = fingerprints.reduce((sum, f) => sum + f.recordCount, 0);

    return {
      fingerprints,
      aggregateMerkleRoot: aggregateTree.getRoot(),
      batchCount: committedBatches.length,
      totalRecords
    };
  }

  markBatchesOnChain(blockNumber: number, batchIds: string[]): void {
    for (const batchId of batchIds) {
      const batch = this.batches.get(batchId);
      if (batch) {
        batch.blockNumber = blockNumber;
        batch.status = 'verified';
        this.emit('batchVerified', { batchId, blockNumber });
      }
    }
  }

  getStats() {
    return { ...this.stats };
  }

  getCommittedBatches(): OffChainBatch[] {
    return Array.from(this.batches.values()).filter(b => b.status === 'committed' || b.status === 'verified');
  }

  getPendingBatchCount(): number {
    return this.pendingBatches.length;
  }
}

export class LayeredComplianceBridge {
  private offChainStore: OffChainStore;
  private onChainBuffer: DataFingerprint[];
  private bufferSize: number;
  private lastOnChainCommit: number;
  private stats: {
    onChainCommits: number;
    offChainRecords: number;
    compressionRatio: number;
    avgCommitTime: number;
  };

  constructor(offChainStore: OffChainStore, bufferSize: number = 100) {
    this.offChainStore = offChainStore;
    this.onChainBuffer = [];
    this.bufferSize = bufferSize;
    this.lastOnChainCommit = 0;
    this.stats = {
      onChainCommits: 0,
      offChainRecords: 0,
      compressionRatio: 0,
      avgCommitTime: 0
    };

    this.setupListeners();
  }

  private setupListeners(): void {
    this.offChainStore.on('batchCommitted', (batch: OffChainBatch) => {
      this.onChainBuffer.push(batch.fingerprint);
      this.stats.offChainRecords += batch.fingerprint.recordCount;

      if (this.onChainBuffer.length >= this.bufferSize) {
        this.commitToFingerprintChain();
      }
    });
  }

  private commitToFingerprintChain(): {
    merkleRoot: string;
    fingerprintCount: number;
    totalRecords: number;
    originalDataSize: number;
    fingerprintSize: number;
  } {
    if (this.onChainBuffer.length === 0) {
      return { merkleRoot: '', fingerprintCount: 0, totalRecords: 0, originalDataSize: 0, fingerprintSize: 0 };
    }

    const startTime = timestamp();
    const fingerprints = this.onChainBuffer.splice(0, this.bufferSize);

    const merkleRoots = fingerprints.map(f => f.merkleRoot);
    const aggregateTree = new MerkleTree(merkleRoots);
    const aggregateRoot = aggregateTree.getRoot();

    const totalRecords = fingerprints.reduce((sum, f) => sum + f.recordCount, 0);
    const originalDataSize = fingerprints.reduce((sum, f) => sum + f.dataSize, 0);
    const fingerprintSize = fingerprints.reduce((sum, f) => {
      return sum + new Blob([JSON.stringify(f)]).size;
    }, 0);

    this.stats.onChainCommits++;
    this.stats.compressionRatio = originalDataSize > 0 ? fingerprintSize / originalDataSize : 0;

    const commitTime = timestamp() - startTime;
    this.stats.avgCommitTime = (this.stats.avgCommitTime * (this.stats.onChainCommits - 1) + commitTime) / this.stats.onChainCommits;
    this.lastOnChainCommit = timestamp();

    return {
      merkleRoot: aggregateRoot,
      fingerprintCount: fingerprints.length,
      totalRecords,
      originalDataSize,
      fingerprintSize
    };
  }

  forceCommit() {
    return this.commitToFingerprintChain();
  }

  getStats() {
    return { ...this.stats };
  }

  getPendingFingerprints(): number {
    return this.onChainBuffer.length;
  }
}
