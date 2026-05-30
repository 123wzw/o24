import { useState, useCallback } from 'react';
import Editor from '@monaco-editor/react';
import {
  Play,
  Save,
  Code2,
  Trash2,
  Plus,
  Settings,
  History,
  Zap,
  CheckCircle,
  AlertCircle,
  Clock
} from 'lucide-react';
import { cn } from '../utils/cn';

interface Strategy {
  id: string;
  name: string;
  code: string;
  language: string;
  status: 'draft' | 'running' | 'paused' | 'error';
  createdAt: string;
  updatedAt: string;
  performance?: {
    totalReturn: number;
    sharpeRatio: number;
    maxDrawdown: number;
    winRate: number;
  };
}

const defaultStrategies: Strategy[] = [
  {
    id: '1',
    name: '网格交易策略',
    language: 'javascript',
    status: 'running',
    createdAt: '2024-01-15',
    updatedAt: '2024-01-20',
    code: `// 网格交易策略
// 在价格区间内自动低买高卖

const GRID_LEVELS = 10;
const GRID_SPACING = 0.01; // 1%
const ORDER_SIZE = 0.01;

function execute(symbol, currentPrice, account) {
  const orders = [];
  const basePrice = currentPrice;
  
  for (let i = 1; i <= GRID_LEVELS; i++) {
    // 买单 - 低于当前价格
    const buyPrice = basePrice * (1 - GRID_SPACING * i);
    orders.push({
      type: 'LIMIT_BUY',
      symbol,
      price: buyPrice,
      quantity: ORDER_SIZE
    });
    
    // 卖单 - 高于当前价格
    const sellPrice = basePrice * (1 + GRID_SPACING * i);
    orders.push({
      type: 'LIMIT_SELL',
      symbol,
      price: sellPrice,
      quantity: ORDER_SIZE
    });
  }
  
  return orders;
}

function onTrade(trade, position) {
  // 交易完成后重新平衡网格
  console.log('Trade executed:', trade);
  rebalanceGrid(trade.symbol, trade.price);
}

module.exports = { execute, onTrade };`,
    performance: {
      totalReturn: 15.2,
      sharpeRatio: 1.8,
      maxDrawdown: 5.3,
      winRate: 68.5
    }
  },
  {
    id: '2',
    name: '均线交叉策略',
    language: 'javascript',
    status: 'paused',
    createdAt: '2024-01-10',
    updatedAt: '2024-01-18',
    code: `// 双均线交叉策略
// 短期均线上穿长期均线买入，下穿卖出

const FAST_MA_PERIOD = 20;
const SLOW_MA_PERIOD = 50;

function execute(symbol, klines, account) {
  const fastMA = calculateMA(klines, FAST_MA_PERIOD);
  const slowMA = calculateMA(klines, SLOW_MA_PERIOD);
  const prevFastMA = calculateMA(klines.slice(1), FAST_MA_PERIOD);
  const prevSlowMA = calculateMA(klines.slice(1), SLOW_MA_PERIOD);
  
  const orders = [];
  const currentPrice = klines[klines.length - 1].close;
  
  // 金叉 - 买入
  if (prevFastMA <= prevSlowMA && fastMA > slowMA) {
    const position = getPosition(symbol, account);
    if (position < 1) {
      orders.push({
        type: 'MARKET_BUY',
        symbol,
        quantity: 0.1
      });
    }
  }
  
  // 死叉 - 卖出
  if (prevFastMA >= prevSlowMA && fastMA < slowMA) {
    const position = getPosition(symbol, account);
    if (position > 0) {
      orders.push({
        type: 'MARKET_SELL',
        symbol,
        quantity: position
      });
    }
  }
  
  return orders;
}

function calculateMA(klines, period) {
  const prices = klines.slice(-period).map(k => k.close);
  return prices.reduce((a, b) => a + b, 0) / period;
}

module.exports = { execute };`,
    performance: {
      totalReturn: 8.5,
      sharpeRatio: 1.2,
      maxDrawdown: 12.1,
      winRate: 52.3
    }
  },
  {
    id: '3',
    name: '套利策略',
    language: 'javascript',
    status: 'draft',
    createdAt: '2024-01-20',
    updatedAt: '2024-01-21',
    code: `// 跨交易所套利策略
// 当价差超过阈值时执行套利

const MIN_SPREAD = 0.005; // 0.5%
const ARBITRAGE_AMOUNT = 0.05;

function execute(prices, account) {
  const orders = [];
  const exchanges = Object.keys(prices);
  
  for (let i = 0; i < exchanges.length; i++) {
    for (let j = i + 1; j < exchanges.length; j++) {
      const ex1 = exchanges[i];
      const ex2 = exchanges[j];
      
      const spread = Math.abs(prices[ex1] - prices[ex2]) / Math.min(prices[ex1], prices[ex2]);
      
      if (spread > MIN_SPREAD) {
        const buyExchange = prices[ex1] < prices[ex2] ? ex1 : ex2;
        const sellExchange = prices[ex1] < prices[ex2] ? ex2 : ex1;
        
        orders.push({
          exchange: buyExchange,
          type: 'MARKET_BUY',
          symbol: 'BTC/USDT',
          quantity: ARBITRAGE_AMOUNT
        });
        
        orders.push({
          exchange: sellExchange,
          type: 'MARKET_SELL',
          symbol: 'BTC/USDT',
          quantity: ARBITRAGE_AMOUNT
        });
        
        console.log(\`套利机会: \${buyExchange} -> \${sellExchange}, 价差: \${(spread * 100).toFixed(2)}%\`);
      }
    }
  }
  
  return orders;
}

module.exports = { execute };`
  }
];

