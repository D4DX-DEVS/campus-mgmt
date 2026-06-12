import mongoose, { Document, Schema } from 'mongoose';

export interface ICounter extends Document {
  key: string;        // e.g. "REC:<branchId>:2026-27"
  sequence: number;
}

const CounterSchema = new Schema<ICounter>({
  key: { type: String, required: true, unique: true },
  sequence: { type: Number, required: true, default: 0 }
});

export const Counter = mongoose.model<ICounter>('Counter', CounterSchema);
