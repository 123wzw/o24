import { Transaction, Trade } from '@hft/types';

export interface BlockHeader {
  version: number;
  index: number;
  previousHash: string;
  timestamp: number;
  merkleRoot: string;
  difficulty: number;
  nonce: number;
  validator: string;
}

export interface Block {
  header: BlockHeader;
  transactions: Transaction[];
  trades: Trade[];
  hash: string;
}

export interface AccountState {
  address: string;
  balances: Map<string, number>;
  nonce: number;
  code?: string;
  storage: Map<string, string>;
}

export interface SmartContract {
  address: string;
  owner: string;
  code: string;
  abi: ContractABI;
  deployedAt: number;
  state: Map<string, string>;
}

export interface ContractABI {
  name: string;
  functions: ContractFunction[];
  events: ContractEvent[];
}

export interface ContractFunction {
  name: string;
  inputs: ContractParam[];
  outputs: ContractParam[];
  stateMutability: 'view' | 'pure' | 'payable' | 'nonpayable';
}

export interface ContractParam {
  name: string;
  type: string;
}

export interface ContractEvent {
  name: string;
  inputs: ContractParam[];
}

export interface ContractCall {
  contractAddress: string;
  functionName: string;
  args: unknown[];
  caller: string;
  value?: number;
}

export interface LedgerStats {
  blockHeight: number;
  totalTransactions: number;
  totalTrades: number;
  totalVolume: number;
  accountsCount: number;
  contractsCount: number;
  lastBlockTime: number;
  avgBlockTime: number;
}

export interface MerkleProof {
  leaf: string;
  siblings: string[];
  root: string;
}
