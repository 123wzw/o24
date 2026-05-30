import { useState } from 'react';
import {
  Shield,
  Globe,
  FileText,
  Play,
  CheckCircle,
  AlertTriangle,
  XCircle,
  ArrowRight,
  Clock,
  DollarSign,
  TrendingUp,
  Layers,
  Fingerprint,
  Building2,
  ChevronRight,
  Download
} from 'lucide-react';
import { cn } from '../utils/cn';

interface SWIFTPayment {
  id: string;
  sender: string;
  receiver: string;
  amount: number;
  currency: string;
  status: 'accepted' | 'in_transit' | 'completed' | 'rejected';
  hops: { bic: string; name: string; action: string; time: string }[];
  uetr: string;
  fees: number;
}

interface Jurisdiction {
  code: string;
  name: string;
  rules: number;
  complianceScore: number;
  active: boolean;
}

interface SandboxRun {
  id: string;
  name: string;
  jurisdiction: string;
  status: 'draft' | 'running' | 'completed';
  complianceScore: number;
  violations: number;
  impact: string;
  createdAt: string;
}

interface ComplianceReportItem {
  id: string;
  title: string;
  jurisdiction: string;
  score: number;
  generatedAt: string;
  sections: { title: string; status: string }[];
}

const mockPayments: SWIFTPayment[] = [
  {
    id: 'pay-001',
    sender: 'BOFAUS3N',
    receiver: 'BARCGB22',
    amount: 5000000,
    currency: 'USD',
    status: 'completed',
    hops: [
      { bic: 'BOFAUS3N', name: 'Bank of America', action: '已发起', time: '14:30:00' },
      { bic: 'SWIFTHQ', name: 'SWIFT Network', action: '已验证', time: '14:30:05' },
      { bic: 'BARCGB22', name: 'Barclays', action: '已接收', time: '14:35:12' },
      { bic: 'BARCGB22', name: 'Barclays', action: '已结算', time: '14:40:00' }
    ],
    uetr: 'a1b2c3d4-e5f6-7890',
    fees: 5500
  },
  {
    id: 'pay-002',
    sender: 'ICBKCNBJ',
    receiver: 'DEUTDEFF',
    amount: 2000000,
    currency: 'EUR',
    status: 'in_transit',
    hops: [
      { bic: 'ICBKCNBJ', name: 'ICBC China', action: '已发起', time: '15:10:00' },
      { bic: 'SWIFTHQ', name: 'SWIFT Network', action: '验证中', time: '15:10:30' }
    ],
    uetr: 'f6e5d4c3-b2a1-0987',
    fees: 2800
  },
  {
    id: 'pay-003',
    sender: 'CHASUS33',
    receiver: 'SMBCJPJT',
    amount: 8000000,
    currency: 'JPY',
    status: 'completed',
    hops: [
      { bic: 'CHASUS33', name: 'JPMorgan Chase', action: '已发起', time: '12:00:00' },
      { bic: 'SWIFTHQ', name: 'SWIFT Network', action: '已验证', time: '12:00:03' },
      { bic: 'SMBCJPJT', name: 'Sumitomo Mitsui', action: '已接收', time: '12:15:00' },
      { bic: 'SMBCJPJT', name: 'Sumitomo Mitsui', action: '已结算', time: '12:30:00' }
    ],
    uetr: '1234abcd-5678-efgh',
    fees: 8800
  }
];

const mockJurisdictions: Jurisdiction[] = [
  { code: 'US', name: '美国', rules: 5, complianceScore: 92, active: true },
  { code: 'EU', name: '欧盟', rules: 4, complianceScore: 88, active: true },
  { code: 'UK', name: '英国', rules: 2, complianceScore: 95, active: true },
  { code: 'SG', name: '新加坡', rules: 2, complianceScore: 90, active: true },
  { code: 'JP', name: '日本', rules: 1, complianceScore: 85, active: true },
  { code: 'CN', name: '中国', rules: 2, complianceScore: 78, active: true }
];

