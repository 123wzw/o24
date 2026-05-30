import { LockFreeMatchingEngine } from './LockFreeMatchingEngine';
import { MatchingEngine } from './MatchingEngine';
import { OrderSide, OrderType, TimeInForce } from '@hft/types';
import { microtime } from '@hft/types';

export function lockFreeBenchmark(orderCount: number = 100000): void {
  console.log('\n=== Lock-Free HFT Matching Engine Benchmark ===\n');

  console.log('--- Traditional Engine (baseline) ---');
  const tradEngine = new MatchingEngine();
  tradEngine.addSymbol('BTC/USDT', 'BTC', 'USDT');
  const tradStart = microtime();
  for (let i = 0; i < orderCount / 2; i++) {
    const buyOrder = tradEngine.createOrder({
      symbol: 'BTC/USDT',
      side: OrderSide.BUY,
      type: OrderType.LIMIT,
      price: 50000 - Math.random() * 1000,
      quantity: 0.001 + Math.random() * 0.1,
      accountId: `account_${Math.floor(Math.random() * 1000)}`,
      timeInForce: TimeInForce.GTC
    });
    tradEngine.processOrder(buyOrder);

    const sellOrder = tradEngine.createOrder({
      symbol: 'BTC/USDT',
      side: OrderSide.SELL,
      type: OrderType.LIMIT,
      price: 50000 + Math.random() * 1000,
      quantity: 0.001 + Math.random() * 0.1,
      accountId: `account_${Math.floor(Math.random() * 1000)}`,
      timeInForce: TimeInForce.GTC
    });
    tradEngine.processOrder(sellOrder);
  }
  const tradEnd = microtime();
  const tradTotal = tradEnd - tradStart;
  const tradOps = (orderCount / tradTotal) * 1000000;
  const tradStats = tradEngine.getStats();
  console.log(`  Total Time:      ${(tradTotal / 1000).toFixed(2)}ms`);
  console.log(`  Throughput:      ${tradOps.toFixed(0)} orders/sec`);
  console.log(`  Avg Latency:     ${tradStats.avgLatency.toFixed(4)}μs`);
  console.log(`  Peak Latency:    ${tradStats.peakLatency.toFixed(4)}μs`);

  console.log('\n--- Lock-Free Engine (single submit) ---');
  const lfEngine = new LockFreeMatchingEngine(128, 1);
  lfEngine.addSymbol('BTC/USDT', 'BTC', 'USDT');
  const lfStart = microtime();
  for (let i = 0; i < orderCount / 2; i++) {
    const buyOrder = lfEngine.createOrder({
      symbol: 'BTC/USDT',
      side: OrderSide.BUY,
      type: OrderType.LIMIT,
      price: 50000 - Math.random() * 1000,
      quantity: 0.001 + Math.random() * 0.1,
      accountId: `account_${Math.floor(Math.random() * 1000)}`,
      timeInForce: TimeInForce.GTC
    });
    lfEngine.submitAndProcess(buyOrder);

    const sellOrder = lfEngine.createOrder({
      symbol: 'BTC/USDT',
      side: OrderSide.SELL,
      type: OrderType.LIMIT,
      price: 50000 + Math.random() * 1000,
      quantity: 0.001 + Math.random() * 0.1,
      accountId: `account_${Math.floor(Math.random() * 1000)}`,
      timeInForce: TimeInForce.GTC
    });
    lfEngine.submitAndProcess(sellOrder);
  }
  const lfEnd = microtime();
  const lfTotal = lfEnd - lfStart;
  const lfOps = (orderCount / lfTotal) * 1000000;
  const lfStats = lfEngine.getStats();
  console.log(`  Total Time:      ${(lfTotal / 1000).toFixed(2)}ms`);
  console.log(`  Throughput:      ${lfOps.toFixed(0)} orders/sec`);
  console.log(`  Avg Latency:     ${lfStats.avgLatency.toFixed(4)}μs`);
  console.log(`  Peak Latency:    ${lfStats.peakLatency.toFixed(4)}μs`);

  console.log('\n--- Lock-Free Engine (batch mode) ---');
  const batchEngine = new LockFreeMatchingEngine(256, 0);
  batchEngine.addSymbol('BTC/USDT', 'BTC', 'USDT');
  const batchStart = microtime();
  for (let i = 0; i < orderCount / 2; i++) {
    const buyOrder = batchEngine.createOrder({
      symbol: 'BTC/USDT',
      side: OrderSide.BUY,
      type: OrderType.LIMIT,
      price: 50000 - Math.random() * 1000,
      quantity: 0.001 + Math.random() * 0.1,
      accountId: `account_${Math.floor(Math.random() * 1000)}`,
      timeInForce: TimeInForce.GTC
    });
    batchEngine.submitOrder(buyOrder);

    const sellOrder = batchEngine.createOrder({
      symbol: 'BTC/USDT',
      side: OrderSide.SELL,
      type: OrderType.LIMIT,
      price: 50000 + Math.random() * 1000,
      quantity: 0.001 + Math.random() * 0.1,
      accountId: `account_${Math.floor(Math.random() * 1000)}`,
      timeInForce: TimeInForce.GTC
    });
    batchEngine.submitOrder(sellOrder);

    if ((i + 1) % 256 === 0) {
      batchEngine.processAllPending();
    }
  }
  batchEngine.processAllPending();
  const batchEnd = microtime();
  const batchTotal = batchEnd - batchStart;
  const batchOps = (orderCount / batchTotal) * 1000000;
  const batchStats = batchEngine.getStats();
  console.log(`  Total Time:      ${(batchTotal / 1000).toFixed(2)}ms`);
  console.log(`  Throughput:      ${batchOps.toFixed(0)} orders/sec`);
  console.log(`  Avg Latency:     ${batchStats.avgLatency.toFixed(4)}μs`);
  console.log(`  Peak Latency:    ${batchStats.peakLatency.toFixed(4)}μs`);

  console.log('\n--- Performance Comparison ---');
  console.log('='.repeat(50));
  console.log(`  Traditional:     ${tradOps.toFixed(0)} ops/sec (baseline)`);
  console.log(`  Lock-Free:       ${lfOps.toFixed(0)} ops/sec (${((lfOps / tradOps - 1) * 100).toFixed(1)}% vs baseline)`);
  console.log(`  Batch Mode:      ${batchOps.toFixed(0)} ops/sec (${((batchOps / tradOps - 1) * 100).toFixed(1)}% vs baseline)`);
  console.log('\n=== Benchmark Complete ===\n');
}

if (require.main === module) {
  lockFreeBenchmark(100000);
}
