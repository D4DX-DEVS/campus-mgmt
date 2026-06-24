import mongoose, { Schema, Document } from 'mongoose';

/**
 * Internal chat conversation between app users (admins, teachers, staff,
 * parents, students). Org + branch scoped. Two kinds:
 *  - 'direct': exactly two participants; uniqueness enforced per org via
 *    `directKey` (sorted "userA:userB").
 *  - 'group':  a named conversation with many participants.
 *
 * Each participant carries a snapshot of name/role and their own `lastReadAt`
 * so unread state can be derived without scanning every message.
 */
export interface IConversationParticipant {
  userId: mongoose.Types.ObjectId;
  name: string;
  role: string;
  lastReadAt: Date;
}

export interface IConversationLastMessage {
  text: string;
  senderId?: mongoose.Types.ObjectId | null;
  senderName?: string;
  at?: Date | null;
}

export interface IConversation extends Document {
  type: 'direct' | 'group';
  title?: string;
  directKey?: string | null;
  participants: IConversationParticipant[];
  participantIds: mongoose.Types.ObjectId[];
  lastMessage?: IConversationLastMessage;
  lastMessageAt?: Date | null;
  createdBy?: mongoose.Types.ObjectId | null;
  organizationId: mongoose.Types.ObjectId;
  branchId?: mongoose.Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const ParticipantSchema = new Schema<IConversationParticipant>({
  userId: { type: Schema.Types.ObjectId as any, ref: 'User', required: true },
  name: { type: String, trim: true },
  role: { type: String, trim: true },
  lastReadAt: { type: Date, default: new Date(0) }
}, { _id: false });

const ConversationSchema = new Schema<IConversation>({
  type: { type: String, enum: ['direct', 'group'], default: 'direct' },
  title: { type: String, trim: true },
  directKey: { type: String, default: null },
  participants: { type: [ParticipantSchema], default: [] },
  participantIds: [{ type: Schema.Types.ObjectId as any, ref: 'User' }],
  lastMessage: {
    text: { type: String, trim: true, default: '' },
    senderId: { type: Schema.Types.ObjectId as any, ref: 'User', default: null },
    senderName: { type: String, trim: true, default: '' },
    at: { type: Date, default: null }
  },
  lastMessageAt: { type: Date, default: null },
  createdBy: { type: Schema.Types.ObjectId as any, ref: 'User', default: null },
  organizationId: { type: Schema.Types.ObjectId as any, ref: 'Organization', required: true },
  branchId: { type: Schema.Types.ObjectId as any, ref: 'Branch', default: null }
}, { timestamps: true });

ConversationSchema.index({ organizationId: 1, participantIds: 1, lastMessageAt: -1 });
ConversationSchema.index({ organizationId: 1, directKey: 1 }, { unique: true, sparse: true });

export const Conversation = mongoose.model<IConversation>('Conversation', ConversationSchema);
