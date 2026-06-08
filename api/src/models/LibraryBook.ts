import mongoose, { Schema, Document } from 'mongoose';

/**
 * Library book / title. Org + branch scoped. Tracks total / available /
 * damaged copies so issuing and returning can keep stock in sync.
 */
export interface ILibraryBook extends Document {
  title: string;
  author?: string;
  isbn?: string;
  category?: string;
  publisher?: string;
  edition?: string;
  year?: string;
  language?: string;
  shelf?: string;
  totalCopies: number;
  availableCopies: number;
  damagedCopies: number;
  lostCopies: number;
  price?: number;
  coverImageUrl?: string;
  notes?: string;
  organizationId: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const LibraryBookSchema = new Schema<ILibraryBook>({
  title: { type: String, required: true, trim: true },
  author: { type: String, trim: true },
  isbn: { type: String, trim: true },
  category: { type: String, trim: true },
  publisher: { type: String, trim: true },
  edition: { type: String, trim: true },
  year: { type: String, trim: true },
  language: { type: String, trim: true },
  shelf: { type: String, trim: true },
  totalCopies: { type: Number, default: 1, min: 0 },
  availableCopies: { type: Number, default: 1, min: 0 },
  damagedCopies: { type: Number, default: 0, min: 0 },
  lostCopies: { type: Number, default: 0, min: 0 },
  price: { type: Number, default: 0, min: 0 },
  coverImageUrl: { type: String, trim: true },
  notes: { type: String, trim: true },
  organizationId: { type: Schema.Types.ObjectId as any, ref: 'Organization', required: true },
  branchId: { type: Schema.Types.ObjectId as any, ref: 'Branch', required: true }
}, { timestamps: true });

LibraryBookSchema.index({ organizationId: 1, branchId: 1, category: 1 });
LibraryBookSchema.index({ organizationId: 1, branchId: 1, title: 1 });

export const LibraryBook = mongoose.model<ILibraryBook>('LibraryBook', LibraryBookSchema);
