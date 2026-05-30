import EventEmitter from 'eventemitter3';
import { MatchingEngine } from '@hft/matching-engine';
import { OrderSide, OrderType, TimeInForce, generateId } from '@hft/types';
import {
  FIXMessage,
  FIXSession,
  FIXMessageType,
  FIXTag,
  FIXSide,
  FIXOrdType,
  FIXTimeInForce,
  FIXOrdStatus,
  FIXExecType
} from './types';
import { FIXParser } from './FIXParser';

export class FIXGateway extends EventEmitter {
  private sessions: Map<string, FIXSession>;
  private matchingEngine: MatchingEngine;
  private orderMapping: Map<string, string>;
  private clOrdIdMapping: Map<string, string>;

  constructor(matchingEngine: MatchingEngine) {
    super();
    this.sessions = new Map();
    this.matchingEngine = matchingEngine;
    this.orderMapping = new Map();
    this.clOrdIdMapping = new Map();
  }

  createSession(
    senderCompID: string,
    targetCompID: string,
    heartbeatInterval: number = 30
  ): FIXSession {
    const sessionKey = `${senderCompID}-${targetCompID}`;
    const session: FIXSession = {
      senderCompID,
      targetCompID,
      inSeqNum: 1,
      outSeqNum: 1,
      connected: true,
      loggedOn: false,
      heartbeatInterval,
      lastSentTime: Date.now(),
      lastReceivedTime: Date.now()
    };
    this.sessions.set(sessionKey, session);
    return session;
  }

  getSession(senderCompID: string, targetCompID: string): FIXSession | undefined {
    return this.sessions.get(`${senderCompID}-${targetCompID}`);
  }

  processMessage(rawMessage: string): FIXMessage | null {
    const message = FIXParser.parse(rawMessage);
    
    const msgType = message[FIXTag.MsgType];
    const senderCompID = message[FIXTag.SenderCompID];
    const targetCompID = message[FIXTag.TargetCompID];
    const sessionKey = `${targetCompID}-${senderCompID}`;
    
    let session = this.sessions.get(sessionKey);
    if (!session && msgType !== FIXMessageType.LOGON) {
      return this.createReject(message, 'Session not found');
    }

    if (session) {
      session.lastReceivedTime = Date.now();
      session.inSeqNum++;
    }

    let response: FIXMessage | null = null;

    switch (msgType) {
      case FIXMessageType.LOGON:
        response = this.handleLogon(message, sessionKey);
        break;
      case FIXMessageType.LOGOUT:
        response = this.handleLogout(message, session);
        break;
      case FIXMessageType.HEARTBEAT:
        response = this.handleHeartbeat(message, session);
        break;
      case FIXMessageType.TEST_REQUEST:
        response = this.handleTestRequest(message, session);
        break;
      case FIXMessageType.NEW_ORDER_SINGLE:
        response = this.handleNewOrderSingle(message, session);
        break;
      case FIXMessageType.ORDER_CANCEL_REQUEST:
        response = this.handleOrderCancelRequest(message, session);
        break;
      case FIXMessageType.MARKET_DATA_REQUEST:
        response = this.handleMarketDataRequest(message, session);
        break;
      default:
        response = this.createReject(message, 'Unsupported message type');
    }

    return response;
  }

  private handleLogon(message: FIXMessage, sessionKey: string): FIXMessage {
    const senderCompID = message[FIXTag.TargetCompID];
    const targetCompID = message[FIXTag.SenderCompID];
    const heartbeatInterval = parseInt(message[FIXTag.HeartBtInt] || '30', 10);

    let session = this.sessions.get(sessionKey);
    if (!session) {
      session = this.createSession(senderCompID, targetCompID, heartbeatInterval);
    }
    
    session.loggedOn = true;
    session.heartbeatInterval = heartbeatInterval;

    const response: FIXMessage = {
      [FIXTag.BeginString]: 'FIX.4.4',
      [FIXTag.MsgType]: FIXMessageType.LOGON,
      [FIXTag.SenderCompID]: senderCompID,
      [FIXTag.TargetCompID]: targetCompID,
      [FIXTag.MsgSeqNum]: session.outSeqNum++,
      [FIXTag.SendingTime]: FIXParser.getCurrentSendingTime(),
      [FIXTag.EncryptMethod]: message[FIXTag.EncryptMethod] || '0',
      [FIXTag.HeartBtInt]: heartbeatInterval.toString()
    };

    return response;
  }

