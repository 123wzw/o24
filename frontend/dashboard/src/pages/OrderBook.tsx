import { useState, useEffect } from 'react';
import { TrendingUp, TrendingDown, Activity, Clock, ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { cn } from '../utils/cn';

interface Order {
  price: number;
  quantity: number;
  total: number;
  percentage: number;
}

interface Trade {
  id: string;
  price: number;
  quantity: number;
  side: 'buy' | 'sell';
  time: string;
}

const generateOrderBookData = (basePrice: number, depth: number = 15) => {
  const bids: Order[] = [];
  const asks: Order[] = [];
  
  for (let i = 0; i < depth; i++) {
    const bidPrice = basePrice * (1 - (i + 1) * 0.0005);
    const bidQuantity = Math.random() * 2 + 0.1;
    bids.push({
      price: bidPrice,
      quantity: bidQuantity,
      total: bidPrice * bidQuantity,
      percentage: Math.random() * 40 + 10
    });
    
    const askPrice = basePrice * (1 + (i + 1) * 0.0005);
    const askQuantity = Math.random() * 2 + 0.1;
    asks.push({
      price: askPrice,
      quantity: askQuantity,
      total: askPrice * askQuantity,
      percentage: Math.random() * 40 + 10
    });
  }
  
  return { bids, asks };
};

const generateRecentTrades = (basePrice: number, count: number = 20) => {
  const trades: Trade[] = [];
  const now = Date.now();
  
  for (let i = 0; i < count; i++) {
    const side = Math.random() > 0.5 ? 'buy' : 'sell';
    const priceVariation = (Math.random() - 0.5) * 0.002;
    
    trades.push({
      id: `trade-${i}`,
      price: basePrice * (1 + priceVariation),
      quantity: Math.random() * 0.5 + 0.01,
      side,
      time: new Date(now - i * 5000).toLocaleTimeString()
    });
  }
  
  return trades;
};

const tradingPairs = [
  { symbol: 'BTC/USDT', price: 67845.32, change: 2.34 },
  { symbol: 'ETH/USDT', price: 3456.78, change: 1.85 },
  { symbol: 'SOL/USDT', price: 178.56, change: -0.92 },
  { symbol: 'BNB/USDT', price: 589.23, change: 0.45 }
];

export default function OrderBookPage() {
  const [selectedPair, setSelectedPair] = useState(tradingPairs[0]);
  const [orderBook, setOrderBook] = useState(() => generateOrderBookData(selectedPair.price));
  const [trades, setTrades] = useState(() => generateRecentTrades(selectedPair.price));
  const [price, setPrice] = useState(selectedPair.price);
  const [quantity, setQuantity] = useState(0.01);
  const [orderType, setOrderType] = useState<'limit' | 'market'>('limit');
  const [side, setSide] = useState<'buy' | 'sell'>('buy');

  useEffect(() => {
    const interval = setInterval(() => {
      const priceChange = (Math.random() - 0.5) * 0.001;
      const newPrice = price * (1 + priceChange);
      setPrice(newPrice);
      setOrderBook(generateOrderBookData(newPrice));
      
      if (Math.random() > 0.5) {
        const newTrade: Trade = {
          id: `trade-${Date.now()}`,
          price: newPrice,
          quantity: Math.random() * 0.3 + 0.01,
          side: Math.random() > 0.5 ? 'buy' : 'sell',
          time: new Date().toLocaleTimeString()
        };
        setTrades(prev => [newTrade, ...prev.slice(0, 19)]);
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [price]);

  const formatPrice = (p: number) => p.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

  const formatQuantity = (q: number) => q.toFixed(4);

  const handlePairChange = (pair: typeof tradingPairs[0]) => {
    setSelectedPair(pair);
    setPrice(pair.price);
    setOrderBook(generateOrderBookData(pair.price));
    setTrades(generateRecentTrades(pair.price));
  };

  return (
    <div className="h-full flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">实时订单簿</h1>
          <p className="text-gray-400 mt-1">查看实时市场深度和成交记录</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 bg-dark-700 rounded-lg p-1">
            {tradingPairs.map((pair) => (
              <button
                key={pair.symbol}
                onClick={() => handlePairChange(pair)}
                className={cn(
                  'px-4 py-2 rounded-md text-sm font-medium transition-all',
                  selectedPair.symbol === pair.symbol
                    ? 'bg-accent-primary text-white'
                    : 'text-gray-400 hover:text-white'
                )}
              >
                {pair.symbol}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="flex-1 grid grid-cols-12 gap-6 min-h-0">
        <div className="col-span-3 glass-panel flex flex-col">
          <div className="p-4 border-b border-dark-600">
            <div className="flex items-center justify-between mb-2">
              <span className="text-gray-400 text-sm">当前价格</span>
              <div className={cn(
                'flex items-center gap-1 text-sm',
                selectedPair.change >= 0 ? 'text-accent-success' : 'text-accent-danger'
              )}>
                {selectedPair.change >= 0 ? (
                  <ArrowUpRight className="w-4 h-4" />
                ) : (
                  <ArrowDownRight className="w-4 h-4" />
                )}
                {Math.abs(selectedPair.change)}%
              </div>
            </div>
            <div className="text-2xl font-bold font-mono">
              ${formatPrice(price)}
            </div>
          </div>

          <div className="p-4">
            <div className="flex mb-4 bg-dark-700 rounded-lg p-1">
              <button
                onClick={() => setSide('buy')}
                className={cn(
                  'flex-1 py-2 rounded-md text-sm font-medium transition-all',
                  side === 'buy' ? 'bg-accent-success text-white' : 'text-gray-400'
                )}
              >
                买入
              </button>
              <button
                onClick={() => setSide('sell')}
                className={cn(
                  'flex-1 py-2 rounded-md text-sm font-medium transition-all',
                  side === 'sell' ? 'bg-accent-danger text-white' : 'text-gray-400'
                )}
              >
                卖出
              </button>
            </div>

            <div className="flex gap-2 mb-4">
              <button
                onClick={() => setOrderType('limit')}
                className={cn(
                  'flex-1 py-1 rounded text-xs transition-all',
                  orderType === 'limit'
                    ? 'bg-dark-600 text-white'
                    : 'text-gray-400 hover:text-white'
                )}
              >
                限价单
              </button>
              <button
                onClick={() => setOrderType('market')}
                className={cn(
                  'flex-1 py-1 rounded text-xs transition-all',
                  orderType === 'market'
                    ? 'bg-dark-600 text-white'
                    : 'text-gray-400 hover:text-white'
                )}
              >
                市价单
              </button>
            </div>

            {orderType === 'limit' && (
              <div className="mb-4">
                <label className="block text-sm text-gray-400 mb-1">价格 (USDT)</label>
                <input
                  type="number"
                  value={price}
                  onChange={(e) => setPrice(parseFloat(e.target.value) || 0)}
                  className="input-field w-full"
                />
              </div>
            )}

            <div className="mb-4">
              <label className="block text-sm text-gray-400 mb-1">数量 ({selectedPair.symbol.split('/')[0]})</label>
              <input
                type="number"
                value={quantity}
                onChange={(e) => setQuantity(parseFloat(e.target.value) || 0)}
                className="input-field w-full"
              />
            </div>

            <div className="mb-4">
              <label className="block text-sm text-gray-400 mb-1">总额 (USDT)</label>
              <input
                type="number"
                value={price * quantity}
                readOnly
                className="input-field w-full bg-dark-800"
              />
            </div>

            <div className="flex gap-2 mb-4">
              {[25, 50, 75, 100].map((percent) => (
                <button
                  key={percent}
                  onClick={() => setQuantity(1 * percent / 100)}
                  className="flex-1 py-1 text-xs bg-dark-700 hover:bg-dark-600 rounded transition-colors"
                >
                  {percent}%
                </button>
              ))}
            </div>

            <button className={cn(
              'w-full py-3 rounded-lg font-medium transition-all',
              side === 'buy'
                ? 'bg-accent-success hover:bg-accent-success/90 text-white'
                : 'bg-accent-danger hover:bg-accent-danger/90 text-white'
            )}>
              {side === 'buy' ? '买入' : '卖出'} {selectedPair.symbol.split('/')[0]}
            </button>
          </div>

          <div className="mt-auto p-4 border-t border-dark-600">
            <h4 className="text-sm font-medium mb-3">我的订单</h4>
            <div className="text-center text-gray-500 text-sm py-4">
              暂无订单
            </div>
          </div>
        </div>

        <div className="col-span-5 glass-panel flex flex-col">
          <div className="p-4 border-b border-dark-600">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold flex items-center gap-2">
                <Activity className="w-4 h-4 text-accent-primary" />
                订单簿深度
              </h3>
              <span className="text-sm text-gray-400">显示15档</span>
            </div>
          </div>

          <div className="flex-1 grid grid-cols-2 min-h-0">
            <div className="border-r border-dark-600 flex flex-col">
              <div className="grid grid-cols-3 px-4 py-2 text-xs text-gray-400 border-b border-dark-600">
                <span>价格</span>
                <span className="text-right">数量</span>
                <span className="text-right">总额</span>
              </div>
              <div className="flex-1 overflow-auto">
                {orderBook.asks.slice().reverse().map((order, index) => (
                  <div
                    key={`ask-${index}`}
                    className="grid grid-cols-3 px-4 py-1 text-sm relative"
                  >
                    <div
                      className="absolute right-0 top-0 bottom-0 bg-accent-danger/10"
                      style={{ width: `${order.percentage}%` }}
                    />
                    <span className="relative text-accent-danger font-mono">
                      {formatPrice(order.price)}
                    </span>
                    <span className="relative text-right font-mono">
                      {formatQuantity(order.quantity)}
                    </span>
                    <span className="relative text-right text-gray-400 font-mono">
                      {formatPrice(order.total)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-col">
              <div className="grid grid-cols-3 px-4 py-2 text-xs text-gray-400 border-b border-dark-600">
                <span>价格</span>
                <span className="text-right">数量</span>
                <span className="text-right">总额</span>
              </div>
              <div className="flex-1 overflow-auto">
                {orderBook.bids.map((order, index) => (
                  <div
                    key={`bid-${index}`}
                    className="grid grid-cols-3 px-4 py-1 text-sm relative"
                  >
                    <div
                      className="absolute left-0 top-0 bottom-0 bg-accent-success/10"
                      style={{ width: `${order.percentage}%` }}
                    />
                    <span className="relative text-accent-success font-mono">
                      {formatPrice(order.price)}
                    </span>
                    <span className="relative text-right font-mono">
                      {formatQuantity(order.quantity)}
                    </span>
                    <span className="relative text-right text-gray-400 font-mono">
                      {formatPrice(order.total)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="col-span-4 glass-panel flex flex-col">
          <div className="p-4 border-b border-dark-600">
            <h3 className="font-semibold flex items-center gap-2">
              <Clock className="w-4 h-4 text-accent-warning" />
              最近成交
            </h3>
          </div>
          
          <div className="grid grid-cols-4 px-4 py-2 text-xs text-gray-400 border-b border-dark-600">
            <span>时间</span>
            <span className="text-right">价格</span>
            <span className="text-right">数量</span>
            <span className="text-right">总额</span>
          </div>
          
          <div className="flex-1 overflow-auto">
            {trades.map((trade) => (
              <div
                key={trade.id}
                className="grid grid-cols-4 px-4 py-2 text-sm border-b border-dark-700/50 hover:bg-dark-700/30 transition-colors"
              >
                <span className="text-gray-400 text-xs">{trade.time}</span>
                <span className={cn(
                  'text-right font-mono',
                  trade.side === 'buy' ? 'text-accent-success' : 'text-accent-danger'
                )}>
                  {formatPrice(trade.price)}
                </span>
                <span className="text-right font-mono">
                  {formatQuantity(trade.quantity)}
                </span>
                <span className="text-right text-gray-400 font-mono">
                  {formatPrice(trade.price * trade.quantity)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
