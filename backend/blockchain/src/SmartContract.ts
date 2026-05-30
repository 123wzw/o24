import { generateId, generateHash, timestamp } from '@hft/types';
import { SmartContract, ContractCall, ContractABI, ContractFunction } from './types';

type ContractFunctionImpl = (state: Map<string, string>, args: unknown[], caller: string) => unknown;

export class ContractExecutor {
  private contracts: Map<string, SmartContract>;
  private functionRegistry: Map<string, Map<string, ContractFunctionImpl>>;

  constructor() {
    this.contracts = new Map();
    this.functionRegistry = new Map();
  }

  deployContract(
    owner: string,
    name: string,
    functions: Map<string, ContractFunctionImpl>,
    abi: ContractABI
  ): SmartContract {
    const address = generateHash(owner + name + timestamp()).slice(0, 40);
    
    const contract: SmartContract = {
      address,
      owner,
      code: name,
      abi,
      deployedAt: timestamp(),
      state: new Map()
    };

    this.contracts.set(address, contract);
    this.functionRegistry.set(address, functions);

    return contract;
  }

  callContract(call: ContractCall): unknown {
    const contract = this.contracts.get(call.contractAddress);
    if (!contract) {
      throw new Error(`Contract ${call.contractAddress} not found`);
    }

    const functions = this.functionRegistry.get(call.contractAddress);
    if (!functions) {
      throw new Error(`Contract functions not registered`);
    }

    const func = functions.get(call.functionName);
    if (!func) {
      throw new Error(`Function ${call.functionName} not found`);
    }

    const abiFunction = contract.abi.functions.find(f => f.name === call.functionName);
    if (abiFunction?.stateMutability !== 'view' && abiFunction?.stateMutability !== 'pure') {
      return func(contract.state, call.args, call.caller);
    }

    const tempState = new Map(contract.state);
    return func(tempState, call.args, call.caller);
  }

  getContract(address: string): SmartContract | undefined {
    return this.contracts.get(address);
  }

  getContractState(address: string): Map<string, string> {
    const contract = this.contracts.get(address);
    if (!contract) {
      throw new Error(`Contract ${address} not found`);
    }
    return new Map(contract.state);
  }
}

export function createTradeSettlementContract(): {
  abi: ContractABI;
  functions: Map<string, ContractFunctionImpl>;
} {
  const abi: ContractABI = {
    name: 'TradeSettlement',
    functions: [
      {
        name: 'settleTrade',
        inputs: [
          { name: 'tradeId', type: 'string' },
          { name: 'buyer', type: 'string' },
          { name: 'seller', type: 'string' },
          { name: 'amount', type: 'uint256' },
          { name: 'price', type: 'uint256' }
        ],
        outputs: [{ name: 'success', type: 'bool' }],
        stateMutability: 'nonpayable'
      },
      {
        name: 'getTradeCount',
        inputs: [],
        outputs: [{ name: 'count', type: 'uint256' }],
        stateMutability: 'view'
      },
      {
        name: 'getTotalVolume',
        inputs: [],
        outputs: [{ name: 'volume', type: 'uint256' }],
        stateMutability: 'view'
      }
    ],
    events: [
      {
        name: 'TradeSettled',
        inputs: [
          { name: 'tradeId', type: 'string' },
          { name: 'buyer', type: 'string' },
          { name: 'seller', type: 'string' }
        ]
      }
    ]
  };

  const functions = new Map<string, ContractFunctionImpl>();

  functions.set('settleTrade', (state: Map<string, string>, args: unknown[], caller: string) => {
    const [tradeId, buyer, seller, amount, price] = args as [string, string, string, number, number];
    
    const tradeCount = parseInt(state.get('tradeCount') || '0');
    const totalVolume = parseInt(state.get('totalVolume') || '0');
    
    state.set(`trade_${tradeId}`, JSON.stringify({ buyer, seller, amount, price, settler: caller }));
    state.set('tradeCount', (tradeCount + 1).toString());
    state.set('totalVolume', (totalVolume + amount * price).toString());
    
    return true;
  });

  functions.set('getTradeCount', (state: Map<string, string>) => {
    return parseInt(state.get('tradeCount') || '0');
  });

  functions.set('getTotalVolume', (state: Map<string, string>) => {
    return parseInt(state.get('totalVolume') || '0');
  });

  return { abi, functions };
}

export function createKYCRegistryContract(): {
  abi: ContractABI;
  functions: Map<string, ContractFunctionImpl>;
} {
  const abi: ContractABI = {
    name: 'KYCRegistry',
    functions: [
      {
        name: 'registerAccount',
        inputs: [
          { name: 'account', type: 'address' },
          { name: 'kycLevel', type: 'uint8' },
          { name: 'jurisdiction', type: 'string' }
        ],
        outputs: [{ name: 'success', type: 'bool' }],
        stateMutability: 'nonpayable'
      },
      {
        name: 'isVerified',
        inputs: [{ name: 'account', type: 'address' }],
        outputs: [{ name: 'verified', type: 'bool' }],
        stateMutability: 'view'
      },
      {
        name: 'getKYCLevel',
        inputs: [{ name: 'account', type: 'address' }],
        outputs: [{ name: 'level', type: 'uint8' }],
        stateMutability: 'view'
      },
      {
        name: 'updateRiskScore',
        inputs: [
          { name: 'account', type: 'address' },
          { name: 'score', type: 'uint8' }
        ],
        outputs: [],
        stateMutability: 'nonpayable'
      }
    ],
    events: [
      {
        name: 'AccountRegistered',
        inputs: [
          { name: 'account', type: 'address' },
          { name: 'kycLevel', type: 'uint8' }
        ]
      },
      {
        name: 'RiskScoreUpdated',
        inputs: [
          { name: 'account', type: 'address' },
          { name: 'score', type: 'uint8' }
        ]
      }
    ]
  };

  const functions = new Map<string, ContractFunctionImpl>();

  functions.set('registerAccount', (state: Map<string, string>, args: unknown[], caller: string) => {
    const [account, kycLevel, jurisdiction] = args as [string, number, string];
    
    state.set(`kyc_${account}`, JSON.stringify({
      level: kycLevel,
      jurisdiction,
      verified: true,
      registeredBy: caller,
      registeredAt: Date.now()
    }));
    
    return true;
  });

  functions.set('isVerified', (state: Map<string, string>, args: unknown[]) => {
    const [account] = args as [string];
    const data = state.get(`kyc_${account}`);
    if (!data) return false;
    const parsed = JSON.parse(data);
    return parsed.verified === true;
  });

  functions.set('getKYCLevel', (state: Map<string, string>, args: unknown[]) => {
    const [account] = args as [string];
    const data = state.get(`kyc_${account}`);
    if (!data) return 0;
    const parsed = JSON.parse(data);
    return parsed.level || 0;
  });

  functions.set('updateRiskScore', (state: Map<string, string>, args: unknown[]) => {
    const [account, score] = args as [string, number];
    const data = state.get(`kyc_${account}`);
    if (!data) return;
    
    const parsed = JSON.parse(data);
    parsed.riskScore = score;
    state.set(`kyc_${account}`, JSON.stringify(parsed));
  });

  return { abi, functions };
}