  private handleLogout(message: FIXMessage, session?: FIXSession): FIXMessage {
    if (session) {
      session.loggedOn = false;
      session.connected = false;
    }

    const response: FIXMessage = {
      [FIXTag.BeginString]: 'FIX.4.4',
      [FIXTag.MsgType]: FIXMessageType.LOGOUT,
      [FIXTag.SenderCompID]: message[FIXTag.TargetCompID],
      [FIXTag.TargetCompID]: message[FIXTag.SenderCompID],
      [FIXTag.MsgSeqNum]: session ? session.outSeqNum++ : '1',
      [FIXTag.SendingTime]: FIXParser.getCurrentSendingTime()
    };

    return response;
  }

  private handleHeartbeat(message: FIXMessage, session?: FIXSession): FIXMessage {
    if (!session) return this.createReject(message, 'Session not found');

    const response: FIXMessage = {
      [FIXTag.BeginString]: 'FIX.4.4',
      [FIXTag.MsgType]: FIXMessageType.HEARTBEAT,
      [FIXTag.SenderCompID]: session.senderCompID,
      [FIXTag.TargetCompID]: session.targetCompID,
      [FIXTag.MsgSeqNum]: session.outSeqNum++,
      [FIXTag.SendingTime]: FIXParser.getCurrentSendingTime()
    };

    if (message[FIXTag.TestReqID]) {
      response[FIXTag.TestReqID] = message[FIXTag.TestReqID];
    }

    return response;
  }

  private handleTestRequest(message: FIXMessage, session?: FIXSession): FIXMessage {
    if (!session) return this.createReject(message, 'Session not found');

    const response: FIXMessage = {
      [FIXTag.BeginString]: 'FIX.4.4',
      [FIXTag.MsgType]: FIXMessageType.HEARTBEAT,
      [FIXTag.SenderCompID]: session.senderCompID,
      [FIXTag.TargetCompID]: session.targetCompID,
      [FIXTag.MsgSeqNum]: session.outSeqNum++,
      [FIXTag.SendingTime]: FIXParser.getCurrentSendingTime(),
      [FIXTag.TestReqID]: message[FIXTag.TestReqID] || generateId()
    };

    return response;
  }

  private handleNewOrderSingle(message: FIXMessage, session?: FIXSession): FIXMessage | null {
    if (!session) return this.createReject(message, 'Session not found');

    try {
      const clOrdID = message[FIXTag.ClOrdID];
      const symbol = message[FIXTag.Symbol];
      const side = message[FIXTag.Side];
      const orderQty = parseFloat(message[FIXTag.OrderQty]);
      const ordType = message[FIXTag.OrdType];
      const price = message[FIXTag.Price] ? parseFloat(message[FIXTag.Price]) : undefined;
      const timeInForce = message[FIXTag.TimeInForce];
      const account = message[FIXTag.Account] || 'FIX_ACCOUNT';

      const order = this.matchingEngine.createOrder({
        symbol,
        side: side === FIXSide.BUY ? OrderSide.BUY : OrderSide.SELL,
        type: this.convertOrderType(ordType),
        price,
        quantity: orderQty,
        accountId: account,
        clientOrderId: clOrdID,
        timeInForce: this.convertTimeInForce(timeInForce)
      });

      const result = this.matchingEngine.processOrder(order);

      this.orderMapping.set(order.id, clOrdID);
      this.clOrdIdMapping.set(clOrdID, order.id);

      this.emit('orderCreated', order);

      for (const trade of result.trades) {
        this.emit('trade', trade);
      }

      return this.createExecutionReport(result, session, clOrdID);
    } catch (error) {
      return this.createBusinessReject(message, (error as Error).message);
    }
  }

  private handleOrderCancelRequest(message: FIXMessage, session?: FIXSession): FIXMessage | null {
    if (!session) return this.createReject(message, 'Session not found');

    try {
      const origClOrdID = message[FIXTag.ClOrdID];
      const orderId = this.clOrdIdMapping.get(origClOrdID);
      
      if (!orderId) {
        return this.createOrderCancelReject(message, session, 'Order not found');
      }

      const cancelledOrder = this.matchingEngine.cancelOrder(orderId);
      
      if (!cancelledOrder) {
        return this.createOrderCancelReject(message, session, 'Order cancellation failed');
      }

      const response: FIXMessage = {
        [FIXTag.BeginString]: 'FIX.4.4',
        [FIXTag.MsgType]: FIXMessageType.EXECUTION_REPORT,
        [FIXTag.SenderCompID]: session.senderCompID,
        [FIXTag.TargetCompID]: session.targetCompID,
        [FIXTag.MsgSeqNum]: session.outSeqNum++,
        [FIXTag.SendingTime]: FIXParser.getCurrentSendingTime(),
        [FIXTag.OrderID]: orderId,
        [FIXTag.ClOrdID]: message[FIXTag.ClOrdID],
        [FIXTag.ExecID]: generateId(),
        [FIXTag.ExecType]: FIXExecType.CANCELED,
        [FIXTag.OrdStatus]: FIXOrdStatus.CANCELED,
        [FIXTag.Symbol]: cancelledOrder.symbol,
        [FIXTag.Side]: cancelledOrder.side === OrderSide.BUY ? FIXSide.BUY : FIXSide.SELL,
        [FIXTag.OrderQty]: cancelledOrder.quantity.toString(),
        [FIXTag.CumQty]: cancelledOrder.filledQuantity.toString(),
        [FIXTag.LeavesQty]: '0',
        [FIXTag.AvgPx]: cancelledOrder.price.toString()
      };

      return response;
    } catch (error) {
      return this.createOrderCancelReject(message, session, (error as Error).message);
    }
  }

