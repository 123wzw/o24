import { useState, useEffect } from 'react';
import {
  Blocks,
  Hash,
  Clock,
  Users,
  DollarSign,
  ChevronRight,
  Search,
  Shield,
  FileText,
  Link2
} from 'lucide-react';
import { cn } from '../utils/cn';

interface Block {
  id: number;
  hash: string;
  previousHash: string;
  timestamp: string;
  transactions: number;
  size: number;
  miner: string;
  nonce: number;
  gasUsed: number;
  gasLimit: number;
}

interface Transaction {
  hash: string;
  block: number;
  from: string;
  to: string;
  value: number;
  fee: number;
  status: 'confirmed' | 'pending' | 'failed';
  timestamp: string;
  type: 'transfer' | 'contract' | 'stake';
}

const generateBlocks = (count: number = 10): Block[] => {
  const blocks: Block[] = [];
  const now = Date.now();
  
  for (let i = 0; i < count; i++) {
    const baseHash = '0x' + Array(64).fill(0).map(() => 
      Math.floor(Math.random() * 16).toString(16)
    ).join('');
    
    blocks.push({
      id: 18456789 - i,
      hash: baseHash,
      previousHash: '0x' + Array(64).fill(0).map(() => 
        Math.floor(Math.random() * 16).toString(16)
      ).join(''),
      timestamp: new Date(now - i * 15000).toLocaleString(),
      transactions: Math.floor(Math.random() * 200) + 50,
      size: Math.floor(Math.random() * 500) + 100,
      miner: '0x' + Array(12).fill(0).map(() => 
        Math.floor(Math.random() * 16).toString(16)
      ).join('') + '...',
      nonce: Math.floor(Math.random() * 1000000),
      gasUsed: Math.floor(Math.random() * 15000000) + 1000000,
      gasLimit: 30000000
    });
  }
  
  return blocks;
};

const generateTransactions = (count: number = 20): Transaction[] => {
  const txs: Transaction[] = [];
  const now = Date.now();
  
  const types: Transaction['type'][] = ['transfer', 'contract', 'stake'];
  const statuses: Transaction['status'][] = ['confirmed', 'confirmed', 'confirmed', 'pending', 'failed'];
  
  for (let i = 0; i < count; i++) {
    txs.push({
      hash: '0x' + Array(64).fill(0).map(() => 
        Math.floor(Math.random() * 16).toString(16)
      ).join(''),
      block: 18456789 - Math.floor(Math.random() * 100),
      from: '0x' + Array(10).fill(0).map(() => 
        Math.floor(Math.random() * 16).toString(16)
      ).join('') + '...',
      to: '0x' + Array(10).fill(0).map(() => 
        Math.floor(Math.random() * 16).toString(16)
      ).join('') + '...',
      value: Math.random() * 10 + 0.001,
      fee: Math.random() * 0.01 + 0.0001,
      status: statuses[Math.floor(Math.random() * statuses.length)],
      timestamp: new Date(now - i * 8000).toLocaleTimeString(),
      type: types[Math.floor(Math.random() * types.length)]
    });
  }
  
  return txs;
};

