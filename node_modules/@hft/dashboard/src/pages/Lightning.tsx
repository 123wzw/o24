import { useState } from 'react';
import {
  Zap,
  Send,
  Plus,
  ArrowRightLeft,
  Clock,
  Shield,
  TrendingUp,
  Globe,
  Users,
  Lock,
  Unlock,
  RefreshCw,
  DollarSign,
  Activity
} from 'lucide-react';
import { cn } from '../utils/cn';

interface Channel {
  id: string;
  peerNode: string;
  peerAlias: string;
  capacity: number;
  localBalance: number;
  remoteBalance: number;
  status: 'active' | 'inactive' | 'pending' | 'closing';
  channelPoint: string;
  fundingTx: string;
  totalSent: number;
  totalReceived: number;
  lastUpdate: string;
}

interface Payment {
  id: string;
  type: 'sent' | 'received';
  amount: number;
  fee: number;
  status: 'pending' | 'success' | 'failed';
  hash: string;
  preimage?: string;
  timestamp: string;
  peer: string;
}

interface NodeInfo {
  publicKey: string;
  alias: string;
  channels: number;
  capacity: number;
  peers: number;
  version: string;
  synced: boolean;
  blockHeight: number;
}

const mockChannels: Channel[] = [
  {
    id: 'chan-001',
    peerNode: '02...abcd',
    peerAlias: 'Binance Lightning',
    capacity: 50000000,
    localBalance: 28500000,
    remoteBalance: 21500000,
    status: 'active',
    channelPoint: 'abc123...def',
    fundingTx: '0x1234...5678',
    totalSent: 12500000,
    totalReceived: 8700000,
    lastUpdate: '2024-01-20 14:30:00'
  },
  {
    id: 'chan-002',
    peerNode: '03...efgh',
    peerAlias: 'Coinbase Hub',
    capacity: 25000000,
    localBalance: 12000000,
    remoteBalance: 13000000,
    status: 'active',
    channelPoint: 'def456...ghi',
    fundingTx: '0x9abc...def0',
    totalSent: 6200000,
    totalReceived: 4800000,
    lastUpdate: '2024-01-20 13:15:00'
  },
  {
    id: 'chan-003',
    peerNode: '02...ijkl',
    peerAlias: 'Kraken LN',
    capacity: 10000000,
    localBalance: 3500000,
    remoteBalance: 6500000,
    status: 'inactive',
    channelPoint: 'ghi789...jkl',
    fundingTx: '0x1122...3344',
    totalSent: 2100000,
    totalReceived: 3800000,
    lastUpdate: '2024-01-19 08:45:00'
  },
  {
    id: 'chan-004',
    peerNode: '03...mnop',
    peerAlias: 'Bitfinex Node',
    capacity: 30000000,
    localBalance: 0,
    remoteBalance: 0,
    status: 'pending',
    channelPoint: 'jkl012...mno',
    fundingTx: '0x5566...7788',
    totalSent: 0,
    totalReceived: 0,
    lastUpdate: '2024-01-20 15:00:00'
  }
];

const mockPayments: Payment[] = [
  {
    id: 'pay-001',
    type: 'sent',
    amount: 150000,
    fee: 150,
    status: 'success',
    hash: 'a1b2c3d4...',
    preimage: '1234abcd...',
    timestamp: '2024-01-20 14:45:00',
    peer: '02...abcd'
  },
  {
    id: 'pay-002',
    type: 'received',
    amount: 280000,
    fee: 0,
    status: 'success',
    hash: 'e5f6g7h8...',
    preimage: '5678efgh...',
    timestamp: '2024-01-20 13:20:00',
    peer: '03...efgh'
  },
  {
    id: 'pay-003',
    type: 'sent',
    amount: 75000,
    fee: 75,
    status: 'pending',
    hash: 'i9j0k1l2...',
    timestamp: '2024-01-20 15:10:00',
    peer: '02...ijkl'
  },
  {
    id: 'pay-004',
    type: 'sent',
    amount: 450000,
    fee: 450,
    status: 'success',
    hash: 'm3n4o5p6...',
    preimage: '9012mnop...',
    timestamp: '2024-01-20 11:30:00',
    peer: '02...abcd'
  }
];

