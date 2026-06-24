import mongoose, { Schema, Document } from 'mongoose';

/**
 * Host -> Organization mapping. Maps to the same `domainmappings` collection
 * as api/src/models/DomainMapping.ts. Used by web/ SSR to resolve the
 * incoming Host header to an organization.
 */
export interface ISharedDomainMapping extends Document {
  domain: string;
  domainType: 'subdomain' | 'custom';
  organizationId: mongoose.Types.ObjectId;
  isPrimary: boolean;
  sslStatus: 'pending' | 'active' | 'error';
  status: 'active' | 'inactive' | 'pending_verification';
}

const DomainMappingSchema = new Schema<ISharedDomainMapping>(
  {
    domain: { type: String, required: true, unique: true, lowercase: true, trim: true },
    domainType: { type: String, enum: ['subdomain', 'custom'], required: true },
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    isPrimary: { type: Boolean, default: false },
    sslStatus: { type: String, enum: ['pending', 'active', 'error'], default: 'pending' },
    status: { type: String, enum: ['active', 'inactive', 'pending_verification'], default: 'active' },
  },
  { timestamps: true, collection: 'domainmappings', strict: false }
);

export const DomainMapping =
  (mongoose.models.DomainMapping as mongoose.Model<ISharedDomainMapping>) ||
  mongoose.model<ISharedDomainMapping>('DomainMapping', DomainMappingSchema);
