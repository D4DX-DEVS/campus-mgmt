import { useState } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/contexts/AuthContext';
import { useBranchContext } from '@/contexts/BranchContext';
import { useAccountHistory, useAccounts, useDeleteAccount, useSaveAccount, type Account } from '@/hooks/useAccounts';
import { useBranches } from '@/hooks/useBranches';
import { useConfirmation } from '@/hooks/useConfirmation';
import { useCurrency } from '@/hooks/useCurrency';
import { useOrganizations } from '@/hooks/useOrganizations';
import { userHasAccess, type PermissionAction } from '@/utils/accessControl';
import { formatCurrencyAmount, currencyDecimals } from '@/utils/currency';
import { Edit, List, Loader2, Lock, LockOpen, Plus, Trash2, Wallet } from 'lucide-react';

const emptyForm = {
  accountName: '', accountType: 'cash' as Account['accountType'], branchId: '', openingBalance: '',
  accountNumber: '', bankName: '', branchName: '', ifscCode: '', description: '',
};

const BANK_FIELDS = [
  { key: 'accountNumber', label: 'Account Number *' },
  { key: 'bankName', label: 'Bank Name' },
  { key: 'branchName', label: 'Bank Branch' },
  { key: 'ifscCode', label: 'IFSC / Bank Code' },
] as const;

