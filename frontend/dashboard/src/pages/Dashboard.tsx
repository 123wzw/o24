import { useState, useEffect } from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar
} from 'recharts';
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  Activity,
  BarChart3,
  Users,
  AlertTriangle,
  Clock
} from 'lucide-react';
import StatCard from '../components/StatCard';

const generatePriceData = () => {
  const data = [];
  let price = 50000;
  for (let i = 0; i < 24; i++) {
    price += (Math.random() - 0.5) * 2000;
    data.push({
      time: `${i}:00`,
      price: Math.round(price),
      volume: Math.round(Math.random() * 1000000)
    });
  }
  return data;
};

const generateVolumeData = () => {
  return [
    { name: 'BTC', value: 45, color: '#3b82f6' },
    { name: 'ETH', value: 25, color: '#10b981' },
    { name: 'SOL', value: 15, color: '#f59e0b' },
    { name: '其他', value: 15, color: '#6b7280' }
  ];
};

const generateTradeHistory = () => {
  return Array.from({ length: 10 }, (_, i) => ({
    id: `trade-${i}`,
    pair: ['BTC/USDT', 'ETH/USDT', 'SOL/USDT'][Math.floor(Math.random() * 3)],
    side: Math.random() > 0.5 ? 'buy' : 'sell',
    price: (50000 + Math.random() * 5000).toFixed(2),
    amount: (Math.random() * 0.1).toFixed(6),
    time: new Date(Date.now() - i * 60000).toLocaleTimeString()
  }));
};

const generateAlertHistory = () => {
  const types = [
    { type: 'wash_trading', label: '洗售交易', severity: 'high' },
    { type: 'money_laundering', label: '洗钱风险', severity: 'medium' },
    { type: 'market_manipulation', label: '市场操纵', severity: 'critical' },
    { type: 'spoofing', label: '欺骗下单', severity: 'high' }
  ];
  
  return Array.from({ length: 5 }, (_, i) => {
    const alert = types[Math.floor(Math.random() * types.length)];
    return {
      id: `alert-${i}`,
      ...alert,
      account: `0x${Math.random().toString(16).slice(2, 10)}`,
      time: new Date(Date.now() - i * 300000).toLocaleTimeString()
    };
  });
};

