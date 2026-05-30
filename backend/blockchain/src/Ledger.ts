import EventEmitter from 'eventemitter3';
import { Transaction, Trade, generateHash, generateId, timestamp } from '@hft/types';
import { Block, BlockHeader, AccountState, LedgerStats } from './types';
import { MerkleTree } from './MerkleTree';

export class Ledger extends EventEmitter {
  private chain: Block[];
  private pendingTransactions: Transaction[];
  private pendingTrades: Trade[];
  private accounts: Map<string, AccountState>;
  private blockInterval: number;
  private difficulty: number;
  private validatorAddress: string;
  private lastBlockTime: number;
  private blockTimes: number[];

  constructor(validatorAddress: string) {
    super();
    this.chain = [];
    this.pendingTransactions = [];
    this.pendingTrades = [];
    this.accounts = new Map();
    this.blockInterval = 1000;
    this.difficulty = 1;
    this.validatorAddress = validatorAddress;
    this.lastBlockTime = timestamp();
    this.blockTimes = [];
    this.createGenesisBlock();
  }

  private createGenesisBlock(): void {
    const genesisBlock: Block = {
      header: {
        version: 1,
        index: 0,
        previousHash: '0'.repeat(64),
        timestamp: timestamp(),
        merkleRoot: generateHash('genesis'),
        difficulty: this.difficulty,
        nonce: 0,
        validator: this.validatorAddress
      },
      transactions: [],
      trades: [],
      hash: ''
    };
    genesisBlock.hash = this.calculateBlockHash(genesisBlock.header);
    this.chain.push(genesisBlock);
    this.lastBlockTime = genesisBlock.header.timestamp;
  }

  private calculateBlockHash(header: BlockHeader): string {
    const data = `${header.version}${header.index}${header.previousHash}${header.timestamp}${header.merkleRoot}${header.difficulty}${header.nonce}${header.validator}`;
    return generateHash(data);
  }

  private getMerkleRoot(): string {
    const allData = [
      ...this.pendingTransactions.map(t => t.hash),
      ...this.pendingTrades.map(t => t.id)
    ];
    const tree = new MerkleTree(allData);
    return tree.getRoot();
  }

  private mineBlock(header: BlockHeader): number {
    let nonce = 0;
    const target = '0'.repeat(this.difficulty);
    while (true) {
      header.nonce = nonce;
      const hash = this.calculateBlockHash(header);
      if (hash.startsWith(target)) {
        return nonce;
      }
      nonce++;
      if (nonce > 100000) break;
    }
    return nonce;
  }

  createBlock(): Block {
    const latestBlock = this.getLatestBlock();
    const now = timestamp();
    
    const merkleRoot = this.getMerkleRoot();
    
    const header: BlockHeader = {
      version: 1,
      index: latestBlock.header.index + 1,
      previousHash: latestBlock.hash,
      timestamp: now,
      merkleRoot,
      difficulty: this.difficulty,
      nonce: 0,
      validator: this.validatorAddress
    };

    header.nonce = this.mineBlock(header);

    const block: Block = {
      header,
      transactions: [...this.pendingTransactions],
      trades: [...this.pendingTrades],
      hash: this.calculateBlockHash(header)
    };

    this.processBlock(block);
    
    const blockTime = now - this.lastBlockTime;
    this.blockTimes.push(blockTime);
    if (this.blockTimes.length > 100) {
      this.blockTimes.shift();
    }
    this.lastBlockTime = now;

    this.pendingTransactions = [];
    this.pendingTrades = [];

    this.emit('blockCreated', block);
    return block;
  }

  private processBlock(block: Block): void {
    for (const tx of block.transactions) {
      this.executeTransaction(tx);
    }
    this.chain.push(block);
  }

  private executeTransaction(tx: Transaction): void {
    const fromAccount = this.getOrCreateAccount(tx.from);
    const toAccount = this.getOrCreateAccount(tx.to);

    if (tx.from !== 'SYSTEM') {
      const currentBalance = fromAccount.balances.get(tx.symbol) || 0;
      fromAccount.balances.set(tx.symbol, currentBalance - tx.amount);
      fromAccount.nonce++;
    }

    const toBalance = toAccount.balances.get(tx.symbol) || 0;
    toAccount.balances.set(tx.symbol, toBalance + tx.amount);

    this.accounts.set(tx.from, fromAccount);
    this.accounts.set(tx.to, toAccount);
  }

