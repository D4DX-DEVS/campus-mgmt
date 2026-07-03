import mongoose, { Schema, Document } from 'mongoose';

/**
 * Log of outbound messages sent through the communication gateway
 * (email / WhatsApp / SMS). Org + branch scoped. One row per recipient send
 * attempt so delivery status can be tracked individually.
 */
export interface IMessageLog extends Document {
  channel: 'email' | 'whatsapp' | 'sms';
  to: string;
  recipientName?: string;
  subject?: string;
  body: string;
  status: 'queued' | 'sent' | 'failed';
  error?: string;
  providerMessageId?: string;
  templateKey?: string;
  studentId?: mongoose.Types.ObjectId;
  sentBy?: mongoose.Types.ObjectId;
  sentByName?: string;
  organizationId: mongoose.Types.ObjectId;
  branchId?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const MessageLogSchema = new Schema<IMessageLog>({
  channel: { type: String, enum: ['email', 'whatsapp', 'sms'], required: true },
  to: { type: String, required: true, trim: true },
  recipientName: { type: String, trim: true },
  subject: { type: String, trim: true },
  body: { type: String, required: true },
  status: { type: String, enum: ['queued', 'sent', 'failed'], default: 'queued' },
  error: { type: String, trim: true },
  providerMessageId: { type: String, trim: true },
  templateKey: { type: String, trim: true },
  studentId: { type: Schema.Types.ObjectId as any, ref: 'Student' },
  sentBy: { type: Schema.Types.ObjectId as any, ref: 'User' },
  sentByName: { type: String, trim: true },
  organizationId: { type: Schema.Types.ObjectId as any, ref: 'Organization', required: true },
  branchId: { type: Schema.Types.ObjectId as any, ref: 'Branch' }
}, { timestamps: true });

MessageLogSchema.index({ organizationId: 1, branchId: 1, createdAt: -1 });
MessageLogSchema.index({ channel: 1, status: 1 });

export const MessageLog = mongoose.model<IMessageLog>('MessageLog', MessageLogSchema);