export default function StrategyEditor() {
  const [strategies, setStrategies] = useState<Strategy[]>(defaultStrategies);
  const [selectedStrategy, setSelectedStrategy] = useState<Strategy | null>(defaultStrategies[0]);
  const [code, setCode] = useState(defaultStrategies[0].code);
  const [isRunning, setIsRunning] = useState(false);
  const [logs, setLogs] = useState<{ type: 'info' | 'error' | 'success'; message: string; time: string }[]>([
    { type: 'info', message: '策略编辑器已就绪', time: new Date().toLocaleTimeString() }
  ]);

  const handleEditorChange = useCallback((value: string | undefined) => {
    if (value !== undefined) {
      setCode(value);
    }
  }, []);

  const addLog = (type: 'info' | 'error' | 'success', message: string) => {
    setLogs(prev => [...prev.slice(-49), { type, message, time: new Date().toLocaleTimeString() }]);
  };

  const runStrategy = () => {
    setIsRunning(true);
    addLog('info', '开始执行策略回测...');
    
    setTimeout(() => {
      addLog('success', '策略编译成功');
      addLog('info', '加载历史数据...');
    }, 500);
    
    setTimeout(() => {
      addLog('info', '执行交易模拟...');
    }, 1500);
    
    setTimeout(() => {
      addLog('success', '回测完成！收益率: +12.5%');
      setIsRunning(false);
    }, 3000);
  };

  const saveStrategy = () => {
    if (selectedStrategy) {
      setStrategies(prev => prev.map(s => 
        s.id === selectedStrategy.id 
          ? { ...s, code, updatedAt: new Date().toISOString().split('T')[0] }
          : s
      ));
      addLog('success', `策略 "${selectedStrategy.name}" 已保存`);
    }
  };

  const createNewStrategy = () => {
    const newStrategy: Strategy = {
      id: Date.now().toString(),
      name: `新策略 ${strategies.length + 1}`,
      language: 'javascript',
      status: 'draft',
      createdAt: new Date().toISOString().split('T')[0],
      updatedAt: new Date().toISOString().split('T')[0],
      code: `// 新策略模板
// 在此编写您的量化交易策略

function execute(symbol, data, account) {
  const orders = [];
  
  // 策略逻辑
  
  return orders;
}

module.exports = { execute };`
    };
    setStrategies(prev => [...prev, newStrategy]);
    setSelectedStrategy(newStrategy);
    setCode(newStrategy.code);
    addLog('info', `创建新策略: ${newStrategy.name}`);
  };

  const deleteStrategy = (id: string) => {
    setStrategies(prev => prev.filter(s => s.id !== id));
    if (selectedStrategy?.id === id) {
      setSelectedStrategy(strategies[0] || null);
      setCode(strategies[0]?.code || '');
    }
    addLog('info', '策略已删除');
  };

  const selectStrategy = (strategy: Strategy) => {
    setSelectedStrategy(strategy);
    setCode(strategy.code);
  };

  const getStatusColor = (status: Strategy['status']) => {
    switch (status) {
      case 'running': return 'text-accent-success';
      case 'paused': return 'text-accent-warning';
      case 'error': return 'text-accent-danger';
      default: return 'text-gray-400';
    }
  };

  const getStatusText = (status: Strategy['status']) => {
    switch (status) {
      case 'running': return '运行中';
      case 'paused': return '已暂停';
      case 'error': return '错误';
      default: return '草稿';
    }
  };

  return (
    <div className="h-full flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">量化策略编辑器</h1>
          <p className="text-gray-400 mt-1">编写、测试和部署您的量化交易策略</p>
        </div>
        <div className="flex items-center gap-3">
          <button onClick={saveStrategy} className="btn-secondary flex items-center gap-2">
            <Save className="w-4 h-4" />
            保存
          </button>
          <button
            onClick={runStrategy}
            disabled={isRunning}
            className={cn(
              'btn-primary flex items-center gap-2',
              isRunning && 'opacity-50 cursor-not-allowed'
            )}
          >
            {isRunning ? <Clock className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            {isRunning ? '运行中...' : '运行回测'}
          </button>
        </div>
      </div>

      <div className="flex-1 grid grid-cols-12 gap-6 min-h-0">
        <div className="col-span-3 glass-panel p-4 overflow-auto">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold">策略列表</h3>
            <button
              onClick={createNewStrategy}
              className="p-2 rounded-lg bg-dark-700 hover:bg-dark-600 transition-colors"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
          <div className="space-y-2">
            {strategies.map((strategy) => (
              <div
                key={strategy.id}
                onClick={() => selectStrategy(strategy)}
                className={cn(
                  'p-3 rounded-lg cursor-pointer transition-all group',
                  selectedStrategy?.id === strategy.id
                    ? 'bg-accent-primary/20 border border-accent-primary'
                    : 'bg-dark-700/50 hover:bg-dark-700 border border-transparent'
                )}
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2">
                    <Code2 className="w-4 h-4 text-accent-primary" />
                    <span className="font-medium text-sm">{strategy.name}</span>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteStrategy(strategy.id);
                    }}
                    className="opacity-0 group-hover:opacity-100 p-1 hover:bg-dark-600 rounded transition-opacity"
                  >
                    <Trash2 className="w-3 h-3 text-gray-400" />
                  </button>
                </div>
                <div className="flex items-center gap-2 mt-2">
                  <span className={cn('text-xs', getStatusColor(strategy.status))}>
                    {getStatusText(strategy.status)}
                  </span>
                  <span className="text-xs text-gray-500">
                    {strategy.updatedAt}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="col-span-6 glass-panel flex flex-col">
          <div className="flex items-center justify-between p-4 border-b border-dark-600">
            <div className="flex items-center gap-3">
              <input
                type="text"
                value={selectedStrategy?.name || ''}
                onChange={(e) => {
                  if (selectedStrategy) {
                    setSelectedStrategy({ ...selectedStrategy, name: e.target.value });
                  }
                }}
                className="bg-transparent text-lg font-semibold focus:outline-none border-b border-transparent focus:border-accent-primary"
              />
              {selectedStrategy?.performance && (
                <div className="flex items-center gap-4 text-sm">
                  <span className="text-accent-success">
                    +{selectedStrategy.performance.totalReturn}%
                  </span>
                  <span className="text-gray-400">
                    夏普: {selectedStrategy.performance.sharpeRatio}
                  </span>
                  <span className="text-gray-400">
                    胜率: {selectedStrategy.performance.winRate}%
                  </span>
                </div>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button className="p-2 rounded-lg hover:bg-dark-700 transition-colors">
                <Settings className="w-4 h-4 text-gray-400" />
              </button>
              <button className="p-2 rounded-lg hover:bg-dark-700 transition-colors">
                <History className="w-4 h-4 text-gray-400" />
              </button>
            </div>
          </div>
          <div className="flex-1 min-h-0">
            <Editor
              height="100%"
              language="javascript"
              value={code}
              onChange={handleEditorChange}
              theme="vs-dark"
              options={{
                fontSize: 14,
                minimap: { enabled: false },
                scrollBeyondLastLine: false,
                automaticLayout: true,
                lineNumbers: 'on',
                renderLineHighlight: 'all',
                cursorBlinking: 'smooth'
              }}
            />
          </div>
        </div>

        <div className="col-span-3 flex flex-col gap-6">
          <div className="glass-panel p-4 flex-1 flex flex-col">
            <h3 className="font-semibold mb-4 flex items-center gap-2">
              <Zap className="w-4 h-4 text-accent-warning" />
              策略参数
            </h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm text-gray-400 mb-1">交易对</label>
                <select className="input-field w-full">
                  <option>BTC/USDT</option>
                  <option>ETH/USDT</option>
                  <option>SOL/USDT</option>
                </select>
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-1">杠杆倍数</label>
                <select className="input-field w-full">
                  <option>1x</option>
                  <option>2x</option>
                  <option>5x</option>
                  <option>10x</option>
                </select>
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-1">最大持仓</label>
                <input type="number" defaultValue={1000} className="input-field w-full" />
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-1">止损比例 (%)</label>
                <input type="number" defaultValue={5} className="input-field w-full" />
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-1">止盈比例 (%)</label>
                <input type="number" defaultValue={10} className="input-field w-full" />
              </div>
            </div>
          </div>

          <div className="glass-panel p-4 flex-1 flex flex-col">
            <h3 className="font-semibold mb-4 flex items-center gap-2">
              <Code2 className="w-4 h-4 text-accent-primary" />
              运行日志
            </h3>
            <div className="flex-1 overflow-auto space-y-2 font-mono text-sm">
              {logs.map((log, index) => (
                <div key={index} className="flex items-start gap-2">
                  <span className="text-gray-500 shrink-0">[{log.time}]</span>
                  <span className={cn(
                    log.type === 'success' && 'text-accent-success',
                    log.type === 'error' && 'text-accent-danger',
                    log.type === 'info' && 'text-gray-300'
                  )}>
                    {log.type === 'success' && <CheckCircle className="w-3 h-3 inline mr-1" />}
                    {log.type === 'error' && <AlertCircle className="w-3 h-3 inline mr-1" />}
                    {log.message}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