  private getOrCreateAccount(address: string): AccountState {
    let account = this.accounts.get(address);
    if (!account) {
      account = {
        address,
        balances: new Map(),
        nonce: 0,
        storage: new Map()
      };
    }
    return account;
  }

  addTransaction(tx: Omit<Transaction, 'hash' | 'id'>): Transaction {
    const transaction: Transaction = {
      ...tx,
      id: generateId(),
      hash: ''
    };
    transaction.hash = this.calculateTransactionHash(transaction);
    this.pendingTransactions.push(transaction);
    this.emit('transactionAdded', transaction);
    return transaction;
  }

  private calculateTransactionHash(tx: Transaction): string {
    const data = `${tx.from}${tx.to}${tx.symbol}${tx.amount}${tx.type}${tx.timestamp}`;
    return generateHash(data);
  }

  addTrade(trade: Trade): void {
    this.pendingTrades.push(trade);
  }

  addTradeSettlement(trade: Trade): void {
    const buyerTx = this.addTransaction({
      from: trade.sellerAccountId,
      to: trade.buyerAccountId,
      symbol: trade.symbol.split('/')[0],
      amount: trade.quantity,
      type: 'trade',
      timestamp: trade.createdAt
    });

    const quoteSymbol = trade.symbol.split('/')[1];
    const sellerTx = this.addTransaction({
      from: trade.buyerAccountId,
      to: trade.sellerAccountId,
      symbol: quoteSymbol,
      amount: trade.quantity * trade.price,
      type: 'trade',
      timestamp: trade.createdAt
    });

    buyerTx.blockNumber = this.getLatestBlock().header.index + 1;
    sellerTx.blockNumber = this.getLatestBlock().header.index + 1;

    this.addTrade(trade);
  }

  getLatestBlock(): Block {
    return this.chain[this.chain.length - 1];
  }

  getBlock(index: number): Block | undefined {
    return this.chain[index];
  }

  getBlockByHash(hash: string): Block | undefined {
    return this.chain.find(b => b.hash === hash);
  }

  getTransaction(hash: string): Transaction | undefined {
    for (let i = this.chain.length - 1; i >= 0; i--) {
      const tx = this.chain[i].transactions.find(t => t.hash === hash);
      if (tx) return tx;
    }
    return this.pendingTransactions.find(t => t.hash === hash);
  }

  getAccount(address: string): AccountState {
    return this.getOrCreateAccount(address);
  }

  getBalance(address: string, symbol: string): number {
    const account = this.getAccount(address);
    return account.balances.get(symbol) || 0;
  }

  setBalance(address: string, symbol: string, amount: number): void {
    const account = this.getOrCreateAccount(address);
    account.balances.set(symbol, amount);
    this.accounts.set(address, account);
  }

  verifyChain(): boolean {
    for (let i = 1; i < this.chain.length; i++) {
      const currentBlock = this.chain[i];
      const previousBlock = this.chain[i - 1];

      if (currentBlock.header.previousHash !== previousBlock.hash) {
        return false;
      }

      if (currentBlock.hash !== this.calculateBlockHash(currentBlock.header)) {
        return false;
      }
    }
    return true;
  }

  getStats(): LedgerStats {
    const totalTransactions = this.chain.reduce((sum, b) => sum + b.transactions.length, 0);
    const totalTrades = this.chain.reduce((sum, b) => sum + b.trades.length, 0);
    const totalVolume = this.chain.reduce((sum, b) => {
      return sum + b.trades.reduce((s, t) => s + t.quantity * t.price, 0);
    }, 0);

    return {
      blockHeight: this.chain.length - 1,
      totalTransactions,
      totalTrades,
      totalVolume,
      accountsCount: this.accounts.size,
      contractsCount: 0,
      lastBlockTime: this.lastBlockTime,
      avgBlockTime: this.blockTimes.length > 0 
        ? this.blockTimes.reduce((a, b) => a + b, 0) / this.blockTimes.length 
        : 0
    };
  }

  getChain(): Block[] {
    return [...this.chain];
  }

  getPendingTransactions(): Transaction[] {
    return [...this.pendingTransactions];
  }

  getPendingTrades(): Trade[] {
    return [...this.pendingTrades];
  }
}
