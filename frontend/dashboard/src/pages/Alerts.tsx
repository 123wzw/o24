import { useState } from 'react';
import {
  AlertTriangle,
  Filter,
  Search,
  Eye,
  CheckCircle,
  XCircle,
  Clock,
  User,
  FileText,
  Brain,
  Network,
  Zap,
  TrendingDown
} from 'lucide-react';
import { cn } from '../utils/cn';

interface Alert {
  id: string;
  type: 'money_laundering' | 'market_manipulation' | 'wash_trading' | 'spoofing' | 'insider_trading' | 'flash_crash' | 'layering';
  severity: 'low' | 'medium' | 'high' | 'critical';
  accountId: string;
  description: string;
  evidence: Record<string, unknown>;
  timestamp: string;
  status: 'open' | 'investigating' | 'resolved' | 'dismissed';
  assignee?: string;
}

const alertLabels: Record<Alert['type'], string> = {
  money_laundering: '洗钱风险',
  market_manipulation: '市场操纵',
  wash_trading: '洗售交易',
  spoofing: '欺骗下单',
  insider_trading: '内幕交易',
  flash_crash: '闪电崩盘',
  layering: '层叠操纵'
};

const defaultAlerts: Alert[] = [
  {
    id: 'alert-001',
    type: 'market_manipulation',
    severity: 'critical',
    accountId: '0x7a1f...3e2c',
    description: '检测到BTC/USDT市场存在拉高出货行为，价格在1小时内上涨23%',
    evidence: {
      priceChange: '+23.5%',
      volumeSpike: '8.5x',
      involvedAccounts: 12,
      timeWindow: '1h'
    },
    timestamp: '2024-01-20 14:32:15',
    status: 'investigating',
    assignee: '张警官'
  },
  {
    id: 'alert-002',
    type: 'wash_trading',
    severity: 'high',
    accountId: '0x3b2d...9f1a',
    description: '检测到账户存在洗售交易行为，自成交比例87%',
    evidence: {
      selfTradeRatio: '87%',
      tradeCount: 156,
      totalVolume: '$2.3M',
      timeWindow: '24h'
    },
    timestamp: '2024-01-20 13:15:42',
    status: 'open'
  },
  {
    id: 'alert-003',
    type: 'money_laundering',
    severity: 'high',
    accountId: '0x9c4e...7b5d',
    description: '检测到结构化交易模式，24小时内12笔小额转账',
    evidence: {
      transactionCount: 12,
      totalAmount: '$98,500',
      avgAmount: '$8,208',
      relatedAddresses: 8
    },
    timestamp: '2024-01-20 12:08:33',
    status: 'open'
  },
  {
    id: 'alert-004',
    type: 'spoofing',
    severity: 'medium',
    accountId: '0x5f8a...2c3e',
    description: '检测到欺骗下单模式，订单取消率92%',
    evidence: {
      orderCount: 87,
      cancelRate: '92%',
      avgOrderSize: '0.5 BTC',
      timeWindow: '30min'
    },
    timestamp: '2024-01-20 11:45:21',
    status: 'resolved'
  },
  {
    id: 'alert-005',
    type: 'insider_trading',
    severity: 'critical',
    accountId: '0x2d7b...6f8c',
    description: '重大公告前异常交易，大额买入时间点可疑',
    evidence: {
      purchaseAmount: '$5.2M',
      timeBeforeAnnouncement: '45min',
      priceAfter: '+35%',
      profit: '$1.82M'
    },
    timestamp: '2024-01-20 10:22:08',
    status: 'investigating',
    assignee: '李警官'
  },
  {
    id: 'alert-006',
    type: 'money_laundering',
    severity: 'medium',
    accountId: '0x1e3a...8d4f',
    description: '检测到异常资金流向模式，快速周转特征明显',
    evidence: {
      inflow: '$125,000',
      outflow: '$122,500',
      turnoverRatio: '98%',
      txCount: 18
    },
    timestamp: '2024-01-20 09:30:55',
    status: 'dismissed'
  },
  {
    id: 'alert-007',
    type: 'market_manipulation',
    severity: 'critical',
    accountId: '0x8f2c...4a1b',
    description: 'AI检测到闪电崩盘事件：ETH/USDT在3秒内下跌18.5%，置信度92.3%',
    evidence: {
      priceDrop: '18.5%',
      duration: '3.2s',
      volumeSpike: '12.5x',
      confidence: '92.3%',
      suspiciousAccounts: 5,
      detectionType: 'ai_flash_crash'
    },
    timestamp: '2024-01-20 16:05:12',
    status: 'investigating',
    assignee: '王分析师'
  },
  {
    id: 'alert-008',
    type: 'wash_trading',
    severity: 'high',
    accountId: '0x6d3e...9c2f',
    description: 'AI图分析发现洗售交易网络：8个账户形成环状交易群组，风险评分87.2%',
    evidence: {
      communitySize: 8,
      riskScore: '87.2%',
      internalTradeRatio: '94.5%',
      labels: ['wash_trading_network', 'tightly_connected'],
      detectionType: 'ai_community_detection'
    },
    timestamp: '2024-01-20 15:42:38',
    status: 'open'
  },
  {
    id: 'alert-009',
    type: 'money_laundering',
    severity: 'high',
    accountId: '0x4a7b...2e5c',
    description: 'AI检测到链式层叠转账模式：6个账户形成线性转账链，置信度85.6%',
    evidence: {
      chainLength: 6,
      totalVolume: '$2.8M',
      confidence: '85.6%',
      patternType: 'chain_layering',
      detectionType: 'ai_graph_analysis'
    },
    timestamp: '2024-01-20 14:28:55',
    status: 'open'
  },
  {
    id: 'alert-010',
    type: 'market_manipulation',
    severity: 'high',
    accountId: '0x3c9d...7f1a',
    description: 'AI检测到协同交易模式：4个账户在SOL/USDT上同步买入，置信度78.9%',
    evidence: {
      symbol: 'SOL/USDT',
      accountCount: 4,
      sameDirectionTrades: 12,
      confidence: '78.9%',
      patternType: 'coordinated_trading',
      detectionType: 'ai_graph_analysis'
    },
    timestamp: '2024-01-20 13:55:10',
    status: 'investigating'
  }
];