const mockSandboxRuns: SandboxRun[] = [
  {
    id: 'sim-001',
    name: 'EU MiFID II 影响评估',
    jurisdiction: 'EU',
    status: 'completed',
    complianceScore: 85,
    violations: 3,
    impact: 'TPS影响-15%, 合规成本+$45K/月',
    createdAt: '2024-01-20'
  },
  {
    id: 'sim-002',
    name: 'US OFAC 制裁新规模拟',
    jurisdiction: 'US',
    status: 'completed',
    complianceScore: 72,
    violations: 5,
    impact: 'TPS影响-25%, 合规成本+$120K/月',
    createdAt: '2024-01-19'
  },
  {
    id: 'sim-003',
    name: 'CN SAFE 外汇管控测试',
    jurisdiction: 'CN',
    status: 'running',
    complianceScore: 0,
    violations: 0,
    impact: '评估中...',
    createdAt: '2024-01-20'
  }
];

const mockReports: ComplianceReportItem[] = [
  {
    id: 'rpt-001',
    title: '2024 Q1 美国合规报告',
    jurisdiction: 'US',
    score: 92,
    generatedAt: '2024-01-20',
    sections: [
      { title: '合规概览', status: 'pass' },
      { title: '反洗钱合规', status: 'pass' },
      { title: '客户身份验证', status: 'warning' },
      { title: '交易行为合规', status: 'pass' },
      { title: '跨境交易合规', status: 'pass' }
    ]
  },
  {
    id: 'rpt-002',
    title: '2024 Q1 欧盟合规报告',
    jurisdiction: 'EU',
    score: 88,
    generatedAt: '2024-01-20',
    sections: [
      { title: '合规概览', status: 'pass' },
      { title: '反洗钱合规', status: 'warning' },
      { title: '客户身份验证', status: 'pass' },
      { title: '交易行为合规', status: 'warning' },
      { title: '跨境交易合规', status: 'pass' }
    ]
  }
];