  private handleMarketDataRequest(message: FIXMessage, session?: FIXSession): FIXMessage | null {
    if (!session) return this.createReject(message, 'Session not found');

    const mdReqID = message[FIXTag.MDReqID];
    const symbol = message[FIXTag.Symbol];
    
    if (!symbol) {
      return this.createReject(message, 'Symbol required');
    }

    try {
      const orderBook = this.matchingEngine.getOrderBook(symbol, 10);
      const marketData = this.matchingEngine.getMarketData(symbol);

      const response: FIXMessage = {
        [FIXTag.BeginString]: 'FIX.4.4',
        [FIXTag.MsgType]: FIXMessageType.MARKET_DATA_SNAPSHOT_FULL_REFRESH,
        [FIXTag.SenderCompID]: session.senderCompID,
        [FIXTag.TargetCompID]: session.targetCompID,
        [FIXTag.MsgSeqNum]: session.outSeqNum++,
        [FIXTag.SendingTime]: FIXParser.getCurrentSendingTime(),
        [FIXTag.MDReqID]: mdReqID,
        [FIXTag.NoRelatedSym]: '1',
        [FIXTag.Symbol]: symbol
      };

      const entries: string[] = [];
      let entryCount = 0;

      for (const bid of orderBook.bids) {
        entries.push(
          `${FIXTag.MDEntryType}=0`,
          `${FIXTag.MDEntryPx}=${bid.price}`,
          `${FIXTag.MDEntrySize}=${bid.quantity}`
        );
        entryCount++;
      }

      for (const ask of orderBook.asks) {
        entries.push(
          `${FIXTag.MDEntryType}=1`,
          `${FIXTag.MDEntryPx}=${ask.price}`,
          `${FIXTag.MDEntrySize}=${ask.quantity}`
        );
        entryCount++;
      }

      if (marketData.lastPrice) {
        entries.push(
          `${FIXTag.MDEntryType}=2`,
          `${FIXTag.MDEntryPx}=${marketData.lastPrice}`
        );
        entryCount++;
      }

      response[FIXTag.NoMDEntries] = entryCount.toString();
      
      let tagOffset = 0;
      for (const entry of entries) {
        const [tag, value] = entry.split('=');
        response[parseInt(tag, 10)] = value;
      }

      return response;
    } catch (error) {
      return this.createBusinessReject(message, (error as Error).message);
    }
  }

  private createExecutionReport(result: any, session: FIXSession, clOrdID: string): FIXMessage {
    const { takerOrder, trades } = result;
    
    const execType = takerOrder.status === 'filled' 
      ? FIXExecType.FILL 
      : takerOrder.status === 'partially_filled'
        ? FIXExecType.PARTIAL_FILL
        : FIXExecType.NEW;

    const ordStatus = this.convertOrderStatus(takerOrder.status);
    const lastTrade = trades[trades.length - 1];

    const response: FIXMessage = {
      [FIXTag.BeginString]: 'FIX.4.4',
      [FIXTag.MsgType]: FIXMessageType.EXECUTION_REPORT,
      [FIXTag.SenderCompID]: session.senderCompID,
      [FIXTag.TargetCompID]: session.targetCompID,
      [FIXTag.MsgSeqNum]: session.outSeqNum++,
      [FIXTag.SendingTime]: FIXParser.getCurrentSendingTime(),
      [FIXTag.OrderID]: takerOrder.id,
      [FIXTag.ClOrdID]: clOrdID,
      [FIXTag.ExecID]: generateId(),
      [FIXTag.ExecType]: execType,
      [FIXTag.OrdStatus]: ordStatus,
      [FIXTag.Symbol]: takerOrder.symbol,
      [FIXTag.Side]: takerOrder.side === OrderSide.BUY ? FIXSide.BUY : FIXSide.SELL,
      [FIXTag.OrderQty]: takerOrder.quantity.toString(),
      [FIXTag.CumQty]: takerOrder.filledQuantity.toString(),
      [FIXTag.LeavesQty]: takerOrder.remainingQuantity.toString(),
      [FIXTag.AvgPx]: (takerOrder.filledQuantity > 0 
        ? (trades.reduce((sum: number, t: any) => sum + t.price * t.quantity, 0) / takerOrder.filledQuantity).toFixed(8)
        : '0')
    };

    if (lastTrade) {
      response[FIXTag.LastQty] = lastTrade.quantity.toString();
      response[FIXTag.LastPx] = lastTrade.price.toString();
    }

    return response;
  }

