import { MatchingEngine } from './MatchingEngine';
import { OrderSide, OrderType, TimeInForce } from '@hft/types';
import { microtime } from '@hft/types';

export function benchmark(orderCount: number = 100000): void {
  console.log('\n=== HFT Matching Engine Benchmark ===\n');
  
  const engine = new MatchingEngine();
  engine.addSymbol('BTC/USDT', 'BTC', 'USDT');

  const start = microtime();
  
  for (let i = 0; i < orderCount / 2; i++) {
    const buyOrder = engine.createOrder({
      symbol: 'BTC/USDT',
      side: OrderSide.BUY,
      type: OrderType.LIMIT,
      price: 50000 - Math.random() * 1000,
      quantity: 0.001 + Math.random() * 0.1,
      accountId: `account_${Math.floor(Math.random() * 1000)}`,
      timeInForce: TimeInForce.GTC
    });
    engine.processOrder(buyOrder);

    const sellOrder = engine.createOrder({
      symbol: 'BTC/USDT',
      side: OrderSide.SELL,
      type: OrderType.LIMIT,
      price: 50000 + Math.random() * 1000,
      quantity: 0.001 + Math.random() * 0.1,
      accountId: `account_${Math.floor(Math.random() * 1000)}`,
      timeInForce: TimeInForce.GTC
    });
    engine.processOrder(sellOrder);
  }

  const end = microtime();
  const totalTime = end - start;
  const avgLatency = totalTime / orderCount;
  const ordersPerSecond = (orderCount / totalTime) * 1000000;

  const stats = engine.getStats();

  console.log('Benchmark Results:');
  console.log('-------------------');
  console.log(`Total Orders:      ${orderCount.toLocaleString()}`);
  console.log(`Total Time:        ${totalTime.toFixed(2)}μs (${(totalTime / 1000).toFixed(2)}ms)`);
  console.log(`Avg Latency:       ${avgLatency.toFixed(4)}μs per order`);
  console.log(`Throughput:        ${ordersPerSecond.toFixed(0)} orders/sec`);
  console.log('');
  console.log('Engine Stats:');
  console.log('-------------------');
  console.log(`Total Trades:      ${stats.totalTrades.toLocaleString()}`);
  console.log(`Total Volume:      $${(stats.totalVolume / 1000000).toFixed(2)}M`);
  console.log(`Avg Latency:       ${stats.avgLatency.toFixed(4)}μs`);
  console.log(`Peak Latency:      ${stats.peakLatency.toFixed(4)}μs`);
  console.log(`Orders/Sec:        ${stats.ordersPerSecond.toFixed(0)}`);

  console.log('\n=== Benchmark Complete ===\n');
}

if (require.main === module) {
  benchmark(10000);
}