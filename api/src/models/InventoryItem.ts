import mongoose, { Schema, Document } from 'mongoose';

/**
 * Inventory / asset item. Org + branch scoped. Covers consumables (with a
 * quantity) and fixed assets (condition / status). Category is a free-form
 * string to keep the module lightweight.
 */
export interface IInventoryItem extends Document {
  name: string;
  code?: string;
  category?: string;
  quantity: number;
  unit?: string;
  location?: string;
  condition: 'new' | 'good' | 'fair' | 'damaged';
  status: 'in_stock' | 'in_use' | 'maintenance' | 'disposed';
  purchaseDate?: Date | null;
  purchasePrice?: number;
  supplier?: string;
  assignedTo?: string;
  notes?: string;
  organizationId: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const InventoryItemSchema = new Schema<IInventoryItem>({
  name: { type: String, required: true, trim: true },
  code: { type: String, trim: true },
  category: { type: String, trim: true },
  quantity: { type: Number, default: 1, min: 0 },
  unit: { type: String, trim: true },
  location: { type: String, trim: true },
  condition: { type: String, enum: ['new', 'good', 'fair', 'damaged'], default: 'good' },
  status: { type: String, enum: ['in_stock', 'in_use', 'maintenance', 'disposed'], default: 'in_stock' },
  purchaseDate: { type: Date, default: null },
  purchasePrice: { type: Number, default: 0, min: 0 },
  supplier: { type: String, trim: true },
  assignedTo: { type: String, trim: true },
  notes: { type: String, trim: true },
  organizationId: { type: Schema.Types.ObjectId as any, ref: 'Organization', required: true },
  branchId: { type: Schema.Types.ObjectId as any, ref: 'Branch', required: true }
}, { timestamps: true });

InventoryItemSchema.index({ organizationId: 1, branchId: 1, category: 1 });

export const InventoryItem = mongoose.model<IInventoryItem>('InventoryItem', InventoryItemSchema);
