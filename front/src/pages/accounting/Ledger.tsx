import { useState, useEffect } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { DatePicker } from '@/components/ui/date-picker';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useCurrency } from '@/hooks/useCurrency';
import { useLedger, useAccountTransactions } from '@/hooks/useAccounting';
import { Download, Printer, BookOpen, TrendingUp, TrendingDown, Wallet, Building2 } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { exportToCSV, exportToExcel, formatters } from '@/utils/exportUtils';
import { openPrintWindow, escapeHtml } from '@/utils/print';
import { receiptService } from '@/services/receiptService';
import { format } from 'date-fns';
import { accountingService } from '@/services/accountingService';
import type { LedgerAccount } from '@/services/accountingService';

export const Ledger = () => {
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [accountType, setAccountType] = useState<'all' | 'fees' | 'expenses' | 'payroll'>('all');
  const [paymentMethod, setPaymentMethod] = useState<'all' | 'cash' | 'bank'>('all');
  const [page, setPage] = useState(1);
  const [limit] = useState(10);
  const [selectedAccount, setSelectedAccount] = useState<LedgerAccount | null>(null);
  const [logoUrl, setLogoUrl] = useState<string>('');
  const [organizationName, setOrganizationName] = useState<string>('');
  const { currencyCode, formatCurrency } = useCurrency();

  const { data: response, isLoading, error } = useLedger({
    accountType,
    startDate: startDate || undefined,
    endDate: endDate || undefined,
    page,
    limit,
  });

  const { data: accountTxnResponse, isLoading: isLoadingTxns } = useAccountTransactions(
    selectedAccount
      ? { accountName: selectedAccount.accountName, startDate: startDate || undefined, endDate: endDate || undefined }
      : null
  );

  useEffect(() => {
    const fetchConfig = async () => {
      try {
        const configRes = await receiptService.getCurrentReceiptConfig();
        setLogoUrl(configRes.data.logo || '');
        setOrganizationName(configRes.data.schoolName || '');
      } catch (err) {
        console.error('Failed to fetch receipt config:', err);
      }
    };
    fetchConfig();
  }, []);

  const data = response?.data;
  const accounts = data?.accounts || [];
  const pagination = data?.pagination;
  const trialBalance = data?.trialBalance;
  const paymentMethodBreakdown: { _id: string; totalAmount: number; count: number }[] = data?.paymentMethodBreakdown || [];
  const expensePaymentMethodBreakdown: { _id: string; totalAmount: number; count: number }[] = data?.expensePaymentMethodBreakdown || [];

  // Helper to get total for a payment method from breakdown data
  const getIncomeByMethod = (method: string) =>
    paymentMethodBreakdown.find((b) => b._id === method)?.totalAmount || 0;
  const getExpenseByMethod = (method: string) =>
    expensePaymentMethodBreakdown.find((b) => b._id === method)?.totalAmount || 0;

  const filteredAccounts = accounts;

  const fetchAllAccountsForExport = async () => {
    const all = await accountingService.getLedger({
      accountType,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      page: 1,
      limit: 10000,
    });
    return all?.data?.accounts || [];
  };

  const handleExportCSV = async () => {
    const exportColumns = [
      { key: 'accountName', label: 'Account Name' },
      { key: 'accountType', label: 'Type', formatter: formatters.capitalize },
      { key: 'balance', label: `Balance (${currencyCode})`, formatter: formatCurrency },
      { key: 'transactionCount', label: 'Transactions' },
    ];

    exportToCSV({
      data: await fetchAllAccountsForExport(),
      columns: exportColumns,
      filename: `ledger_${format(new Date(), 'yyyy-MM-dd')}.csv`,
    });
  };

  const handleExportExcel = async () => {
    const exportColumns = [
      { key: 'accountName', label: 'Account Name' },
      { key: 'accountType', label: 'Type', formatter: formatters.capitalize },
      { key: 'balance', label: `Balance (${currencyCode})`, formatter: formatCurrency },
      { key: 'transactionCount', label: 'Transactions' },
    ];

    exportToExcel({
      data: await fetchAllAccountsForExport(),
      columns: exportColumns,
      filename: `ledger_${format(new Date(), 'yyyy-MM-dd')}.xlsx`,
      sheetName: 'Ledger',
    });
  };

  const handlePrint = () => {
    const trialBalanceHtml = trialBalance
      ? `
        <div class="trial-balance">
          <h3>Trial Balance</h3>
          <div class="trial-balance-row">
            <span>Total Credit (Income):</span>
            <span class="income">${escapeHtml(formatCurrency(trialBalance.totalCredit))}</span>
          </div>
          <div class="trial-balance-row">
            <span>Total Debit (Expense):</span>
            <span class="expense">${escapeHtml(formatCurrency(trialBalance.totalDebit))}</span>
          </div>
          <div class="trial-balance-row" style="border-top: 2px solid #333; font-weight: bold;">
            <span>Difference:</span>
            <span style="color: ${trialBalance.difference >= 0 ? '#16a34a' : '#dc2626'}">
              ${escapeHtml(formatCurrency(trialBalance.difference))}
            </span>
          </div>
        </div>
      `
      : '';

    openPrintWindow({
      title: 'Ledger Report',
      logoUrl,
      organizationName,
      subtitleLines: [
        `Account Type: ${accountType === 'all' ? 'All Accounts' : accountType.charAt(0).toUpperCase() + accountType.slice(1)}`,
        startDate && endDate
          ? `Period: ${format(new Date(startDate), 'dd MMM yyyy')} to ${format(new Date(endDate), 'dd MMM yyyy')}`
          : 'All Time',
      ],
      extraCss: `
        .trial-balance { margin: 20px 0; padding: 15px; background: #f5f5f5; border-radius: 8px; }
        .trial-balance h3 { margin: 0 0 10px 0; }
        .trial-balance-row { display: flex; justify-content: space-between; padding: 5px 0; border-bottom: 1px solid #ddd; }
      `,
      bodyHtml: `
        ${trialBalanceHtml}
        <table>
          <thead>
            <tr>
              <th>Account Name</th>
              <th>Type</th>
              <th>Balance</th>
              <th>Transactions</th>
            </tr>
          </thead>
          <tbody>
            ${accounts
              .map(
                (acc) => `
              <tr>
                <td>${escapeHtml(acc.accountName)}</td>
                <td><span class="${escapeHtml(acc.accountType)}">${escapeHtml(acc.accountType.toUpperCase())}</span></td>
                <td class="${escapeHtml(acc.accountType)}">${escapeHtml(formatCurrency(acc.balance))}</td>
                <td>${escapeHtml(acc.transactionCount)}</td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      `,
      footerLines: [`Total Accounts: ${accounts.length}`],
    });
  };

  return (
    <AppLayout>
      <div className="space-y-4">
        {/* Header */}
        <PageHeader title="Ledger" subtitle="Account-wise financial summary" icon={BookOpen}>
          <Button variant="outline" size="sm" onClick={handlePrint}>
            <Printer className="w-4 h-4 mr-2" />
            Print
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportCSV}>
            <Download className="w-4 h-4 mr-2" />
            CSV
          </Button>
        </PageHeader>

        {/* Trial Balance & Payment Method Summary */}
        <div className="grid gap-3 md:grid-cols-2">
          {trialBalance && (
            <Card>
              <CardHeader className="p-3 pb-0">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <BookOpen className="w-4 h-4" />
                  Trial Balance
                </CardTitle>
              </CardHeader>
              <CardContent className="p-3">
                <div className="space-y-2">
                  <div className="flex justify-between items-center pb-1.5 border-b">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <TrendingUp className="w-3.5 h-3.5" />
                      Total Credit (Income)
                    </div>
                    <div className="text-base font-bold text-green-600">
                      {formatCurrency(trialBalance.totalCredit)}
                    </div>
                  </div>
                  <div className="flex justify-between items-center pb-1.5 border-b">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <TrendingDown className="w-3.5 h-3.5" />
                      Total Debit (Expense)
                    </div>
                    <div className="text-base font-bold text-red-600">
                      {formatCurrency(trialBalance.totalDebit)}
                    </div>
                  </div>
                  <div className="flex justify-between items-center pt-1">
                    <div className="text-xs font-medium">Net Balance</div>
                    <div
                      className={`text-base font-bold ${
                        trialBalance.difference >= 0 ? 'text-green-600' : 'text-red-600'
                      }`}
                    >
                      {formatCurrency(trialBalance.difference)}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Payment Method Summary */}
          <Card>
            <CardHeader className="p-3 pb-0">
              <CardTitle className="text-sm">Payment Method Summary</CardTitle>
            </CardHeader>
            <CardContent className="p-3">
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label htmlFor="accountType" className="text-xs">Account Type</Label>
                  <Select value={accountType} onValueChange={(value: any) => setAccountType(value)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Accounts</SelectItem>
                      <SelectItem value="fees">Fee Income</SelectItem>
                      <SelectItem value="expenses">Expenses</SelectItem>
                      <SelectItem value="payroll">Payroll</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="paymentMethod" className="text-xs">Payment Method</Label>
                  <Select value={paymentMethod} onValueChange={(value: any) => setPaymentMethod(value)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Methods</SelectItem>
                      <SelectItem value="cash">Cash Only</SelectItem>
                      <SelectItem value="bank">Bank Only</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <Tabs defaultValue="cash" className="mt-3">
                <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="cash">Cash</TabsTrigger>
                  <TabsTrigger value="bank">Bank</TabsTrigger>
                </TabsList>
                <TabsContent value="cash" className="space-y-1.5 mt-2">
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-muted-foreground">Cash Income</span>
                    <span className="font-semibold text-green-600">
                      {formatCurrency(getIncomeByMethod('cash'))}
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-muted-foreground">Cash Expenses</span>
                    <span className="font-semibold text-red-600">
                      {formatCurrency(getExpenseByMethod('cash'))}
                    </span>
                  </div>
                  <div className="flex justify-between items-center pt-1.5 border-t text-sm font-bold">
                    <span>Cash Balance</span>
                    <span className={getIncomeByMethod('cash') - getExpenseByMethod('cash') >= 0 ? 'text-green-600' : 'text-red-600'}>
                      {formatCurrency(getIncomeByMethod('cash') - getExpenseByMethod('cash'))}
                    </span>
                  </div>
                </TabsContent>
                <TabsContent value="bank" className="space-y-1.5 mt-2">
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-muted-foreground">Bank Income</span>
                    <span className="font-semibold text-green-600">
                      {formatCurrency(getIncomeByMethod('bank'))}
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-muted-foreground">Bank Expenses</span>
                    <span className="font-semibold text-red-600">
                      {formatCurrency(getExpenseByMethod('bank'))}
                    </span>
                  </div>
                  <div className="flex justify-between items-center pt-1.5 border-t text-sm font-bold">
                    <span>Bank Balance</span>
                    <span className={getIncomeByMethod('bank') - getExpenseByMethod('bank') >= 0 ? 'text-green-600' : 'text-red-600'}>
                      {formatCurrency(getIncomeByMethod('bank') - getExpenseByMethod('bank'))}
                    </span>
                  </div>
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>
        </div>

        {/* Filters */}
        <Card>
          <CardContent className="grid gap-3 p-3 md:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="accountType" className="text-xs">Account Type</Label>
              <Select value={accountType} onValueChange={(value: any) => setAccountType(value)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Accounts</SelectItem>
                  <SelectItem value="fees">Fee Income</SelectItem>
                  <SelectItem value="expenses">Expenses</SelectItem>
                  <SelectItem value="payroll">Payroll</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Start Date (Optional)</Label>
              <DatePicker
                value={startDate}
                onChange={setStartDate}
                placeholder="Select start date"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">End Date (Optional)</Label>
              <DatePicker
                value={endDate}
                onChange={setEndDate}
                placeholder="Select end date"
              />
            </div>
          </CardContent>
        </Card>

        {/* Accounts Table */}
        <Card>
          <CardHeader className="p-3 pb-0">
            <CardTitle className="text-sm">Ledger Accounts</CardTitle>
          </CardHeader>
          <CardContent className="p-3">
            {isLoading ? (
              <div className="text-center py-8">Loading...</div>
            ) : error ? (
              <div className="text-center py-8 text-red-600">Error loading ledger accounts</div>
            ) : accounts.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">No accounts found</div>
            ) : (
              <>
                <div className="rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="h-8 text-xs">Account Name</TableHead>
                        <TableHead className="h-8 text-xs">Type</TableHead>
                        <TableHead className="h-8 text-xs">Balance</TableHead>
                        <TableHead className="h-8 text-xs">Transactions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {accounts.map((account, index) => (
                        <TableRow
                          key={index}
                          className="cursor-pointer hover:bg-muted/60"
                          onClick={() => setSelectedAccount(account)}
                        >
                          <TableCell className="py-1.5 text-sm font-medium">{account.accountName}</TableCell>
                          <TableCell className="py-1.5">
                            <Badge
                              variant={account.accountType === 'income' ? 'default' : 'destructive'}
                            >
                              {account.accountType}
                            </Badge>
                          </TableCell>
                          <TableCell
                            className={`py-1.5 text-sm font-semibold ${
                              account.accountType === 'income' ? 'text-green-600' : 'text-red-600'
                            }`}
                          >
                            {formatCurrency(account.balance)}
                          </TableCell>
                          <TableCell className="py-1.5 text-sm">{account.transactionCount}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                {/* Pagination */}
                {pagination && pagination.totalPages > 1 && (
                  <div className="flex items-center justify-between mt-3">
                    <div className="text-xs text-muted-foreground">
                      Showing {(pagination.currentPage - 1) * pagination.itemsPerPage + 1} to{' '}
                      {Math.min(pagination.currentPage * pagination.itemsPerPage, pagination.totalItems)}{' '}
                      of {pagination.totalItems} accounts
                    </div>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setPage(page - 1)}
                        disabled={page === 1}
                      >
                        Previous
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setPage(page + 1)}
                        disabled={page === pagination.totalPages}
                      >
                        Next
                      </Button>
                    </div>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Account Transactions Dialog */}
      <Dialog open={!!selectedAccount} onOpenChange={(open) => !open && setSelectedAccount(null)}>
        <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {selectedAccount?.accountName}
              {selectedAccount && (
                <Badge variant={selectedAccount.accountType === 'income' ? 'default' : 'destructive'}>
                  {selectedAccount.accountType}
                </Badge>
              )}
            </DialogTitle>
            {selectedAccount && (
              <p className="text-sm text-muted-foreground">
                Balance: <span className={`font-bold ${selectedAccount.accountType === 'income' ? 'text-green-600' : 'text-red-600'}`}>{formatCurrency(selectedAccount.balance)}</span>
                {' · '}{selectedAccount.transactionCount} transaction{selectedAccount.transactionCount !== 1 ? 's' : ''}
              </p>
            )}
          </DialogHeader>
          {isLoadingTxns ? (
            <div className="text-center py-8">Loading transactions...</div>
          ) : accountTxnResponse?.data?.transactions?.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">No transactions found</div>
          ) : (
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead>Payment Method</TableHead>
                    <TableHead>Reference</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {accountTxnResponse?.data?.transactions?.map((txn) => (
                    <TableRow key={txn._id}>
                      <TableCell className="whitespace-nowrap">{format(new Date(txn.date), 'dd MMM yyyy')}</TableCell>
                      <TableCell>
                        <div>
                          <p className="font-medium text-sm">{txn.description}</p>
                          {txn.studentName && <p className="text-xs text-muted-foreground">Student: {txn.studentName}{txn.className ? ` · ${txn.className}` : ''}</p>}
                          {txn.staffName && <p className="text-xs text-muted-foreground">Staff: {txn.staffName}{txn.month ? ` · ${txn.month} ${txn.year}` : ''}</p>}
                          {txn.approvedBy && <p className="text-xs text-muted-foreground">Approved by: {txn.approvedBy}</p>}
                          {txn.remarks && <p className="text-xs text-muted-foreground">Remarks: {txn.remarks}</p>}
                        </div>
                      </TableCell>
                      <TableCell className="capitalize">{txn.paymentMethod}</TableCell>
                      <TableCell className="font-mono text-xs">{txn.referenceNumber}</TableCell>
                      <TableCell className={`text-right font-semibold ${txn.type === 'income' ? 'text-green-600' : 'text-red-600'}`}>
                        {formatCurrency(txn.amount)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
};
