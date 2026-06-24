import mongoose, { Schema, Document } from 'mongoose';

/**
 * Academic calendar entry — holidays, events, exams, meetings, activities.
 * Org + branch scoped. Rendered in the admin calendar and surfaced to the
 * chosen audience.
 */
export interface ICalendarEvent extends Document {
  title: string;
  description?: string;
  type: 'holiday' | 'event' | 'exam' | 'meeting' | 'activity' | 'other';
  startDate: Date;
  endDate?: Date | null;
  allDay: boolean;
  audience: 'all' | 'staff' | 'students' | 'parents';
  location?: string;
  color?: string;
  isHoliday: boolean;
  organizationId: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  createdBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

const CalendarEventSchema = new Schema<ICalendarEvent>({
  title: { type: String, required: true, trim: true },
  description: { type: String, trim: true },
  type: {
    type: String,
    enum: ['holiday', 'event', 'exam', 'meeting', 'activity', 'other'],
    default: 'event'
  },
  startDate: { type: Date, required: true },
  endDate: { type: Date, default: null },
  allDay: { type: Boolean, default: true },
  audience: {
    type: String,
    enum: ['all', 'staff', 'students', 'parents'],
    default: 'all'
  },
  location: { type: String, trim: true },
  color: { type: String, trim: true },
  isHoliday: { type: Boolean, default: false },
  organizationId: { type: Schema.Types.ObjectId as any, ref: 'Organization', required: true },
  branchId: { type: Schema.Types.ObjectId as any, ref: 'Branch', required: true },
  createdBy: { type: String, trim: true }
}, { timestamps: true });

CalendarEventSchema.index({ organizationId: 1, branchId: 1, startDate: 1 });

export const CalendarEvent = mongoose.model<ICalendarEvent>('CalendarEvent', CalendarEventSchema);