const nodeInfo: NodeInfo = {
  publicKey: '03abc123def456...',
  alias: 'HFT Lightning Node',
  channels: 4,
  capacity: 115000000,
  peers: 12,
  version: '0.17.4-beta',
  synced: true,
  blockHeight: 18456789
};

export default function Lightning() {
  const [channels] = useState<Channel[]>(mockChannels);
  const [payments] = useState<Payment[]>(mockPayments);
  const [selectedChannel, setSelectedChannel] = useState<Channel | null>(null);
  const [showOpenModal, setShowOpenModal] = useState(false);
  const [sendAmount, setSendAmount] = useState('');
  const [invoice, setInvoice] = useState('');
  const [activeTab, setActiveTab] = useState<'channels' | 'payments'>('channels');

  const formatSats = (sats: number) => {
    if (sats >= 100000000) return (sats / 100000000).toFixed(2) + ' BTC';
    if (sats >= 1000) return (sats / 1000).toFixed(2) + 'k sats';
    return sats + ' sats';
  };

  const getStatusColor = (status: Channel['status']) => {
    switch (status) {
      case 'active': return 'bg-green-500';
      case 'inactive': return 'bg-gray-500';
      case 'pending': return 'bg-yellow-500';
      case 'closing': return 'bg-red-500';
    }
  };

  const getStatusText = (status: Channel['status']) => {
    switch (status) {
      case 'active': return '活跃';
      case 'inactive': return '不活跃';
      case 'pending': return '待确认';
      case 'closing': return '关闭中';
    }
  };

  const totalBalance = channels.reduce((sum, c) => sum + c.localBalance, 0);
  const totalCapacity = channels.reduce((sum, c) => sum + c.capacity, 0);
  const totalSent24h = channels.reduce((sum, c) => sum + c.totalSent, 0);
  const totalReceived24h = channels.reduce((sum, c) => sum + c.totalReceived, 0);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-3">
            <Zap className="w-8 h-8 text-accent-warning" />
            闪电网络通道
          </h1>
          <p className="text-gray-400 mt-1">管理链下支付通道，提升交易吞吐量</p>
        </div>
        <div className="flex items-center gap-3">
          <button 
            onClick={() => setShowOpenModal(true)}
            className="btn-primary flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            打开通道
          </button>
          <button className="btn-secondary flex items-center gap-2">
            <RefreshCw className="w-4 h-4" />
            刷新
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-panel p-4">
          <div className="flex items-center gap-2 text-gray-400 text-sm mb-2">
            <Lock className="w-4 h-4" />
            本地余额
          </div>
          <p className="text-2xl font-bold">{formatSats(totalBalance)}</p>
          <p className="text-sm text-gray-400 mt-1">
            {((totalBalance / totalCapacity) * 100).toFixed(1)}% 容量使用率
          </p>
        </div>
        <div className="glass-panel p-4">
          <div className="flex items-center gap-2 text-gray-400 text-sm mb-2">
            <Globe className="w-4 h-4" />
            通道总数
          </div>
          <p className="text-2xl font-bold">{nodeInfo.channels}</p>
          <p className="text-sm text-accent-success mt-1">
            {channels.filter(c => c.status === 'active').length} 活跃
          </p>
        </div>
        <div className="glass-panel p-4">
          <div className="flex items-center gap-2 text-gray-400 text-sm mb-2">
            <Users className="w-4 h-4" />
            对等节点
          </div>
          <p className="text-2xl font-bold">{nodeInfo.peers}</p>
          <p className="text-sm text-gray-400 mt-1">
            总容量 {formatSats(totalCapacity)}
          </p>
        </div>
        <div className="glass-panel p-4">
          <div className="flex items-center gap-2 text-gray-400 text-sm mb-2">
            <TrendingUp className="w-4 h-4" />
            24h 交易量
          </div>
          <p className="text-2xl font-bold text-accent-success">
            {formatSats(totalSent24h + totalReceived24h)}
          </p>
          <p className="text-sm text-gray-400 mt-1">
            发送 {formatSats(totalSent24h)} · 接收 {formatSats(totalReceived24h)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 glass-panel">
          <div className="flex items-center gap-4 p-4 border-b border-dark-600">
            <button
              onClick={() => setActiveTab('channels')}
              className={cn(
                'px-4 py-2 rounded-lg font-medium transition-all',
                activeTab === 'channels'
                  ? 'bg-accent-primary text-white'
                  : 'text-gray-400 hover:text-white'
              )}
            >
              <ArrowRightLeft className="w-4 h-4 inline mr-2" />
              通道列表
            </button>
            <button
              onClick={() => setActiveTab('payments')}
              className={cn(
                'px-4 py-2 rounded-lg font-medium transition-all',
                activeTab === 'payments'
                  ? 'bg-accent-primary text-white'
                  : 'text-gray-400 hover:text-white'
              )}
            >
              <DollarSign className="w-4 h-4 inline mr-2" />
              支付历史
            </button>
          </div>

          <div className="p-4">
            {activeTab === 'channels' ? (
              <div className="space-y-3">
                {channels.map((channel) => (
                  <div
                    key={channel.id}
                    onClick={() => setSelectedChannel(channel)}
                    className={cn(
                      'p-4 rounded-lg cursor-pointer transition-all border',
                      selectedChannel?.id === channel.id
                        ? 'bg-accent-warning/10 border-accent-warning'
                        : 'bg-dark-700/50 border-transparent hover:bg-dark-700'
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className={cn(
                          'w-3 h-3 rounded-full',
                          getStatusColor(channel.status)
                        )} />
                        <div>
                          <p className="font-medium">{channel.peerAlias}</p>
                          <p className="text-xs text-gray-400 font-mono">{channel.peerNode}</p>
                        </div>
                      </div>
                      <span className="text-sm text-gray-400">
                        {formatSats(channel.capacity)}
                      </span>
                    </div>

                    <div className="mt-4">
                      <div className="flex justify-between text-xs text-gray-400 mb-1">
                        <span>本地 {formatSats(channel.localBalance)}</span>
                        <span>远程 {formatSats(channel.remoteBalance)}</span>
                      </div>
                      <div className="h-2 bg-dark-600 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-accent-success to-accent-warning"
                          style={{ width: `${(channel.localBalance / channel.capacity) * 100}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between mt-3 text-xs text-gray-400">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {channel.lastUpdate}
                      </span>
                      <span className={cn(
                        'px-2 py-1 rounded-full text-xs',
                        channel.status === 'active' ? 'bg-green-500/20 text-green-400' :
                        channel.status === 'inactive' ? 'bg-gray-500/20 text-gray-400' :
                        channel.status === 'pending' ? 'bg-yellow-500/20 text-yellow-400' :
                        'bg-red-500/20 text-red-400'
                      )}>
                        {getStatusText(channel.status)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-2">
                {payments.map((payment) => (
                  <div
                    key={payment.id}
                    className="p-4 rounded-lg bg-dark-700/50 hover:bg-dark-700 transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className={cn(
                          'p-2 rounded-lg',
                          payment.type === 'sent' ? 'bg-accent-danger/20' : 'bg-accent-success/20'
                        )}>
                          {payment.type === 'sent' ? (
                            <Send className="w-4 h-4 text-accent-danger" />
                          ) : (
                            <ArrowRightLeft className="w-4 h-4 text-accent-success" />
                          )}
                        </div>
                        <div>
                          <p className="font-medium">
                            {payment.type === 'sent' ? '发送' : '接收'} 支付
                          </p>
                          <p className="text-xs text-gray-400 font-mono">
                            Hash: {payment.hash}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className={cn(
                          'font-mono font-medium',
                          payment.type === 'sent' ? 'text-accent-danger' : 'text-accent-success'
                        )}>
                          {payment.type === 'sent' ? '-' : '+'}{formatSats(payment.amount)}
                        </p>
                        <p className="text-xs text-gray-400">{payment.timestamp}</p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between mt-2 text-xs">
                      <span className="text-gray-400">
                        手续费: {payment.fee > 0 ? formatSats(payment.fee) : '-'}
                      </span>
                      <span className={cn(
                        'px-2 py-1 rounded-full',
                        payment.status === 'success' ? 'bg-green-500/20 text-green-400' :
                        payment.status === 'pending' ? 'bg-yellow-500/20 text-yellow-400' :
                        'bg-red-500/20 text-red-400'
                      )}>
                        {payment.status === 'success' ? '成功' : 
                         payment.status === 'pending' ? '处理中' : '失败'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-6">
          <div className="glass-panel p-4">
            <h3 className="font-semibold mb-4 flex items-center gap-2">
              <Activity className="w-4 h-4 text-accent-warning" />
              节点信息
            </h3>
            <div className="space-y-3">
              <div className="flex justify-between py-2 border-b border-dark-600">
                <span className="text-gray-400 text-sm">节点别名</span>
                <span className="font-mono text-sm">{nodeInfo.alias}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-dark-600">
                <span className="text-gray-400 text-sm">公钥</span>
                <span className="font-mono text-xs">{nodeInfo.publicKey.slice(0, 12)}...</span>
              </div>
              <div className="flex justify-between py-2 border-b border-dark-600">
                <span className="text-gray-400 text-sm">版本</span>
                <span className="text-sm">{nodeInfo.version}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-dark-600">
                <span className="text-gray-400 text-sm">区块高度</span>
                <span className="font-mono text-sm">{nodeInfo.blockHeight.toLocaleString()}</span>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-gray-400 text-sm">同步状态</span>
                <span className="flex items-center gap-2">
                  <span className={cn(
                    'w-2 h-2 rounded-full',
                    nodeInfo.synced ? 'bg-green-500' : 'bg-yellow-500'
                  )} />
                  <span className="text-sm">{nodeInfo.synced ? '已同步' : '同步中'}</span>
                </span>
              </div>
            </div>
          </div>

          <div className="glass-panel p-4">
            <h3 className="font-semibold mb-4 flex items-center gap-2">
              <Send className="w-4 h-4 text-accent-primary" />
              快捷操作
            </h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm text-gray-400 mb-2">支付发票</label>
                <textarea
                  placeholder="粘贴闪电网络发票..."
                  value={invoice}
                  onChange={(e) => setInvoice(e.target.value)}
                  className="input-field w-full h-24 resize-none"
                />
                <button className="btn-primary w-full mt-3">
                  支付
                </button>
              </div>
              <div className="border-t border-dark-600 pt-4">
                <label className="block text-sm text-gray-400 mb-2">创建发票</label>
                <div className="flex gap-2">
                  <input
                    type="number"
                    placeholder="金额 (sats)"
                    value={sendAmount}
                    onChange={(e) => setSendAmount(e.target.value)}
                    className="input-field flex-1"
                  />
                  <button className="btn-secondary">
                    <Unlock className="w-4 h-4" />
                  </button>
                </div>
                <button className="btn-secondary w-full mt-3">
                  生成发票
                </button>
              </div>
            </div>
          </div>

          {selectedChannel && (
            <div className="glass-panel p-4">
              <h3 className="font-semibold mb-4">通道详情</h3>
              <div className="space-y-3">
                <div className="flex justify-between py-2 border-b border-dark-600">
                  <span className="text-gray-400 text-sm">通道 ID</span>
                  <span className="font-mono text-xs">{selectedChannel.id}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-dark-600">
                  <span className="text-gray-400 text-sm">通道点</span>
                  <span className="font-mono text-xs">{selectedChannel.channelPoint}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-dark-600">
                  <span className="text-gray-400 text-sm">总发送</span>
                  <span className="font-mono text-sm">{formatSats(selectedChannel.totalSent)}</span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-gray-400 text-sm">总接收</span>
                  <span className="font-mono text-sm">{formatSats(selectedChannel.totalReceived)}</span>
                </div>
              </div>
              <div className="flex gap-2 mt-4">
                <button className="btn-secondary flex-1">
                  <Send className="w-4 h-4 mr-1" />
                  支付
                </button>
                <button className="btn-secondary flex-1 bg-red-500/20 text-red-400 border-red-500/50">
                  关闭通道
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {showOpenModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="glass-panel p-6 w-full max-w-md">
            <h3 className="text-xl font-bold mb-4">打开新通道</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm text-gray-400 mb-1">对等节点公钥</label>
                <input
                  type="text"
                  placeholder="02..."
                  className="input-field w-full"
                />
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-1">容量 (sats)</label>
                <input
                  type="number"
                  placeholder="1000000"
                  className="input-field w-full"
                />
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-1">Push sats</label>
                <input
                  type="number"
                  placeholder="0"
                  className="input-field w-full"
                />
              </div>
              <div className="flex gap-3 pt-4">
                <button
                  onClick={() => setShowOpenModal(false)}
                  className="btn-secondary flex-1"
                >
                  取消
                </button>
                <button className="btn-primary flex-1">
                  打开通道
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
