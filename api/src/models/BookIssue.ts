import mongoose, { Schema, Document } from 'mongoose';

/**
 * A single book-issue / lending record. Org + branch scoped. A book can be
 * issued to either a student or a staff member. On return we capture the
 * condition (good / damaged / lost) plus any fine so the library can keep an
 * accurate stock and a full borrowing history per book and per borrower.
 */
export interface IBookIssue extends Document {
  bookId: mongoose.Types.ObjectId;
  bookTitle: string;
  bookAuthor?: string;
  isbn?: string;
  borrowerType: 'student' | 'staff';
  borrowerId: mongoose.Types.ObjectId;
  borrowerName: string;
  classId?: mongoose.Types.ObjectId | null;
  className?: string;
  section?: string;
  issueDate: Date;
  dueDate: Date;
  returnDate?: Date | null;
  status: 'issued' | 'returned' | 'lost';
  returnCondition?: 'good' | 'damaged' | 'lost' | null;
  fine: number;
  issuedBy?: string;
  receivedBy?: string;
  notes?: string;
  organizationId: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const BookIssueSchema = new Schema<IBookIssue>({
  bookId: { type: Schema.Types.ObjectId as any, ref: 'LibraryBook', required: true },
  bookTitle: { type: String, required: true, trim: true },
  bookAuthor: { type: String, trim: true },
  isbn: { type: String, trim: true },
  borrowerType: { type: String, enum: ['student', 'staff'], required: true },
  borrowerId: { type: Schema.Types.ObjectId as any, required: true },
  borrowerName: { type: String, required: true, trim: true },
  classId: { type: Schema.Types.ObjectId as any, ref: 'Class', default: null },
  className: { type: String, trim: true },
  section: { type: String, trim: true },
  issueDate: { type: Date, default: Date.now },
  dueDate: { type: Date, required: true },
  returnDate: { type: Date, default: null },
  status: { type: String, enum: ['issued', 'returned', 'lost'], default: 'issued' },
  returnCondition: { type: String, enum: ['good', 'damaged', 'lost', null], default: null },
  fine: { type: Number, default: 0, min: 0 },
  issuedBy: { type: String, trim: true },
  receivedBy: { type: String, trim: true },
  notes: { type: String, trim: true },
  organizationId: { type: Schema.Types.ObjectId as any, ref: 'Organization', required: true },
  branchId: { type: Schema.Types.ObjectId as any, ref: 'Branch', required: true }
}, { timestamps: true });

BookIssueSchema.index({ organizationId: 1, branchId: 1, status: 1 });
BookIssueSchema.index({ bookId: 1 });
BookIssueSchema.index({ borrowerId: 1, status: 1 });
BookIssueSchema.index({ organizationId: 1, branchId: 1, classId: 1 });

export const BookIssue = mongoose.model<IBookIssue>('BookIssue', BookIssueSchema);
