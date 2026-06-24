import mongoose, { Schema, Document } from 'mongoose';

/**
 * Public website contact-form submission (lead), org-scoped.
 * Maps to the same `contactmessages` collection as
 * api/src/models/ContactMessage.ts.
 */
export interface ISharedContactMessage extends Document {
  organizationId: mongoose.Types.ObjectId;
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  read: boolean;
}

const ContactMessageSchema = new Schema<ISharedContactMessage>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, trim: true, lowercase: true, default: '' },
    phone: { type: String, trim: true, default: '' },
    subject: { type: String, trim: true, default: '' },
    message: { type: String, required: true, trim: true },
    read: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'contactmessages', strict: false }
);

export const ContactMessage =
  (mongoose.models.ContactMessage as mongoose.Model<ISharedContactMessage>) ||
  mongoose.model<ISharedContactMessage>('ContactMessage', ContactMessageSchema);
