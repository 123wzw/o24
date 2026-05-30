export enum FIXMessageType {
  HEARTBEAT = '0',
  TEST_REQUEST = '1',
  RESEND_REQUEST = '2',
  REJECT = '3',
  SEQUENCE_RESET = '4',
  LOGOUT = '5',
  LOGON = 'A',
  NEW_ORDER_SINGLE = 'D',
  EXECUTION_REPORT = '8',
  ORDER_CANCEL_REQUEST = 'F',
  ORDER_CANCEL_REPLACE_REQUEST = 'G',
  ORDER_CANCEL_REJECT = '9',
  MARKET_DATA_REQUEST = 'V',
  MARKET_DATA_SNAPSHOT_FULL_REFRESH = 'W',
  MARKET_DATA_INCREMENTAL_REFRESH = 'X',
  BUSINESS_MESSAGE_REJECT = 'j',
  TRADE_CAPTURE_REPORT = 'AE',
  TRADE_CAPTURE_REPORT_REQUEST = 'AD'
}

export enum FIXTag {
  BeginString = 8,
  BodyLength = 9,
  MsgType = 35,
  SenderCompID = 49,
  TargetCompID = 56,
  MsgSeqNum = 34,
  SendingTime = 52,
  CheckSum = 10,
  ClOrdID = 11,
  Symbol = 55,
  Side = 54,
  OrderQty = 38,
  OrdType = 40,
  Price = 44,
  TimeInForce = 59,
  OrderID = 37,
  ExecID = 17,
  ExecType = 150,
  OrdStatus = 39,
  LastQty = 32,
  LastPx = 31,
  LeavesQty = 151,
  CumQty = 14,
  AvgPx = 6,
  Account = 1,
  Text = 58,
  EncryptMethod = 98,
  HeartBtInt = 108,
  TestReqID = 112,
  RefSeqNum = 45,
  RefMsgType = 372,
  SessionRejectReason = 373,
  BeginSeqNo = 7,
  EndSeqNo = 16,
  NewSeqNo = 36,
  GapFillFlag = 123,
  MDReqID = 262,
  SubscriptionRequestType = 263,
  MarketDepth = 264,
  MDUpdateType = 265,
  NoMDEntryTypes = 267,
  MDEntryType = 269,
  NoRelatedSym = 146,
  NoMDEntries = 268,
  MDEntryPx = 270,
  MDEntrySize = 271,
  MDUpdateAction = 279,
  TradeReportID = 571,
  SecondaryTradeReportID = 818,
  TradeDate = 75,
  TransactTime = 60,
  QtyType = 854,
  LastSpotRate = 194,
  TradeReportType = 856,
  TrdType = 828,
  TrdSubType = 829,
  TradeLegRefID = 824,
  TrdMatchID = 880,
  ExecPriceType = 408,
  ExecRestatementReason = 378,
  PreviouslyReported = 570,
  PriceType = 423,
  SettlDate = 64,
  MatchType = 574,
  OrderCapacity = 528,
  CustOrderCapacity = 582,
  LastMkt = 30,
  TradeInputSource = 578,
  TradeInputDevice = 579,
  NoSides = 552,
  OrderID2 = 198,
  ClOrdID2 = 526,
  SecondaryClOrdID = 526
}

export enum FIXSide {
  BUY = '1',
  SELL = '2',
  BUY_MINUS = '3',
  SELL_PLUS = '4',
  SELL_SHORT = '5',
  SELL_SHORT_EXEMPT = '6'
}

export enum FIXOrdType {
  MARKET = '1',
  LIMIT = '2',
  STOP = '3',
  STOP_LIMIT = '4',
  MARKET_ON_CLOSE = '5',
  WITH_OR_WITHOUT = '6',
  LIMIT_OR_BETTER = '7',
  LIMIT_WITH_OR_WITHOUT = '8',
  ON_BASIS = '9',
  ON_CLOSE = 'A',
  LIMIT_ON_CLOSE = 'B',
  FOREX_MARKET = 'C'
}

export enum FIXTimeInForce {
  DAY = '0',
  GOOD_TILL_CANCEL = '1',
  AT_THE_OPENING = '2',
  IMMEDIATE_OR_CANCEL = '3',
  FILL_OR_KILL = '4',
  GOOD_TILL_CROSSING = '5',
  GOOD_TILL_DATE = '6'
}

export enum FIXOrdStatus {
  NEW = '0',
  PARTIALLY_FILLED = '1',
  FILLED = '2',
  DONE_FOR_DAY = '3',
  CANCELED = '4',
  REPLACED = '5',
  PENDING_CANCEL = '6',
  STOPPED = '7',
  REJECTED = '8',
  SUSPENDED = '9',
  PENDING_NEW = 'A',
  CALCULATED = 'B',
  EXPIRED = 'C',
  ACCEPTED_FOR_BIDDING = 'D',
  PENDING_REPLACE = 'E'
}

export enum FIXExecType {
  NEW = '0',
  PARTIAL_FILL = '1',
  FILL = '2',
  DONE_FOR_DAY = '3',
  CANCELED = '4',
  REPLACE = '5',
  PENDING_CANCEL = '6',
  STOPPED = '7',
  REJECTED = '8',
  SUSPENDED = '9',
  PENDING_NEW = 'A',
  CALCULATED = 'B',
  EXPIRED = 'C',
  RESTATED = 'D',
  PENDING_REPLACE = 'E',
  TRADE = 'F',
  TRADE_CORRECT = 'G',
  TRADE_CANCEL = 'H',
  ORDER_STATUS = 'I'
}

export interface FIXMessage {
  [key: number]: string;
}

export interface FIXSession {
  senderCompID: string;
  targetCompID: string;
  inSeqNum: number;
  outSeqNum: number;
  connected: boolean;
  loggedOn: boolean;
  heartbeatInterval: number;
  lastSentTime: number;
  lastReceivedTime: number;
}

export interface FIXOrder {
  clOrdID: string;
  symbol: string;
  side: FIXSide;
  orderQty: number;
  ordType: FIXOrdType;
  price?: number;
  timeInForce?: FIXTimeInForce;
  account?: string;
  stopPx?: number;
}