export default function Compliance() {
  const [activeTab, setActiveTab] = useState<'overview' | 'swift' | 'sandbox' | 'reports'>('overview');
  const [selectedPayment, setSelectedPayment] = useState<SWIFTPayment | null>(mockPayments[0]);

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'completed': case 'pass': return <CheckCircle className="w-4 h-4 text-accent-success" />;
      case 'in_transit': case 'running': case 'warning': return <AlertTriangle className="w-4 h-4 text-accent-warning" />;
      case 'rejected': case 'fail': return <XCircle className="w-4 h-4 text-accent-danger" />;
      default: return <Clock className="w-4 h-4 text-gray-400" />;
    }
  };

  const getScoreColor = (score: number) => {
    if (score >= 90) return 'text-accent-success';
    if (score >= 70) return 'text-accent-warning';
    return 'text-accent-danger';
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Shield className="w-8 h-8 text-accent-primary" />
            合规中心
          </h1>
          <p className="text-gray-400 mt-1">分层合规架构 · SWIFT gpi · 监管沙盒 · 合规报告</p>
        </div>
      </div>

      <div className="flex items-center gap-2 bg-dark-700 rounded-lg p-1">
        {[
          { key: 'overview', label: '架构概览', icon: Layers },
          { key: 'swift', label: 'SWIFT gpi', icon: Globe },
          { key: 'sandbox', label: '监管沙盒', icon: Play },
          { key: 'reports', label: '合规报告', icon: FileText }
        ].map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => setActiveTab(key as typeof activeTab)}
            className={cn(
              'flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-all flex-1',
              activeTab === key
                ? 'bg-accent-primary text-white'
                : 'text-gray-400 hover:text-white'
            )}
          >
            <Icon className="w-4 h-4" />
            {label}
          </button>
        ))}
      </div>

      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="glass-panel p-4 border-l-4 border-accent-primary">
              <div className="flex items-center gap-2 text-gray-400 text-sm mb-1">
                <Layers className="w-4 h-4" />
                架构模式
              </div>
              <p className="text-lg font-bold">分层合规</p>
              <p className="text-xs text-gray-400 mt-1">链下存储 + 链上指纹</p>
            </div>
            <div className="glass-panel p-4 border-l-4 border-accent-success">
              <div className="flex items-center gap-2 text-gray-400 text-sm mb-1">
                <TrendingUp className="w-4 h-4" />
                TPS恢复率
              </div>
              <p className="text-2xl font-bold text-accent-success">10x</p>
              <p className="text-xs text-gray-400 mt-1">1万→10万笔/秒</p>
            </div>
            <div className="glass-panel p-4 border-l-4 border-accent-warning">
              <div className="flex items-center gap-2 text-gray-400 text-sm mb-1">
                <Fingerprint className="w-4 h-4" />
                数据压缩比
              </div>
              <p className="text-2xl font-bold text-accent-warning">0.3%</p>
              <p className="text-xs text-gray-400 mt-1">仅指纹上链</p>
            </div>
            <div className="glass-panel p-4 border-l-4 border-purple-400">
              <div className="flex items-center gap-2 text-gray-400 text-sm mb-1">
                <Globe className="w-4 h-4" />
                覆盖司法管辖区
              </div>
              <p className="text-2xl font-bold text-purple-400">{mockJurisdictions.length}</p>
              <p className="text-xs text-gray-400 mt-1">自动规则适配</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="glass-panel p-6">
              <h3 className="font-semibold mb-4">分层合规架构</h3>
              <div className="space-y-4">
                <div className="p-4 bg-accent-primary/10 border border-accent-primary/30 rounded-lg">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="px-2 py-0.5 bg-accent-primary/20 text-accent-primary text-xs rounded">Layer 1</span>
                    <span className="font-medium">链上层 - 不可逆指纹</span>
                  </div>
                  <p className="text-sm text-gray-400">仅记录Merkle根哈希和数据指纹，确保数据完整性与不可篡改性</p>
                  <div className="mt-2 flex items-center gap-4 text-xs text-gray-500">
                    <span>数据量: ~0.3%</span>
                    <span>确认时间: ~1s</span>
                    <span>不可逆: ✓</span>
                  </div>
                </div>
                <div className="flex items-center justify-center">
                  <ArrowRight className="w-6 h-6 text-gray-500 rotate-90" />
                </div>
                <div className="p-4 bg-accent-warning/10 border border-accent-warning/30 rounded-lg">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="px-2 py-0.5 bg-accent-warning/20 text-accent-warning text-xs rounded">Layer 2</span>
                    <span className="font-medium">链下层 - 批量存储</span>
                  </div>
                  <p className="text-sm text-gray-400">原始交易数据按批次存储，Merkle树验证完整性，支持按需检索</p>
                  <div className="mt-2 flex items-center gap-4 text-xs text-gray-500">
                    <span>批量大小: 1000笔</span>
                    <span>刷新间隔: 5s</span>
                    <span>可验证: ✓</span>
                  </div>
                </div>
                <div className="flex items-center justify-center">
                  <ArrowRight className="w-6 h-6 text-gray-500 rotate-90" />
                </div>
                <div className="p-4 bg-accent-success/10 border border-accent-success/30 rounded-lg">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="px-2 py-0.5 bg-accent-success/20 text-accent-success text-xs rounded">Layer 3</span>
                    <span className="font-medium">实时合规 - 内存处理</span>
                  </div>
                  <p className="text-sm text-gray-400">实时交易合规检查、制裁筛查、AML监控，全部在内存中完成</p>
                  <div className="mt-2 flex items-center gap-4 text-xs text-gray-500">
                    <span>延迟: <50μs</span>
                    <span>吞吐: 10万+/秒</span>
                    <span>实时: ✓</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="glass-panel p-6">
              <h3 className="font-semibold mb-4">多司法管辖区合规评分</h3>
              <div className="space-y-3">
                {mockJurisdictions.map((j) => (
                  <div key={j.code} className="p-3 bg-dark-700/50 rounded-lg">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs px-2 py-0.5 bg-dark-600 rounded font-mono">{j.code}</span>
                        <span className="font-medium">{j.name}</span>
                      </div>
                      <span className={cn('text-lg font-bold', getScoreColor(j.complianceScore))}>
                        {j.complianceScore}
                      </span>
                    </div>
                    <div className="h-2 bg-dark-600 rounded-full overflow-hidden">
                      <div
                        className={cn(
                          'h-full rounded-full transition-all',
                          j.complianceScore >= 90 ? 'bg-accent-success' :
                          j.complianceScore >= 70 ? 'bg-accent-warning' : 'bg-accent-danger'
                        )}
                        style={{ width: `${j.complianceScore}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between mt-1 text-xs text-gray-500">
                      <span>{j.rules} 条规则</span>
                      <span>{j.active ? '活跃' : '未激活'}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'swift' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="glass-panel p-4">
              <p className="text-sm text-gray-400">活跃支付</p>
              <p className="text-2xl font-bold">{mockPayments.length}</p>
            </div>
            <div className="glass-panel p-4">
              <p className="text-sm text-gray-400">今日跨境流量</p>
              <p className="text-2xl font-bold">$15.0M</p>
            </div>
            <div className="glass-panel p-4">
              <p className="text-sm text-gray-400">gpi追踪覆盖</p>
              <p className="text-2xl font-bold text-accent-success">95%</p>
            </div>
            <div className="glass-panel p-4">
              <p className="text-sm text-gray-400">平均结算时间</p>
              <p className="text-2xl font-bold">25min</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            <div className="lg:col-span-2 glass-panel p-4">
              <h3 className="font-semibold mb-4 flex items-center gap-2">
                <Globe className="w-4 h-4 text-accent-primary" />
                SWIFT gpi 支付追踪
              </h3>
              <div className="space-y-3">
                {mockPayments.map((payment) => (
                  <div
                    key={payment.id}
                    onClick={() => setSelectedPayment(payment)}
                    className={cn(
                      'p-3 rounded-lg cursor-pointer transition-all border',
                      selectedPayment?.id === payment.id
                        ? 'bg-accent-primary/10 border-accent-primary'
                        : 'bg-dark-700/50 border-transparent hover:bg-dark-700'
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        {getStatusIcon(payment.status)}
                        <span className="font-medium text-sm">
                          {payment.currency} {(payment.amount / 1000000).toFixed(1)}M
                        </span>
                      </div>
                      <span className="text-xs text-gray-400">{payment.id}</span>
                    </div>
                    <div className="flex items-center gap-2 mt-2 text-xs text-gray-400">
                      <span>{payment.sender}</span>
                      <ArrowRight className="w-3 h-3" />
                      <span>{payment.receiver}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-3 glass-panel p-6">
              {selectedPayment ? (
                <div className="space-y-6">
                  <div className="flex items-center justify-between">
                    <h3 className="font-semibold text-lg">支付详情</h3>
                    {getStatusIcon(selectedPayment.status)}
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="p-3 bg-dark-700/50 rounded-lg">
                      <p className="text-xs text-gray-400">金额</p>
                      <p className="font-mono text-lg font-bold">
                        {selectedPayment.currency} {selectedPayment.amount.toLocaleString()}
                      </p>
                    </div>
                    <div className="p-3 bg-dark-700/50 rounded-lg">
                      <p className="text-xs text-gray-400">手续费</p>
                      <p className="font-mono text-lg">${selectedPayment.fees.toLocaleString()}</p>
                    </div>
                  </div>

                  <div className="p-3 bg-dark-700/50 rounded-lg">
                    <p className="text-xs text-gray-400 mb-1">UETR 追踪码</p>
                    <p className="font-mono text-sm">{selectedPayment.uetr}</p>
                  </div>

                  <div>
                    <h4 className="font-medium mb-4">gpi 路由追踪</h4>
                    <div className="space-y-0">
                      {selectedPayment.hops.map((hop, index) => (
                        <div key={index} className="flex items-start gap-4">
                          <div className="flex flex-col items-center">
                            <div className={cn(
                              'w-3 h-3 rounded-full',
                              index === selectedPayment.hops.length - 1
                                ? 'bg-accent-success'
                                : 'bg-accent-primary'
                            )} />
                            {index < selectedPayment.hops.length - 1 && (
                              <div className="w-0.5 h-12 bg-dark-600" />
                            )}
                          </div>
                          <div className="pb-4">
                            <div className="flex items-center gap-2">
                              <Building2 className="w-4 h-4 text-gray-400" />
                              <span className="font-medium text-sm">{hop.name}</span>
                              <span className="text-xs text-gray-500 font-mono">{hop.bic}</span>
                            </div>
                            <div className="flex items-center gap-2 mt-1 text-xs text-gray-400">
                              <span>{hop.action}</span>
                              <span>·</span>
                              <span>{hop.time}</span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <h4 className="font-medium mb-3">跨境合规检查</h4>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between p-2 bg-dark-700/50 rounded">
                        <span className="text-sm">OFAC 制裁筛查</span>
                        <CheckCircle className="w-4 h-4 text-accent-success" />
                      </div>
                      <div className="flex items-center justify-between p-2 bg-dark-700/50 rounded">
                        <span className="text-sm">EU 制裁清单</span>
                        <CheckCircle className="w-4 h-4 text-accent-success" />
                      </div>
                      <div className="flex items-center justify-between p-2 bg-dark-700/50 rounded">
                        <span className="text-sm">FATF 高风险国家</span>
                        <CheckCircle className="w-4 h-4 text-accent-success" />
                      </div>
                      <div className="flex items-center justify-between p-2 bg-dark-700/50 rounded">
                        <span className="text-sm">Travel Rule 合规</span>
                        <CheckCircle className="w-4 h-4 text-accent-success" />
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-gray-400 py-20">
                  <Globe className="w-16 h-16 mb-4 opacity-50" />
                  <p>选择一笔支付查看详情</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'sandbox' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-semibold">监管沙盒环境</h3>
              <p className="text-sm text-gray-400">模拟新监管规则对交易系统的影响</p>
            </div>
            <button className="btn-primary flex items-center gap-2">
              <Play className="w-4 h-4" />
              新建模拟
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-4">
              {mockSandboxRuns.map((run) => (
                <div key={run.id} className="glass-panel p-4">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      {run.status === 'running' ? (
                        <div className="p-2 bg-accent-warning/20 rounded-lg">
                          <Clock className="w-5 h-5 text-accent-warning animate-spin" />
                        </div>
                      ) : (
                        <div className="p-2 bg-accent-primary/20 rounded-lg">
                          <Play className="w-5 h-5 text-accent-primary" />
                        </div>
                      )}
                      <div>
                        <p className="font-medium">{run.name}</p>
                        <div className="flex items-center gap-2 mt-1 text-xs text-gray-400">
                          <span className="px-2 py-0.5 bg-dark-600 rounded font-mono">{run.jurisdiction}</span>
                          <span>{run.createdAt}</span>
                        </div>
                      </div>
                    </div>
                    {run.status === 'completed' && (
                      <span className={cn('text-2xl font-bold', getScoreColor(run.complianceScore))}>
                        {run.complianceScore}
                      </span>
                    )}
                  </div>

                  {run.status === 'completed' && (
                    <div className="mt-4 grid grid-cols-3 gap-4">
                      <div className="p-2 bg-dark-700/50 rounded text-center">
                        <p className="text-xs text-gray-400">违规数</p>
                        <p className={cn(
                          'font-bold',
                          run.violations > 3 ? 'text-accent-danger' : run.violations > 0 ? 'text-accent-warning' : 'text-accent-success'
                        )}>
                          {run.violations}
                        </p>
                      </div>
                      <div className="p-2 bg-dark-700/50 rounded text-center">
                        <p className="text-xs text-gray-400">状态</p>
                        <p className="font-bold text-accent-success">已完成</p>
                      </div>
                      <div className="p-2 bg-dark-700/50 rounded">
                        <p className="text-xs text-gray-400">影响评估</p>
                        <p className="text-xs font-medium">{run.impact}</p>
                      </div>
                    </div>
                  )}

                  {run.status === 'running' && (
                    <div className="mt-4">
                      <div className="h-2 bg-dark-600 rounded-full overflow-hidden">
                        <div className="h-full bg-accent-warning rounded-full animate-pulse" style={{ width: '60%' }} />
                      </div>
                      <p className="text-xs text-gray-400 mt-1">模拟进行中...</p>
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="glass-panel p-6">
              <h3 className="font-semibold mb-4">新建沙盒模拟</h3>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm text-gray-400 mb-1">模拟名称</label>
                  <input type="text" placeholder="输入模拟名称..." className="input-field w-full" />
                </div>
                <div>
                  <label className="block text-sm text-gray-400 mb-1">司法管辖区</label>
                  <select className="input-field w-full">
                    {mockJurisdictions.map(j => (
                      <option key={j.code} value={j.code}>{j.name} ({j.code})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm text-gray-400 mb-1">交易量 (USD)</label>
                  <input type="number" defaultValue={10000000} className="input-field w-full" />
                </div>
                <div>
                  <label className="block text-sm text-gray-400 mb-1">账户数量</label>
                  <input type="number" defaultValue={5000} className="input-field w-full" />
                </div>
                <div>
                  <label className="block text-sm text-gray-400 mb-1">跨境交易比例 (%)</label>
                  <input type="number" defaultValue={35} className="input-field w-full" />
                </div>
                <div>
                  <label className="block text-sm text-gray-400 mb-1">市场条件</label>
                  <select className="input-field w-full">
                    <option value="normal">正常</option>
                    <option value="volatile">波动</option>
                    <option value="crisis">危机</option>
                  </select>
                </div>
                <button className="btn-primary w-full flex items-center justify-center gap-2">
                  <Play className="w-4 h-4" />
                  运行模拟
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'reports' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold">合规报告</h3>
            <button className="btn-primary flex items-center gap-2">
              <FileText className="w-4 h-4" />
              生成新报告
            </button>
          </div>

          <div className="space-y-4">
            {mockReports.map((report) => (
              <div key={report.id} className="glass-panel p-6">
                <div className="flex items-start justify-between">
                  <div>
                    <h4 className="text-lg font-semibold">{report.title}</h4>
                    <div className="flex items-center gap-3 mt-2 text-sm text-gray-400">
                      <span className="flex items-center gap-1">
                        <span className="px-2 py-0.5 bg-dark-600 rounded font-mono text-xs">{report.jurisdiction}</span>
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="w-4 h-4" />
                        {report.generatedAt}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={cn('text-3xl font-bold', getScoreColor(report.score))}>
                      {report.score}
                    </span>
                    <button className="p-2 hover:bg-dark-700 rounded-lg transition-colors">
                      <Download className="w-5 h-5 text-gray-400" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-5 gap-3 mt-4">
                  {report.sections.map((section, idx) => (
                    <div key={idx} className={cn(
                      'p-3 rounded-lg text-center',
                      section.status === 'pass' ? 'bg-green-500/10 border border-green-500/20' :
                      section.status === 'warning' ? 'bg-yellow-500/10 border border-yellow-500/20' :
                      'bg-red-500/10 border border-red-500/20'
                    )}>
                      {getStatusIcon(section.status)}
                      <p className="text-xs mt-1">{section.title}</p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
