import { FIXMessage, FIXTag } from './types';

const SOH = '\x01';

export class FIXParser {
  static parse(data: string): FIXMessage {
    const message: FIXMessage = {};
    const fields = data.split(SOH).filter(f => f.trim().length > 0);
    
    for (const field of fields) {
      const equalsIndex = field.indexOf('=');
      if (equalsIndex > 0) {
        const tag = parseInt(field.substring(0, equalsIndex), 10);
        const value = field.substring(equalsIndex + 1);
        message[tag] = value;
      }
    }
    
    return message;
  }

  static serialize(message: FIXMessage): string {
    const body: string[] = [];
    const headerTags = [
      FIXTag.BeginString,
      FIXTag.BodyLength,
      FIXTag.MsgType,
      FIXTag.SenderCompID,
      FIXTag.TargetCompID,
      FIXTag.MsgSeqNum,
      FIXTag.SendingTime
    ];

    const otherTags = Object.keys(message)
      .map(Number)
      .filter(tag => !headerTags.includes(tag) && tag !== FIXTag.CheckSum)
      .sort((a, b) => a - b);

    for (const tag of headerTags) {
      if (tag === FIXTag.BodyLength) continue;
      if (message[tag] !== undefined) {
        body.push(`${tag}=${message[tag]}`);
      }
    }

    for (const tag of otherTags) {
      body.push(`${tag}=${message[tag]}`);
    }

    const bodyString = body.join(SOH) + SOH;
    const bodyLength = Buffer.from(bodyString, 'ascii').length;

    const header = `${FIXTag.BeginString}=${message[FIXTag.BeginString]}${SOH}` +
                   `${FIXTag.BodyLength}=${bodyLength}${SOH}`;
    
    const fullMessage = header + bodyString;
    const checksum = this.calculateChecksum(fullMessage);
    
    return fullMessage + `${FIXTag.CheckSum}=${checksum}${SOH}`;
  }

  private static calculateChecksum(message: string): string {
    let sum = 0;
    for (let i = 0; i < message.length; i++) {
      sum += message.charCodeAt(i);
    }
    return (sum % 256).toString().padStart(3, '0');
  }

  static validateChecksum(message: FIXMessage, rawData: string): boolean {
    const receivedChecksum = message[FIXTag.CheckSum];
    if (!receivedChecksum) return false;

    const checksumIndex = rawData.lastIndexOf(`${FIXTag.CheckSum}=`);
    if (checksumIndex === -1) return false;

    const messageWithoutChecksum = rawData.substring(0, checksumIndex);
    const calculatedChecksum = this.calculateChecksum(messageWithoutChecksum);
    
    return receivedChecksum === calculatedChecksum;
  }

  static getCurrentSendingTime(): string {
    const now = new Date();
    return now.toISOString().replace(/[-:]/g, '').replace('T', '-').substring(0, 21);
  }

  static formatTimestamp(date: Date): string {
    return date.toISOString().replace(/[-:]/g, '').replace('T', '-').substring(0, 21);
  }
}