export default function Dashboard() {
  const [priceData, setPriceData] = useState(generatePriceData());
  const [volumeData] = useState(generateVolumeData());
  const [tradeHistory] = useState(generateTradeHistory());
  const [alerts] = useState(generateAlertHistory());

  useEffect(() => {
    const interval = setInterval(() => {
      setPriceData(generatePriceData());
    }, 5000);
    return () => clearInterval(interval);
  }, []);

  const stats = [
    {
      title: '24h 交易量',
      value: '$2.45B',
      change: '+12.5%',
      isPositive: true,
      icon: DollarSign,
      color: 'text-accent-primary'
    },
    {
      title: '活跃用户',
      value: '12,847',
      change: '+5.2%',
      isPositive: true,
      icon: Users,
      color: 'text-accent-success'
    },
    {
      title: 'TPS',
      value: '8,432',
      change: '+23.1%',
      isPositive: true,
      icon: Activity,
      color: 'text-accent-warning'
    },
    {
      title: '告警数量',
      value: '23',
      change: '-8.3%',
      isPositive: true,
      icon: AlertTriangle,
      color: 'text-accent-danger'
    }
  ];

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'critical': return 'bg-red-500';
      case 'high': return 'bg-orange-500';
      case 'medium': return 'bg-yellow-500';
      default: return 'bg-gray-500';
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((stat, index) => (
          <StatCard key={index} {...stat} />
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 glass-panel p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold">价格走势 (BTC/USDT)</h2>
            <div className="flex items-center gap-2 text-sm text-gray-400">
              <Clock className="w-4 h-4" />
              最近24小时
            </div>
          </div>
          <ResponsiveContainer width="100%" height={300}>
            <AreaChart data={priceData}>
              <defs>
                <linearGradient id="colorPrice" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
              <XAxis dataKey="time" stroke="#6b7280" fontSize={12} />
              <YAxis stroke="#6b7280" fontSize={12} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#1e2738',
                  border: '1px solid #374151',
                  borderRadius: '8px'
                }}
              />
              <Area
                type="monotone"
                dataKey="price"
                stroke="#3b82f6"
                fill="url(#colorPrice)"
                strokeWidth={2}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className="glass-panel p-6">
          <h2 className="text-lg font-semibold mb-4">交易量分布</h2>
          <ResponsiveContainer width="100%" height={200}>
            <PieChart>
              <Pie
                data={volumeData}
                cx="50%"
                cy="50%"
                innerRadius={50}
                outerRadius={80}
                paddingAngle={5}
                dataKey="value"
              >
                {volumeData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
          <div className="grid grid-cols-2 gap-2 mt-4">
            {volumeData.map((item, index) => (
              <div key={index} className="flex items-center gap-2">
                <div
                  className="w-3 h-3 rounded-full"
                  style={{ backgroundColor: item.color }}
                />
                <span className="text-sm text-gray-400">
                  {item.name}: {item.value}%
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-panel p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold">最近成交</h2>
            <BarChart3 className="w-5 h-5 text-gray-400" />
          </div>
          <div className="space-y-3">
            {tradeHistory.map((trade) => (
              <div
                key={trade.id}
                className="flex items-center justify-between p-3 bg-dark-700/50 rounded-lg"
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-2 h-2 rounded-full ${
                      trade.side === 'buy' ? 'bg-accent-success' : 'bg-accent-danger'
                    }`}
                  />
                  <div>
                    <p className="font-medium">{trade.pair}</p>
                    <p className="text-xs text-gray-400">{trade.time}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className={`font-medium ${
                    trade.side === 'buy' ? 'text-accent-success' : 'text-accent-danger'
                  }`}>
                    {trade.side === 'buy' ? <TrendingUp className="w-4 h-4 inline mr-1" /> : <TrendingDown className="w-4 h-4 inline mr-1" />}
                    ${trade.price}
                  </p>
                  <p className="text-xs text-gray-400">{trade.amount} {trade.pair.split('/')[0]}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="glass-panel p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold">安全告警</h2>
            <AlertTriangle className="w-5 h-5 text-accent-danger" />
          </div>
          <div className="space-y-3">
            {alerts.map((alert) => (
              <div
                key={alert.id}
                className="flex items-center justify-between p-3 bg-dark-700/50 rounded-lg border-l-4"
                style={{ borderColor: getSeverityColor(alert.severity) }}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-2 h-2 rounded-full ${getSeverityColor(alert.severity)}`}
                  />
                  <div>
                    <p className="font-medium">{alert.label}</p>
                    <p className="text-xs text-gray-400">账户: {alert.account}</p>
                  </div>
                </div>
                <div className="text-right">
                  <span className={`status-badge ${
                    alert.severity === 'critical' ? 'bg-red-500/20 text-red-400' :
                    alert.severity === 'high' ? 'bg-orange-500/20 text-orange-400' :
                    'bg-yellow-500/20 text-yellow-400'
                  }`}>
                    {alert.severity === 'critical' ? '严重' :
                     alert.severity === 'high' ? '高' : '中'}
                  </span>
                  <p className="text-xs text-gray-400 mt-1">{alert.time}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="glass-panel p-6">
        <h2 className="text-lg font-semibold mb-4">实时交易量</h2>
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={priceData}>
            <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
            <XAxis dataKey="time" stroke="#6b7280" fontSize={12} />
            <YAxis stroke="#6b7280" fontSize={12} />
            <Tooltip
              contentStyle={{
                backgroundColor: '#1e2738',
                border: '1px solid #374151',
                borderRadius: '8px'
              }}
            />
            <Bar dataKey="volume" fill="#10b981" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