export default function Blockchain() {
  const [blocks, setBlocks] = useState<Block[]>(generateBlocks());
  const [transactions, setTransactions] = useState<Transaction[]>(generateTransactions());
  const [selectedBlock, setSelectedBlock] = useState<Block | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState<'blocks' | 'transactions'>('blocks');

  useEffect(() => {
    const interval = setInterval(() => {
      setBlocks(prev => {
        const newBlock: Block = {
          id: prev[0].id + 1,
          hash: '0x' + Array(64).fill(0).map(() => 
            Math.floor(Math.random() * 16).toString(16)
          ).join(''),
          previousHash: prev[0].hash,
          timestamp: new Date().toLocaleString(),
          transactions: Math.floor(Math.random() * 200) + 50,
          size: Math.floor(Math.random() * 500) + 100,
          miner: '0x' + Array(12).fill(0).map(() => 
            Math.floor(Math.random() * 16).toString(16)
          ).join('') + '...',
          nonce: Math.floor(Math.random() * 1000000),
          gasUsed: Math.floor(Math.random() * 15000000) + 1000000,
          gasLimit: 30000000
        };
        return [newBlock, ...prev.slice(0, 19)];
      });

      if (Math.random() > 0.5) {
        const newTx: Transaction = {
          hash: '0x' + Array(64).fill(0).map(() => 
            Math.floor(Math.random() * 16).toString(16)
          ).join(''),
          block: 18456789,
          from: '0x' + Array(10).fill(0).map(() => 
            Math.floor(Math.random() * 16).toString(16)
          ).join('') + '...',
          to: '0x' + Array(10).fill(0).map(() => 
            Math.floor(Math.random() * 16).toString(16)
          ).join('') + '...',
          value: Math.random() * 5 + 0.001,
          fee: Math.random() * 0.01 + 0.0001,
          status: 'confirmed',
          timestamp: new Date().toLocaleTimeString(),
          type: 'transfer'
        };
        setTransactions(prev => [newTx, ...prev.slice(0, 29)]);
      }
    }, 5000);

    return () => clearInterval(interval);
  }, []);

  const stats = {
    blockHeight: blocks[0]?.id || 0,
    totalTransactions: blocks.reduce((sum, b) => sum + b.transactions, 0),
    averageBlockTime: 15,
    hashRate: 125.6,
    networkUtilization: ((blocks[0]?.gasUsed || 0) / (blocks[0]?.gasLimit || 30000000) * 100).toFixed(1),
    totalStaked: 12500000
  };

  const formatHash = (hash: string, length: number = 8) => 
    hash.slice(0, length) + '...' + hash.slice(-4);

  const getStatusColor = (status: Transaction['status']) => {
    switch (status) {
      case 'confirmed': return 'bg-green-500/20 text-green-400';
      case 'pending': return 'bg-yellow-500/20 text-yellow-400';
      case 'failed': return 'bg-red-500/20 text-red-400';
    }
  };

  const getTypeIcon = (type: Transaction['type']) => {
    switch (type) {
      case 'transfer': return <DollarSign className="w-4 h-4" />;
      case 'contract': return <FileText className="w-4 h-4" />;
      case 'stake': return <Shield className="w-4 h-4" />;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">区块链浏览器</h1>
          <p className="text-gray-400 mt-1">浏览链上区块和交易数据</p>
        </div>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
          <input
            type="text"
            placeholder="搜索区块哈希、交易哈希或地址..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="input-field w-96 pl-10"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <div className="glass-panel p-4">
          <div className="flex items-center gap-2 text-gray-400 text-sm mb-2">
            <Blocks className="w-4 h-4" />
            区块高度
          </div>
          <p className="text-xl font-bold">{stats.blockHeight.toLocaleString()}</p>
        </div>
        <div className="glass-panel p-4">
          <div className="flex items-center gap-2 text-gray-400 text-sm mb-2">
            <Hash className="w-4 h-4" />
            24h交易量
          </div>
          <p className="text-xl font-bold">{stats.totalTransactions.toLocaleString()}</p>
        </div>
        <div className="glass-panel p-4">
          <div className="flex items-center gap-2 text-gray-400 text-sm mb-2">
            <Clock className="w-4 h-4" />
            平均出块
          </div>
          <p className="text-xl font-bold">{stats.averageBlockTime}s</p>
        </div>
        <div className="glass-panel p-4">
          <div className="flex items-center gap-2 text-gray-400 text-sm mb-2">
            <Shield className="w-4 h-4" />
            哈希率
          </div>
          <p className="text-xl font-bold">{stats.hashRate} EH/s</p>
        </div>
        <div className="glass-panel p-4">
          <div className="flex items-center gap-2 text-gray-400 text-sm mb-2">
            <Users className="w-4 h-4" />
            网络利用率
          </div>
          <p className="text-xl font-bold">{stats.networkUtilization}%</p>
        </div>
        <div className="glass-panel p-4">
          <div className="flex items-center gap-2 text-gray-400 text-sm mb-2">
            <DollarSign className="w-4 h-4" />
            总质押量
          </div>
          <p className="text-xl font-bold">{(stats.totalStaked / 1000000).toFixed(1)}M ETH</p>
        </div>
      </div>

      <div className="glass-panel">
        <div className="flex items-center gap-4 p-4 border-b border-dark-600">
          <button
            onClick={() => setActiveTab('blocks')}
            className={cn(
              'px-4 py-2 rounded-lg font-medium transition-all',
              activeTab === 'blocks'
                ? 'bg-accent-primary text-white'
                : 'text-gray-400 hover:text-white'
            )}
          >
            <Blocks className="w-4 h-4 inline mr-2" />
            区块
          </button>
          <button
            onClick={() => setActiveTab('transactions')}
            className={cn(
              'px-4 py-2 rounded-lg font-medium transition-all',
              activeTab === 'transactions'
                ? 'bg-accent-primary text-white'
                : 'text-gray-400 hover:text-white'
            )}
          >
            <Hash className="w-4 h-4 inline mr-2" />
            交易
          </button>
        </div>

        <div className="p-4">
          {activeTab === 'blocks' ? (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 space-y-3 max-h-[500px] overflow-auto pr-2">
                {blocks.map((block) => (
                  <div
                    key={block.id}
                    onClick={() => setSelectedBlock(block)}
                    className={cn(
                      'p-4 rounded-lg cursor-pointer transition-all border',
                      selectedBlock?.id === block.id
                        ? 'bg-accent-primary/10 border-accent-primary'
                        : 'bg-dark-700/50 border-transparent hover:bg-dark-700'
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-dark-600 rounded-lg">
                          <Blocks className="w-5 h-5 text-accent-primary" />
                        </div>
                        <div>
                          <p className="font-mono font-medium">Block #{block.id}</p>
                          <p className="text-xs text-gray-400">{block.timestamp}</p>
                        </div>
                      </div>
                      <ChevronRight className="w-5 h-5 text-gray-400" />
                    </div>
                    <div className="grid grid-cols-3 gap-4 mt-3 text-sm">
                      <div>
                        <span className="text-gray-400">交易数</span>
                        <p className="font-mono">{block.transactions}</p>
                      </div>
                      <div>
                        <span className="text-gray-400">大小</span>
                        <p className="font-mono">{block.size} KB</p>
                      </div>
                      <div>
                        <span className="text-gray-400">Gas Used</span>
                        <p className="font-mono">{(block.gasUsed / 1000000).toFixed(1)}M</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="glass-panel-inner p-4">
                {selectedBlock ? (
                  <div className="space-y-4">
                    <h3 className="font-semibold text-lg flex items-center gap-2">
                      <Blocks className="w-5 h-5 text-accent-primary" />
                      区块详情
                    </h3>
                    
                    <div className="space-y-3">
                      <div className="flex justify-between py-2 border-b border-dark-600">
                        <span className="text-gray-400">高度</span>
                        <span className="font-mono">#{selectedBlock.id}</span>
                      </div>
                      <div className="flex justify-between py-2 border-b border-dark-600">
                        <span className="text-gray-400">哈希</span>
                        <span className="font-mono text-xs">{formatHash(selectedBlock.hash)}</span>
                      </div>
                      <div className="flex justify-between py-2 border-b border-dark-600">
                        <span className="text-gray-400">父哈希</span>
                        <span className="font-mono text-xs">{formatHash(selectedBlock.previousHash)}</span>
                      </div>
                      <div className="flex justify-between py-2 border-b border-dark-600">
                        <span className="text-gray-400">时间戳</span>
                        <span>{selectedBlock.timestamp}</span>
                      </div>
                      <div className="flex justify-between py-2 border-b border-dark-600">
                        <span className="text-gray-400">矿工</span>
                        <span className="font-mono text-xs">{selectedBlock.miner}</span>
                      </div>
                      <div className="flex justify-between py-2 border-b border-dark-600">
                        <span className="text-gray-400">Nonce</span>
                        <span className="font-mono">{selectedBlock.nonce}</span>
                      </div>
                      <div className="flex justify-between py-2 border-b border-dark-600">
                        <span className="text-gray-400">交易数</span>
                        <span>{selectedBlock.transactions}</span>
                      </div>
                      <div className="flex justify-between py-2 border-b border-dark-600">
                        <span className="text-gray-400">大小</span>
                        <span>{selectedBlock.size} KB</span>
                      </div>
                      <div className="flex justify-between py-2">
                        <span className="text-gray-400">Gas使用率</span>
                        <span>{((selectedBlock.gasUsed / selectedBlock.gasLimit) * 100).toFixed(1)}%</span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-gray-400 py-20">
                    <Blocks className="w-16 h-16 mb-4 opacity-50" />
                    <p>选择一个区块查看详情</p>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="text-left text-sm text-gray-400 border-b border-dark-600">
                    <th className="pb-3 font-medium">交易哈希</th>
                    <th className="pb-3 font-medium">类型</th>
                    <th className="pb-3 font-medium">区块</th>
                    <th className="pb-3 font-medium">发送方</th>
                    <th className="pb-3 font-medium">接收方</th>
                    <th className="pb-3 font-medium text-right">数量</th>
                    <th className="pb-3 font-medium text-right">手续费</th>
                    <th className="pb-3 font-medium">状态</th>
                    <th className="pb-3 font-medium">时间</th>
                  </tr>
                </thead>
                <tbody>
                  {transactions.map((tx) => (
                    <tr key={tx.hash} className="border-b border-dark-700/50 hover:bg-dark-700/30 transition-colors">
                      <td className="py-3 font-mono text-sm text-accent-primary">
                        <div className="flex items-center gap-1">
                          <Link2 className="w-3 h-3" />
                          {formatHash(tx.hash, 12)}
                        </div>
                      </td>
                      <td className="py-3">
                        <span className="p-1 bg-dark-700 rounded">
                          {getTypeIcon(tx.type)}
                        </span>
                      </td>
                      <td className="py-3 font-mono text-sm">#{tx.block}</td>
                      <td className="py-3 font-mono text-sm">{tx.from}</td>
                      <td className="py-3 font-mono text-sm">{tx.to}</td>
                      <td className="py-3 text-right font-mono text-sm">
                        {tx.value.toFixed(4)} ETH
                      </td>
                      <td className="py-3 text-right font-mono text-sm text-gray-400">
                        {tx.fee.toFixed(5)}
                      </td>
                      <td className="py-3">
                        <span className={cn('status-badge', getStatusColor(tx.status))}>
                          {tx.status === 'confirmed' ? '已确认' : 
                           tx.status === 'pending' ? '处理中' : '失败'}
                        </span>
                      </td>
                      <td className="py-3 text-sm text-gray-400">{tx.timestamp}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