export default function Alerts() {
  const [alerts, setAlerts] = useState<Alert[]>(defaultAlerts);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterSeverity, setFilterSeverity] = useState<Alert['severity'] | 'all'>('all');
  const [filterStatus, setFilterStatus] = useState<Alert['status'] | 'all'>('all');
  const [selectedAlert, setSelectedAlert] = useState<Alert | null>(null);
  const [showAIPanel, setShowAIPanel] = useState(false);

  const filteredAlerts = alerts.filter(alert => {
    const matchesSearch = alert.accountId.toLowerCase().includes(searchTerm.toLowerCase()) ||
      alert.description.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesSeverity = filterSeverity === 'all' || alert.severity === filterSeverity;
    const matchesStatus = filterStatus === 'all' || alert.status === filterStatus;
    return matchesSearch && matchesSeverity && matchesStatus;
  });

  const getSeverityColor = (severity: Alert['severity']) => {
    switch (severity) {
      case 'critical': return 'bg-red-500 text-white';
      case 'high': return 'bg-orange-500 text-white';
      case 'medium': return 'bg-yellow-500 text-white';
      case 'low': return 'bg-blue-500 text-white';
    }
  };

  const getSeverityBorder = (severity: Alert['severity']) => {
    switch (severity) {
      case 'critical': return 'border-red-500';
      case 'high': return 'border-orange-500';
      case 'medium': return 'border-yellow-500';
      case 'low': return 'border-blue-500';
    }
  };

  const getStatusBadge = (status: Alert['status']) => {
    switch (status) {
      case 'open': return 'bg-red-500/20 text-red-400';
      case 'investigating': return 'bg-yellow-500/20 text-yellow-400';
      case 'resolved': return 'bg-green-500/20 text-green-400';
      case 'dismissed': return 'bg-gray-500/20 text-gray-400';
    }
  };

  const getStatusText = (status: Alert['status']) => {
    switch (status) {
      case 'open': return '待处理';
      case 'investigating': return '调查中';
      case 'resolved': return '已解决';
      case 'dismissed': return '已驳回';
    }
  };

  const updateAlertStatus = (alertId: string, status: Alert['status']) => {
    setAlerts(prev => prev.map(a => 
      a.id === alertId ? { ...a, status } : a
    ));
    if (selectedAlert?.id === alertId) {
      setSelectedAlert({ ...selectedAlert, status });
    }
  };

  const stats = {
    total: alerts.length,
    open: alerts.filter(a => a.status === 'open').length,
    investigating: alerts.filter(a => a.status === 'investigating').length,
    critical: alerts.filter(a => a.severity === 'critical' && a.status !== 'resolved' && a.status !== 'dismissed').length,
    aiDetected: alerts.filter(a => a.evidence?.detectionType && String(a.evidence.detectionType).startsWith('ai_')).length
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
        <div className="glass-panel p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-400">告警总数</p>
              <p className="text-2xl font-bold">{stats.total}</p>
            </div>
            <div className="p-3 bg-dark-700 rounded-lg">
              <AlertTriangle className="w-6 h-6 text-accent-primary" />
            </div>
          </div>
        </div>
        <div className="glass-panel p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-400">待处理</p>
              <p className="text-2xl font-bold text-accent-danger">{stats.open}</p>
            </div>
            <div className="p-3 bg-red-500/20 rounded-lg">
              <Clock className="w-6 h-6 text-accent-danger" />
            </div>
          </div>
        </div>
        <div className="glass-panel p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-400">调查中</p>
              <p className="text-2xl font-bold text-accent-warning">{stats.investigating}</p>
            </div>
            <div className="p-3 bg-yellow-500/20 rounded-lg">
              <Search className="w-6 h-6 text-accent-warning" />
            </div>
          </div>
        </div>
        <div className="glass-panel p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-400">严重告警</p>
              <p className="text-2xl font-bold text-red-500">{stats.critical}</p>
            </div>
            <div className="p-3 bg-red-500/20 rounded-lg">
              <XCircle className="w-6 h-6 text-red-500" />
            </div>
          </div>
        </div>
        <div className="glass-panel p-4 border border-purple-500/30">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-400 flex items-center gap-1">
                <Brain className="w-3 h-3" />
                AI检测
              </p>
              <p className="text-2xl font-bold text-purple-400">{stats.aiDetected}</p>
            </div>
            <div className="p-3 bg-purple-500/20 rounded-lg">
              <Network className="w-6 h-6 text-purple-400" />
            </div>
          </div>
        </div>
      </div>

      <div className="glass-panel p-4">
        <div className="flex flex-col md:flex-row gap-4 items-center justify-between mb-6">
          <div className="relative flex-1 w-full md:max-w-md">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="text"
              placeholder="搜索告警..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="input-field w-full pl-10"
            />
          </div>
          <div className="flex items-center gap-3">
            <select
              value={filterSeverity}
              onChange={(e) => setFilterSeverity(e.target.value as Alert['severity'] | 'all')}
              className="input-field"
            >
              <option value="all">所有级别</option>
              <option value="critical">严重</option>
              <option value="high">高</option>
              <option value="medium">中</option>
              <option value="low">低</option>
            </select>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as Alert['status'] | 'all')}
              className="input-field"
            >
              <option value="all">所有状态</option>
              <option value="open">待处理</option>
              <option value="investigating">调查中</option>
              <option value="resolved">已解决</option>
              <option value="dismissed">已驳回</option>
            </select>
            <button className="btn-secondary flex items-center gap-2">
              <Filter className="w-4 h-4" />
              更多筛选
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-3 max-h-[600px] overflow-auto pr-2">
            {filteredAlerts.map((alert) => (
              <div
                key={alert.id}
                onClick={() => setSelectedAlert(alert)}
                className={cn(
                  'p-4 rounded-lg border-l-4 cursor-pointer transition-all',
                  getSeverityBorder(alert.severity),
                  selectedAlert?.id === alert.id
                    ? 'bg-dark-600'
                    : 'bg-dark-700/50 hover:bg-dark-700'
                )}
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-start gap-3">
                    <span className={cn('px-2 py-1 rounded text-xs font-medium', getSeverityColor(alert.severity))}>
                      {alert.severity === 'critical' ? '严重' : 
                       alert.severity === 'high' ? '高' :
                       alert.severity === 'medium' ? '中' : '低'}
                    </span>
                    <div>
                      <p className="font-medium flex items-center gap-2">
                        {alertLabels[alert.type]}
                        {(() => {
                          const dt = alert.evidence?.detectionType as string | undefined;
                          return dt && dt.startsWith('ai_') ? (
                            <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-400 text-xs font-medium">
                              <Brain className="w-3 h-3" />
                              AI
                            </span>
                          ) : null;
                        })()}
                      </p>
                      <p className="text-sm text-gray-400 mt-1 line-clamp-2">{alert.description}</p>
                    </div>
                  </div>
                  <span className={cn('status-badge', getStatusBadge(alert.status))}>
                    {getStatusText(alert.status)}
                  </span>
                </div>
                <div className="flex items-center gap-4 mt-3 text-xs text-gray-500">
                  <span className="flex items-center gap-1">
                    <User className="w-3 h-3" />
                    {alert.accountId}
                  </span>
                  <span className="flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {alert.timestamp}
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div className="glass-panel p-6">
            {selectedAlert ? (
              <div className="space-y-6">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-3 mb-2">
                      <span className={cn('px-3 py-1 rounded text-sm font-medium', getSeverityColor(selectedAlert.severity))}>
                        {selectedAlert.severity === 'critical' ? '严重' : 
                         selectedAlert.severity === 'high' ? '高' :
                         selectedAlert.severity === 'medium' ? '中' : '低'}
                      </span>
                      <h3 className="text-xl font-bold">{alertLabels[selectedAlert.type]}</h3>
                    </div>
                    <p className="text-gray-400">告警 ID: {selectedAlert.id}</p>
                  </div>
                  <span className={cn('status-badge', getStatusBadge(selectedAlert.status))}>
                    {getStatusText(selectedAlert.status)}
                  </span>
                </div>

                <div className="p-4 bg-dark-700/50 rounded-lg">
                  <h4 className="font-medium mb-2">告警描述</h4>
                  <p className="text-gray-300">{selectedAlert.description}</p>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="p-4 bg-dark-700/50 rounded-lg">
                    <h4 className="text-sm text-gray-400 mb-1">关联账户</h4>
                    <p className="font-mono">{selectedAlert.accountId}</p>
                  </div>
                  <div className="p-4 bg-dark-700/50 rounded-lg">
                    <h4 className="text-sm text-gray-400 mb-1">检测时间</h4>
                    <p>{selectedAlert.timestamp}</p>
                  </div>
                </div>

                <div className="p-4 bg-dark-700/50 rounded-lg">
                  <h4 className="font-medium mb-4 flex items-center gap-2">
                    <FileText className="w-4 h-4" />
                    证据详情
                    {(() => {
                      const dt = selectedAlert.evidence?.detectionType as string | undefined;
                      return dt && dt.startsWith('ai_') ? (
                        <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-400 text-xs font-medium ml-auto">
                          <Brain className="w-3 h-3" />
                          {dt === 'ai_flash_crash' && '闪电崩盘检测'}
                          {dt === 'ai_community_detection' && '社区发现算法'}
                          {dt === 'ai_graph_analysis' && '图分析引擎'}
                          {dt === 'ai_statistical_anomaly' && '统计异常检测'}
                        </span>
                      ) : null;
                    })()}
                  </h4>
                  <div className="grid grid-cols-2 gap-3">
                    {Object.entries(selectedAlert.evidence).map(([key, value]) => (
                      <div key={key} className="flex justify-between items-center p-2 bg-dark-800 rounded">
                        <span className="text-sm text-gray-400 capitalize">
                          {key.replace(/([A-Z])/g, ' $1').trim()}
                        </span>
                        <span className="font-mono text-sm">{String(value)}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {selectedAlert.assignee && (
                  <div className="p-4 bg-dark-700/50 rounded-lg">
                    <h4 className="text-sm text-gray-400 mb-1">处理人员</h4>
                    <p className="font-medium">{selectedAlert.assignee}</p>
                  </div>
                )}

                <div className="flex items-center gap-3">
                  {selectedAlert.status === 'open' && (
                    <button 
                      onClick={() => updateAlertStatus(selectedAlert.id, 'investigating')}
                      className="btn-primary flex items-center gap-2"
                    >
                      <Eye className="w-4 h-4" />
                      开始调查
                    </button>
                  )}
                  {selectedAlert.status === 'investigating' && (
                    <>
                      <button 
                        onClick={() => updateAlertStatus(selectedAlert.id, 'resolved')}
                        className="btn-secondary bg-green-500/20 text-green-400 border-green-500/50 hover:bg-green-500/30 flex items-center gap-2"
                      >
                        <CheckCircle className="w-4 h-4" />
                        标记已解决
                      </button>
                      <button 
                        onClick={() => updateAlertStatus(selectedAlert.id, 'dismissed')}
                        className="btn-secondary bg-gray-500/20 text-gray-400 border-gray-500/50 hover:bg-gray-500/30 flex items-center gap-2"
                      >
                        <XCircle className="w-4 h-4" />
                        驳回告警
                      </button>
                    </>
                  )}
                </div>
              </div>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-gray-400 py-20">
                <AlertTriangle className="w-16 h-16 mb-4 opacity-50" />
                <p>选择一个告警查看详情</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
