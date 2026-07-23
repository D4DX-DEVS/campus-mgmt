import mongoose, { Document, Schema } from 'mongoose';
import { MAKER_KINDS, type MakerKind } from './MakerTheme';

export type MakerProjectStatus = 'draft' | 'saved';

/**
 * A saved Design Studio project — the full editable state of one certificate /
 * ID card / letter / poster / etc. Org-scoped so the admin team shares a
 * library of recent work they can re-open and edit. `state` is the maker's own
 * serialized snapshot (all form fields, theme, brand overrides and on-canvas
 * element positions); the maker knows how to restore itself from it. A small
 * `thumbnail` data URL powers the recent-projects grid.
 */
export interface IMakerProject extends Document {
  organizationId: mongoose.Types.ObjectId;
  maker: MakerKind;
  name: string;
  status: MakerProjectStatus;
  state: Record<string, unknown>;
  thumbnail?: string;
  createdBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const MakerProjectSchema = new Schema<IMakerProject>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    maker: { type: String, enum: MAKER_KINDS, required: true },
    name: { type: String, required: true, trim: true, default: 'Untitled' },
    status: { type: String, enum: ['draft', 'saved'], required: true, default: 'draft' },
    state: { type: Schema.Types.Mixed, default: {} },
    thumbnail: { type: String },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

MakerProjectSchema.index({ organizationId: 1, maker: 1, updatedAt: -1 });

export const MakerProject = mongoose.model<IMakerProject>('MakerProject', MakerProjectSchema);
export { MAKER_KINDS };
export type { MakerKind };