const Accounts = () => {
  const { user } = useAuth();
  const { selectedBranchId } = useBranchContext();
  const { currencyCode, formatCurrency } = useCurrency();
  const { confirm, ConfirmationComponent } = useConfirmation();
  const [form, setForm] = useState(emptyForm);
  const can = (action: PermissionAction) => userHasAccess(user, { module: 'accounting', action });

  // Platform and organization admins looking at every branch must say which one an account is for
  const needsBranch = !selectedBranchId && !user?.branchId;
  const { data: branchesResponse } = useBranches(needsBranch);
  const branches = branchesResponse?.data || [];

  // A platform admin sees every school: name the school, and show each account in its own currency
  const isPlatformAdmin = user?.role === 'platform_admin';
  const { data: organizationsResponse } = useOrganizations(isPlatformAdmin);
  const findBranch = (branchId?: string) => {
    const branch = branches.find((b) => b._id === branchId);
    return { branch, organization: organizationsResponse?.data.find((o) => o._id === branch?.organizationId) };
  };
  const branchLabel = (branchId?: string) => {
    const { branch, organization } = findBranch(branchId);
    return [branch?.name, organization?.name].filter(Boolean).join(' - ') || '-';
  };
  const currencyOf = (branchId?: string) => {
    const { branch, organization } = findBranch(branchId);
    return [branch, organization].find((x) => x?.currency);
  };
  const formatMoney = (amount: number, branchId?: string) => {
    const own = currencyOf(branchId);
    if (own) return formatCurrencyAmount(amount, own.currencySymbol || own.currency, currencyDecimals(own.currency));
    return isPlatformAdmin ? amount.toFixed(2) : formatCurrency(amount);
  };
  const formCurrency = currencyOf(form.branchId)?.currency || (isPlatformAdmin ? '' : currencyCode);

  const { data: accounts = [], isLoading, error, refetch } = useAccounts();
  const saveAccount = useSaveAccount();
  const deleteAccount = useDeleteAccount();

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Account | null>(null);
  const [viewing, setViewing] = useState<Account | null>(null);
  const [page, setPage] = useState(1);
  const { data: history, isLoading: historyLoading, error: historyError } = useAccountHistory(viewing?._id, page);

  const active = accounts.filter((a) => a.isActive);
  const hasSeveral = active.some((a) =>
    active.some((b) => b._id !== a._id && b.branchId === a.branchId && b.accountType === a.accountType));

  const openForm = (account: Account | null) => {
    setEditing(account);
    setForm(account
      ? {
          accountName: account.accountName, accountType: account.accountType, branchId: account.branchId || '',
          openingBalance: String(account.openingBalance), accountNumber: account.accountNumber || '',
          bankName: account.bankName || '', branchName: account.branchName || '', ifscCode: account.ifscCode || '',
          description: account.description || '',
        }
      : emptyForm);
    setFormOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const { accountType, branchId, openingBalance, accountNumber, bankName, branchName, ifscCode, ...rest } = form;
    saveAccount.mutate(
      {
        ...rest,
        ...(accountType === 'bank' && { accountNumber, bankName, branchName, ifscCode }),
        ...(editing
          ? { id: editing._id }
          : { accountType, openingBalance: Number(openingBalance) || 0, ...(needsBranch && { branchId }) }),
      },
      { onSuccess: () => setFormOpen(false) }
    );
  };

  const toggleActive = (account: Account) => {
    if (!account.isActive) return saveAccount.mutate({ id: account._id, isActive: true });
    confirm(
      {
        title: 'Close Account',
        description: `Close "${account.accountName}"? New payments will no longer change its balance. You can reopen it later.`,
        confirmText: 'Close account',
      },
      () => saveAccount.mutate({ id: account._id, isActive: false })
    );
  };

  const handleDelete = (account: Account) =>
    confirm(
      {
        title: 'Delete Account',
        description: `Delete "${account.accountName}"? This cannot be undone. An account that has transactions can only be closed.`,
        confirmText: 'Delete',
        variant: 'destructive',
      },
      () => deleteAccount.mutate(account._id)
    );

  return (
    <AppLayout>
      <div className="space-y-4">
        <PageHeader title="Accounts" subtitle="Cash and bank accounts, and what each one holds" icon={Wallet}>
          {can('create') && (
            <Button className="gap-2" onClick={() => openForm(null)}>
              <Plus className="w-4 h-4" /> Add Account
            </Button>
          )}
        </PageHeader>

        {hasSeveral && (
          <Alert>
            <AlertDescription>
              A branch has more than one open account of the same type. Payments cannot tell which one to use, so they do
              not change either balance. Keep one cash and one bank account open per branch.
            </AlertDescription>
          </Alert>
        )}

        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Account</TableHead>
                <TableHead>Type</TableHead>
                {needsBranch && <TableHead>Branch</TableHead>}
                <TableHead className="text-right">Opening Balance</TableHead>
                <TableHead className="text-right">Current Balance</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {accounts.map((account) => (
                <TableRow key={account._id}>
                  <TableCell>
                    <div className="font-medium">{account.accountName}</div>
                    <div className="text-xs text-muted-foreground">
                      {[account.bankName, account.accountNumber].filter(Boolean).join(' · ') || account.description}
                    </div>
                  </TableCell>
                  <TableCell className="capitalize">{account.accountType}</TableCell>
                  {needsBranch && <TableCell>{branchLabel(account.branchId)}</TableCell>}
                  <TableCell className="text-right whitespace-nowrap">{formatMoney(account.openingBalance, account.branchId)}</TableCell>
                  <TableCell className="text-right font-semibold whitespace-nowrap">{formatMoney(account.currentBalance, account.branchId)}</TableCell>
                  <TableCell>
                    <Badge variant={account.isActive ? 'default' : 'secondary'}>{account.isActive ? 'Open' : 'Closed'}</Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-1 justify-end">
                      <Button size="sm" variant="outline" title="View transactions" aria-label="View transactions"
                        onClick={() => { setPage(1); setViewing(account); }}>
                        <List className="w-4 h-4" />
                      </Button>
                      {can('update') && (
                        <>
                          <Button size="sm" variant="outline" title="Edit" aria-label="Edit" onClick={() => openForm(account)}>
                            <Edit className="w-4 h-4" />
                          </Button>
                          <Button size="sm" variant="outline" disabled={saveAccount.isPending}
                            title={account.isActive ? 'Close account' : 'Reopen account'}
                            aria-label={account.isActive ? 'Close account' : 'Reopen account'}
                            onClick={() => toggleActive(account)}>
                            {account.isActive ? <Lock className="w-4 h-4" /> : <LockOpen className="w-4 h-4" />}
                          </Button>
                        </>
                      )}
                      {can('delete') && (
                        <Button size="sm" variant="outline" title="Delete" aria-label="Delete" disabled={deleteAccount.isPending}
                          onClick={() => handleDelete(account)}>
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {(isLoading || error || accounts.length === 0) && (
            <div className="py-12 text-center text-muted-foreground">
              {isLoading ? <Loader2 className="w-6 h-6 animate-spin mx-auto" /> : error ? (
                <>
                  <p className="text-destructive mb-3">Failed to load accounts</p>
                  <Button variant="outline" onClick={() => refetch()}>Retry</Button>
                </>
              ) : 'No accounts yet'}
            </div>
          )}
        </Card>
      </div>

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit Account' : 'Add Account'}</DialogTitle>
            <DialogDescription>
              {editing
                ? 'The type and opening balance cannot be changed.'
                : 'Cash payments go to the cash account; all other payments go to the bank account.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="accountName">Account Name *</Label>
              <Input id="accountName" value={form.accountName} required
                onChange={(e) => setForm({ ...form, accountName: e.target.value })} />
            </div>
            {!editing && (
              <>
                {needsBranch && (
                  <div className="space-y-2">
                    <Label>Branch *</Label>
                    <Select value={form.branchId} onValueChange={(branchId) => setForm({ ...form, branchId })}>
                      <SelectTrigger aria-label="Branch"><SelectValue placeholder="Choose a branch" /></SelectTrigger>
                      <SelectContent>
                        {branches.map((b) => <SelectItem key={b._id} value={b._id}>{branchLabel(b._id)}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                )}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Type *</Label>
                    <Select value={form.accountType}
                      onValueChange={(accountType: Account['accountType']) => setForm({ ...form, accountType })}>
                      <SelectTrigger aria-label="Type"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="cash">Cash</SelectItem>
                        <SelectItem value="bank">Bank</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="openingBalance">Opening Balance{formCurrency && ` (${formCurrency})`}</Label>
                    <Input id="openingBalance" type="number" min="0" step="any" placeholder="0" value={form.openingBalance}
                      onChange={(e) => setForm({ ...form, openingBalance: e.target.value })} />
                  </div>
                </div>
              </>
            )}
            {form.accountType === 'bank' && (
              <div className="grid gap-4 sm:grid-cols-2">
                {BANK_FIELDS.map(({ key, label }) => (
                  <div key={key} className="space-y-2">
                    <Label htmlFor={key}>{label}</Label>
                    <Input id={key} value={form[key]} required={key === 'accountNumber'}
                      onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
                  </div>
                ))}
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="description">Description</Label>
              <Textarea id="description" rows={2} value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={saveAccount.isPending || (!editing && needsBranch && !form.branchId)}>
                {saveAccount.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                {editing ? 'Save' : 'Add Account'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!viewing} onOpenChange={(open) => !open && setViewing(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{viewing?.accountName}</DialogTitle>
            <DialogDescription>Current balance {formatMoney(viewing?.currentBalance || 0, viewing?.branchId)}</DialogDescription>
          </DialogHeader>
          {historyLoading ? <Loader2 className="w-6 h-6 animate-spin mx-auto my-8" /> : historyError ? (
            <p className="py-8 text-center text-destructive">Failed to load transactions</p>
          ) : !history?.transactions.length ? (
            <p className="py-8 text-center text-muted-foreground">No transactions yet</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead className="text-right">In</TableHead>
                  <TableHead className="text-right">Out</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {history.transactions.map((t) => (
                  <TableRow key={t._id}>
                    <TableCell className="whitespace-nowrap">{new Date(t.transactionDate).toLocaleDateString()}</TableCell>
                    <TableCell>
                      {t.description}
                      {t.referenceNo && <div className="text-xs text-muted-foreground">{t.referenceNo}</div>}
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">{t.transactionType === 'credit' && formatMoney(t.amount, viewing?.branchId)}</TableCell>
                    <TableCell className="text-right whitespace-nowrap">{t.transactionType === 'debit' && formatMoney(t.amount, viewing?.branchId)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          {!!history && history.pages > 1 && (
            <div className="flex items-center justify-end gap-2 text-sm">
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
              Page {page} of {history.pages}
              <Button size="sm" variant="outline" disabled={page >= history.pages} onClick={() => setPage(page + 1)}>Next</Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
      <ConfirmationComponent />
    </AppLayout>
  );
};

export default Accounts;
