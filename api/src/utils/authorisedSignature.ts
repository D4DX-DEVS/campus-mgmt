import mongoose from 'mongoose';
import { Signatory } from '../models/Signatory';

/**
 * Fetch the org's "Authorised Signature" signatory image, if one is saved.
 * Used to stamp fee/income receipts and vouchers with a real signature image
 * instead of the blank signature line.
 */
export async function getAuthorisedSignatureUrl(
  organizationId: mongoose.Types.ObjectId | string | undefined | null
): Promise<string> {
  if (!organizationId) return '';
  const doc = await Signatory.findOne({ organizationId, category: 'authorised_signature' })
    .sort({ order: 1, name: 1 })
    .lean();
  return doc?.signatureUrl || '';
}
