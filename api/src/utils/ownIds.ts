import { Types } from 'mongoose';
import { Staff } from '../models/Staff';
import { AuthenticatedRequest } from '../types';

/**
 * Ids that stand for the signed-in person: their login, plus their staff record. Allocations and
 * leave filed by an admin are saved under the staff record, matched by link or by email.
 */
export const ownIds = async (req: AuthenticatedRequest): Promise<Types.ObjectId[]> => {
  const user = req.user as any;
  const staff = await Staff.find({
    branchId: user.branchId,
    $or: [{ _id: user.staffId || null }, { email: user.email }]
  }).select('_id').lean();
  return [new Types.ObjectId(user._id), ...staff.map((s: any) => s._id)];
};