  private createReject(message: FIXMessage, reason: string): FIXMessage {
    const response: FIXMessage = {
      [FIXTag.BeginString]: message[FIXTag.BeginString] || 'FIX.4.4',
      [FIXTag.MsgType]: FIXMessageType.REJECT,
      [FIXTag.SenderCompID]: message[FIXTag.TargetCompID] || 'UNKNOWN',
      [FIXTag.TargetCompID]: message[FIXTag.SenderCompID] || 'UNKNOWN',
      [FIXTag.MsgSeqNum]: message[FIXTag.MsgSeqNum] || '1',
      [FIXTag.SendingTime]: FIXParser.getCurrentSendingTime(),
      [FIXTag.RefSeqNum]: message[FIXTag.MsgSeqNum] || '0',
      [FIXTag.Text]: reason
    };
    return response;
  }

  private createBusinessReject(message: FIXMessage, reason: string): FIXMessage {
    const response: FIXMessage = {
      [FIXTag.BeginString]: message[FIXTag.BeginString] || 'FIX.4.4',
      [FIXTag.MsgType]: FIXMessageType.BUSINESS_MESSAGE_REJECT,
      [FIXTag.SenderCompID]: message[FIXTag.TargetCompID] || 'UNKNOWN',
      [FIXTag.TargetCompID]: message[FIXTag.SenderCompID] || 'UNKNOWN',
      [FIXTag.MsgSeqNum]: message[FIXTag.MsgSeqNum] || '1',
      [FIXTag.SendingTime]: FIXParser.getCurrentSendingTime(),
      [FIXTag.RefMsgType]: message[FIXTag.MsgType] || 'D',
      [FIXTag.Text]: reason
    };
    return response;
  }

  private createOrderCancelReject(message: FIXMessage, session: FIXSession, reason: string): FIXMessage {
    const response: FIXMessage = {
      [FIXTag.BeginString]: 'FIX.4.4',
      [FIXTag.MsgType]: FIXMessageType.ORDER_CANCEL_REJECT,
      [FIXTag.SenderCompID]: session.senderCompID,
      [FIXTag.TargetCompID]: session.targetCompID,
      [FIXTag.MsgSeqNum]: session.outSeqNum++,
      [FIXTag.SendingTime]: FIXParser.getCurrentSendingTime(),
      [FIXTag.OrderID]: message[FIXTag.OrderID] || 'UNKNOWN',
      [FIXTag.ClOrdID]: message[FIXTag.ClOrdID] || 'UNKNOWN',
      [FIXTag.Text]: reason
    };
    return response;
  }

  private convertOrderType(fixOrdType: string): OrderType {
    switch (fixOrdType) {
      case FIXOrdType.MARKET:
        return OrderType.MARKET;
      case FIXOrdType.LIMIT:
        return OrderType.LIMIT;
      case FIXOrdType.STOP:
        return OrderType.STOP;
      case FIXOrdType.STOP_LIMIT:
        return OrderType.STOP_LIMIT;
      default:
        return OrderType.LIMIT;
    }
  }

  private convertTimeInForce(fixTIF?: string): TimeInForce {
    switch (fixTIF) {
      case FIXTimeInForce.DAY:
        return TimeInForce.GTC;
      case FIXTimeInForce.GOOD_TILL_CANCEL:
        return TimeInForce.GTC;
      case FIXTimeInForce.IMMEDIATE_OR_CANCEL:
        return TimeInForce.IOC;
      case FIXTimeInForce.FILL_OR_KILL:
        return TimeInForce.FOK;
      default:
        return TimeInForce.GTC;
    }
  }

  private convertOrderStatus(status: string): string {
    switch (status) {
      case 'open':
        return FIXOrdStatus.NEW;
      case 'partially_filled':
        return FIXOrdStatus.PARTIALLY_FILLED;
      case 'filled':
        return FIXOrdStatus.FILLED;
      case 'cancelled':
        return FIXOrdStatus.CANCELED;
      case 'rejected':
        return FIXOrdStatus.REJECTED;
      default:
        return FIXOrdStatus.NEW;
    }
  }

  serializeMessage(message: FIXMessage): string {
    return FIXParser.serialize(message);
  }

  parseMessage(data: string): FIXMessage {
    return FIXParser.parse(data);
  }
}
