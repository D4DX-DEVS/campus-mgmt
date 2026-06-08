import mongoose, { Schema, Document } from 'mongoose';

/**
 * A single message inside a Conversation. Org-scoped (mirrors the parent
 * conversation's org/branch for direct filtering). `readBy` records which
 * participants have seen it, enabling read receipts and unread counts.
 */
export interface IChatMessage extends Document {
  conversationId: mongoose.Types.ObjectId;
  senderId: mongoose.Types.ObjectId;
  senderName: string;
  senderRole?: string;
  text: string;
  readBy: mongoose.Types.ObjectId[];
  organizationId: mongoose.Types.ObjectId;
  branchId?: mongoose.Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const ChatMessageSchema = new Schema<IChatMessage>({
  conversationId: { type: Schema.Types.ObjectId as any, ref: 'Conversation', required: true },
  senderId: { type: Schema.Types.ObjectId as any, ref: 'User', required: true },
  senderName: { type: String, trim: true },
  senderRole: { type: String, trim: true },
  text: { type: String, required: true, trim: true },
  readBy: [{ type: Schema.Types.ObjectId as any, ref: 'User' }],
  organizationId: { type: Schema.Types.ObjectId as any, ref: 'Organization', required: true },
  branchId: { type: Schema.Types.ObjectId as any, ref: 'Branch', default: null }
}, { timestamps: true });

ChatMessageSchema.index({ conversationId: 1, createdAt: -1 });

export const ChatMessage = mongoose.model<IChatMessage>('ChatMessage', ChatMessageSchema);
