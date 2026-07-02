import mongoose, { Document, Schema } from 'mongoose';

export type MakerKind =
  | 'certificate'
  | 'idcard'
  | 'letter'
  | 'notice'
  | 'poster'
  | 'progress'
  | 'photoframe';

export const MAKER_KINDS: MakerKind[] = [
  'certificate',
  'idcard',
  'letter',
  'notice',
  'poster',
  'progress',
  'photoframe',
];

/**
 * Org-scoped saved custom theme for a Design Studio maker. `params` holds the
 * parameterized overrides applied on top of a built-in design template:
 * colours, fonts, border/frame style, element sizes and field visibility.
 */
export interface IMakerTheme extends Document {
  organizationId: mongoose.Types.ObjectId;
  maker: MakerKind;
  name: string;
  baseTemplate: string;
  params: Record<string, unknown>;
  createdBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const MakerThemeSchema = new Schema<IMakerTheme>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    maker: { type: String, enum: MAKER_KINDS, required: true },
    name: { type: String, required: true, trim: true },
    baseTemplate: { type: String, required: true, trim: true },
    params: { type: Schema.Types.Mixed, default: {} },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

MakerThemeSchema.index({ organizationId: 1, maker: 1 });

export const MakerTheme = mongoose.model<IMakerTheme>('MakerTheme', MakerThemeSchema);
