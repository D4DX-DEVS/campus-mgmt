import { Account } from '../models/Account';
import { AccountTransaction } from '../models/AccountTransaction';

type ReferenceType = 'fee_payment' | 'expense' | 'payroll' | 'adjustment';

interface Posting {
  referenceType: ReferenceType;
  /** The saved record this money belongs to */
  record: { _id: any; organizationId?: any; branchId?: any };
  /** credit = money in, debit = money out */
  transactionType: 'credit' | 'debit';
  amount: number;
  paymentMethod?: string;
  /** Used when the user picked an account; otherwise the branch's account for the payment method */
  accountId?: any;
  date: Date;
  referenceNo?: string;
  description: string;
  createdBy?: any;
}

const signed = (transactionType: string, amount: number) => (transactionType === 'debit' ? -amount : amount);

/**
 * Cash goes to the branch's cash account and everything else to its bank account. When the branch
 * has none, or several to choose from, the money is left unposted rather than guessed.
 */
const findAccountId = async ({ record, paymentMethod, accountId }: Posting, previousAccountId?: any) => {
  const accountType = !paymentMethod || paymentMethod === 'cash' ? 'cash' : 'bank';
  if (previousAccountId) {
    // An edited record stays in its account, even one closed since, unless it was moved
    const previous = await Account.findById(previousAccountId).select('accountType').lean();
    if (previous && (accountId ? String(accountId) === String(previousAccountId) : previous.accountType === accountType)) {
      return previous._id;
    }
  }
  const filter: any = { organizationId: record.organizationId, isActive: true };
  if (accountId) {
    return (await Account.findOne({ ...filter, _id: accountId }).select('_id').lean())?._id;
  }
  const accounts = await Account.find({
    ...filter,
    branchId: record.branchId,
    accountType
  }).select('_id').limit(2).lean();
  return accounts.length === 1 ? accounts[0]._id : undefined;
};

const removePosting = async (referenceType: ReferenceType, recordId: any) => {
  // Removing the transaction first means only one request can give the amount back
  const old = await AccountTransaction.findOneAndDelete({ referenceType, referenceId: recordId });
  if (!old) return null;
  await Account.updateOne({ _id: old.accountId }, { $inc: { currentBalance: -signed(old.transactionType, old.amount) } });
  return old;
};

const addPosting = async (posting: Posting, previousAccountId?: any) => {
  const { record, transactionType, amount } = posting;
  if (!(amount > 0)) return;
  const accountId = await findAccountId(posting, previousAccountId);
  if (!accountId) return;

  const change = signed(transactionType, amount);
  const account = await Account.findOneAndUpdate({ _id: accountId }, { $inc: { currentBalance: change } }, { new: true });
  if (!account) return;
  try {
    await AccountTransaction.create({
      transactionDate: posting.date,
      accountId,
      transactionType,
      amount,
      referenceType: posting.referenceType,
      referenceId: record._id,
      referenceNo: posting.referenceNo,
      description: posting.description,
      balanceBefore: account.currentBalance - change,
      balanceAfter: account.currentBalance,
      organizationId: record.organizationId,
      branchId: record.branchId,
      createdBy: posting.createdBy
    });
  } catch (error) {
    await Account.updateOne({ _id: accountId }, { $inc: { currentBalance: -change } });
    throw error;
  }
};

/** The record itself is already saved, so an account problem is logged instead of failing the request. */
const logged = async (referenceType: string, recordId: any, work: () => Promise<unknown>): Promise<void> => {
  try {
    await work();
  } catch (error) {
    console.error(`Account balance not updated for ${referenceType} ${recordId}:`, error);
  }
};

/** Move the account balance for a new record. */
export const postToAccount = (posting: Posting) =>
  logged(posting.referenceType, posting.record._id, () => addPosting(posting));

/** Give back what a cancelled or deleted record moved. Does nothing if it never moved a balance. */
export const reverseAccountPosting = (referenceType: ReferenceType, recordId: any) =>
  logged(referenceType, recordId, () => removePosting(referenceType, recordId));

/**
 * Bring the balance in line with an edited record. Records that never moved a balance (made before
 * balances were tracked) stay out of it.
 */
export const updateAccountPosting = (posting: Posting) =>
  logged(posting.referenceType, posting.record._id, async () => {
    const old = await removePosting(posting.referenceType, posting.record._id);
    if (old) await addPosting(posting, old.accountId);
  });
