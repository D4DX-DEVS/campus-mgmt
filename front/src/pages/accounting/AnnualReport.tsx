import { useState, useEffect } from 'react';
import { escapeHtml } from '@/utils/print';
import { AppLayout } from '@/components/layout/AppLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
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
import { useAnnualReport } from '@/hooks/useAccounting';
import { useAnnualSummary, useSaveOpeningBalance } from '@/hooks/useOpeningBalance';
import { Download, Printer, TrendingUp, TrendingDown, DollarSign, PieChart, Wallet, Loader2 } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { receiptService } from '@/services/receiptService';
import { exportToCSV, exportToExcel, formatters } from '@/utils/exportUtils';
import { format } from 'date-fns';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  LineChart,
  Line,
  Cell,
  PieChart as RechartPieChart,
  Pie,
} from 'recharts';
import { useCurrency } from '@/hooks/useCurrency';

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884D8', '#82ca9d', '#ffc658'];

export const AnnualReport = () => {
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(currentYear);
  const { currencyCode, formatCurrency } = useCurrency();
  const [openingBalanceInput, setOpeningBalanceInput] = useState('');
  const [openingBalanceNotes, setOpeningBalanceNotes] = useState('');
  const [isEditingBalance, setIsEditingBalance] = useState(false);
  const [logoUrl, setLogoUrl] = useState<string>('');
  const [organizationName, setOrganizationName] = useState<string>('');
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

  const { data: response, isLoading, error } = useAnnualReport({ year });
  const { data: annualSummaryResponse, isLoading: isSummaryLoading } = useAnnualSummary(year);
  const saveOpeningBalanceMutation = useSaveOpeningBalance();

  const annualSummary = annualSummaryResponse?.data;

  // Sync input when summary loads
  const syncedBalance = annualSummary?.openingBalance ?? 0;

  const handleEditBalance = () => {
    setOpeningBalanceInput(String(syncedBalance));
    setOpeningBalanceNotes(annualSummary?.openingBalanceEntry?.notes || '');
    setIsEditingBalance(true);
  };

  const handleSaveBalance = async () => {
    await saveOpeningBalanceMutation.mutateAsync({
      year,
      amount: Number(openingBalanceInput) || 0,
      notes: openingBalanceNotes,
    });
    setIsEditingBalance(false);
  };

  const data = response?.data;
  const monthlySummary = data?.monthlySummary || [];
  const expenseByCategory = data?.expenseByCategory || [];
  const summary = data?.summary;

  const handleExportCSV = () => {
    if (!monthlySummary.length) return;

    exportToCSV({
      data: monthlySummary,
      columns: [
        { key: 'month', label: 'Month' },
        { key: 'income', label: `Income (${currencyCode})`, formatter: formatCurrency },
        { key: 'expenses', label: `Expenses (${currencyCode})`, formatter: formatCurrency },
        { key: 'netProfit', label: `Net Profit (${currencyCode})`, formatter: formatCurrency },
      ],
      filename: `annual_report_${year}.csv`,
    });
  };

  const handleExportExcel = () => {
    if (!monthlySummary.length) return;

    exportToExcel({
      data: monthlySummary,
      columns: [
        { key: 'month', label: 'Month' },
        { key: 'income', label: `Income (${currencyCode})`, formatter: formatCurrency },
        { key: 'expenses', label: `Expenses (${currencyCode})`, formatter: formatCurrency },
        { key: 'netProfit', label: `Net Profit (${currencyCode})`, formatter: formatCurrency },
      ],
      filename: `annual_report_${year}.xlsx`,
      sheetName: 'Annual Report',
    });
  };

  const handlePrint = () => {
    if (!data) return;

    const printWindow = window.open('', '_blank', 'width=800,height=600');
    if (!printWindow) return;

    const printContent = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>Annual Finance Report ${data.fiscalYear}</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 20px; }
            .header { text-align: center; margin-bottom: 30px; border-bottom: 2px solid #333; padding-bottom: 10px; }
            .header img { max-height: 72px; max-width: 220px; object-fit: contain; margin: 0 auto 10px; display: block; }
            .header h1 { margin: 0; font-size: 24px; }
            .header p { margin: 5px 0; color: #666; }
            .summary { display: grid; grid-template-columns: repeat(3, 1fr); gap: 15px; margin: 20px 0; }
            .summary-card { padding: 15px; background: #f5f5f5; border-radius: 8px; text-align: center; }
            .summary-card label { display: block; font-size: 12px; color: #666; margin-bottom: 5px; }
            .summary-card value { display: block; font-size: 20px; font-weight: bold; }
            table { width: 100%; border-collapse: collapse; margin-top: 20px; }
            th, td { border: 1px solid #ddd; padding: 8px; text-align: left; font-size: 12px; }
            th { background-color: #333; color: white; }
            tr:nth-child(even) { background-color: #f9f9f9; }
            .income { color: #16a34a; font-weight: bold; }
            .expense { color: #dc2626; font-weight: bold; }
            .profit { color: #2563eb; font-weight: bold; }
            .section { margin-top: 30px; }
            .section h2 { font-size: 18px; margin-bottom: 15px; color: #333; border-bottom: 2px solid #666; padding-bottom: 5px; }
            .footer { margin-top: 30px; text-align: center; font-size: 11px; color: #666; border-top: 1px solid #ddd; padding-top: 10px; }
            @media print { body { padding: 10px; } .no-print { display: none; } }
          </style>
        </head>
        <body>
          <div class="header">
            ${logoUrl ? `<img src="${escapeHtml(logoUrl)}" alt="Organization Logo" />` : ''}
            <h1>${organizationName ? escapeHtml(organizationName) : 'Annual Finance Report'}</h1>
            ${organizationName ? '<p>Annual Finance Report</p>' : ''}
            <p>Fiscal Year: ${data.fiscalYear}</p>
            <p>Period: ${format(new Date(data.startDate), 'dd MMM yyyy')} to ${format(new Date(data.endDate), 'dd MMM yyyy')}</p>
          </div>

          <div class="summary">
            <div class="summary-card">
              <label>Total Income</label>
              <value class="income">${formatCurrency(summary?.totalIncome)}</value>
            </div>
            <div class="summary-card">
              <label>Total Expenses</label>
              <value class="expense">${formatCurrency(summary?.totalExpenses)}</value>
            </div>
            <div class="summary-card">
              <label>Net Profit</label>
              <value class="profit">${formatCurrency(summary?.netProfit)}</value>
            </div>
          </div>

          <div class="section">
            <h2>Monthly Summary</h2>
            <table>
              <thead>
                <tr>
                  <th>Month</th>
                  <th>Income</th>
                  <th>Expenses</th>
                  <th>Net Profit</th>
                </tr>
              </thead>
              <tbody>
                ${monthlySummary
                  .map(
                    (month) => `
                  <tr>
                    <td>${month.month}</td>
                    <td class="income">${formatCurrency(month.income)}</td>
                    <td class="expense">${formatCurrency(month.expenses)}</td>
                    <td class="profit">${formatCurrency(month.netProfit)}</td>
                  </tr>
                `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>

          <div class="section">
            <h2>Expense by Category</h2>
            <table>
              <thead>
                <tr>
                  <th>Category</th>
                  <th>Total Amount</th>
                  <th>Transactions</th>
                </tr>
              </thead>
              <tbody>
                ${expenseByCategory
                  .map(
                    (cat) => `
                  <tr>
                    <td>${cat.categoryName || 'Uncategorized'}</td>
                    <td class="expense">${formatCurrency(cat.totalAmount)}</td>
                    <td>${cat.transactionCount}</td>
                  </tr>
                `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>

          <div class="footer">
            <p>Generated on ${format(new Date(), 'dd MMM yyyy HH:mm')}</p>
            <p>Profit Margin: ${summary?.profitMargin}%</p>
          </div>

          <div class="no-print" style="text-align: center; margin-top: 20px;">
            <button onclick="window.print()" style="padding: 10px 20px; font-size: 14px; cursor: pointer;">
              Print Report
            </button>
          </div>
        </body>
      </html>
    `;

    printWindow.document.write(printContent);
    printWindow.document.close();
  };

  // Generate year options (last 5 years + current + next)
  const yearOptions = Array.from({ length: 7 }, (_, i) => currentYear - 2 + i);

  return (
    <AppLayout>
      <div className="space-y-4">
        {/* Header */}
        <PageHeader title="Annual Finance Report" subtitle="Yearly financial performance analysis" icon={PieChart}>
          <Button variant="outline" size="sm" onClick={handlePrint} disabled={!data}>
            <Printer className="w-4 h-4 mr-2" />
            Print
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportCSV} disabled={!data}>
            <Download className="w-4 h-4 mr-2" />
            CSV
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportExcel} disabled={!data}>
            <Download className="w-4 h-4 mr-2" />
            Excel
          </Button>
        </PageHeader>

        {/* Year Selector */}
        <Card>
          <CardContent className="flex flex-wrap items-end gap-3 p-3">
            <div className="space-y-1">
              <Label htmlFor="year" className="text-xs">Fiscal Year (April to March)</Label>
              <Select value={year.toString()} onValueChange={(value) => setYear(Number(value))}>
                <SelectTrigger className="w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {yearOptions.map((y) => (
                    <SelectItem key={y} value={y.toString()}>
                      {y}-{y + 1}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        {/* Annual Opening Balance Section */}
        <Card className="border-primary/20">
          <CardHeader className="p-3 pb-0">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Wallet className="w-4 h-4 text-primary" />
                <CardTitle className="text-sm">Annual Opening Balance</CardTitle>
              </div>
              {!isEditingBalance && (
                <Button variant="outline" size="sm" onClick={handleEditBalance}>
                  {syncedBalance > 0 ? 'Edit Balance' : 'Set Opening Balance'}
                </Button>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Enter the starting balance for fiscal year {year}-{year + 1}. This is used to calculate the closing balance after all income and expenses.
            </p>
          </CardHeader>
          <CardContent className="p-3">
            {isEditingBalance ? (
              <div className="space-y-3">
                <div className="space-y-1">
                  <Label htmlFor="openingBalance" className="text-xs">Opening Balance ({currencyCode})</Label>
                  <Input
                    id="openingBalance"
                    type="number"
                    value={openingBalanceInput}
                    onChange={e => setOpeningBalanceInput(e.target.value)}
                    placeholder="Enter opening balance amount"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="balanceNotes" className="text-xs">Notes (optional)</Label>
                  <Textarea
                    id="balanceNotes"
                    value={openingBalanceNotes}
                    onChange={e => setOpeningBalanceNotes(e.target.value)}
                    placeholder="e.g. Balance carried forward from previous year"
                    rows={2}
                  />
                </div>
                <div className="flex gap-2">
                  <Button onClick={handleSaveBalance} disabled={saveOpeningBalanceMutation.isPending}>
                    {saveOpeningBalanceMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                    Save Balance
                  </Button>
                  <Button variant="outline" onClick={() => setIsEditingBalance(false)}>
                    Cancel
                  </Button>
                </div>
              </div>
            ) : isSummaryLoading ? (
              <div className="flex items-center gap-2 text-muted-foreground">
                <Loader2 className="w-4 h-4 animate-spin" />
                Loading balance...
              </div>
            ) : annualSummary ? (
              <div className="grid gap-3 md:grid-cols-4">
                <div className="p-2.5 rounded-lg bg-muted">
                  <p className="text-xs text-muted-foreground">Opening Balance</p>
                  <p className="text-lg font-bold text-primary">{formatCurrency(annualSummary.openingBalance)}</p>
                </div>
                <div className="p-2.5 rounded-lg bg-green-50 dark:bg-green-950">
                  <p className="text-xs text-muted-foreground">+ Total Income</p>
                  <p className="text-lg font-bold text-green-600">{formatCurrency(annualSummary.totalIncome)}</p>
                  <p className="text-xs text-muted-foreground mt-1">Fees: {formatCurrency(annualSummary.totalFeeIncome)} · Other: {formatCurrency(annualSummary.totalOtherIncome)}</p>
                </div>
                <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950">
                  <p className="text-xs text-muted-foreground">− Total Expenses</p>
                  <p className="text-lg font-bold text-red-600">{formatCurrency(annualSummary.totalExpenses)}</p>
                </div>
                <div className="p-2.5 rounded-lg bg-blue-50 dark:bg-blue-950 border border-blue-200 dark:border-blue-800">
                  <p className="text-xs text-muted-foreground">= Closing Balance</p>
                  <p className={`text-lg font-bold ${annualSummary.closingBalance >= 0 ? 'text-blue-600' : 'text-red-600'}`}>
                    {formatCurrency(annualSummary.closingBalance)}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No balance data for this year. Click "Set Opening Balance" to get started.</p>
            )}
          </CardContent>
        </Card>

        {isLoading ? (
          <div className="text-center py-8">Loading...</div>
        ) : error ? (
          <div className="text-center py-8 text-red-600">Error loading annual report</div>
        ) : data ? (
          <>
            {/* Summary Cards */}
            {summary && (
              <div className="grid gap-3 md:grid-cols-4">
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 p-3 pb-1">
                    <CardTitle className="text-xs font-medium">Total Income</CardTitle>
                    <TrendingUp className="h-3.5 w-3.5 text-green-600" />
                  </CardHeader>
                  <CardContent className="p-3 pt-0">
                    <div className="text-lg font-bold text-green-600">
                      {formatCurrency(summary.totalIncome)}
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 p-3 pb-1">
                    <CardTitle className="text-xs font-medium">Total Expenses</CardTitle>
                    <TrendingDown className="h-3.5 w-3.5 text-red-600" />
                  </CardHeader>
                  <CardContent className="p-3 pt-0">
                    <div className="text-lg font-bold text-red-600">
                      {formatCurrency(summary.totalExpenses)}
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 p-3 pb-1">
                    <CardTitle className="text-xs font-medium">Net Profit</CardTitle>
                    <DollarSign className="h-3.5 w-3.5 text-blue-600" />
                  </CardHeader>
                  <CardContent className="p-3 pt-0">
                    <div
                      className={`text-lg font-bold ${
                        summary.netProfit >= 0 ? 'text-blue-600' : 'text-red-600'
                      }`}
                    >
                      {formatCurrency(summary.netProfit)}
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 p-3 pb-1">
                    <CardTitle className="text-xs font-medium">Profit Margin</CardTitle>
                    <PieChart className="h-3.5 w-3.5" />
                  </CardHeader>
                  <CardContent className="p-3 pt-0">
                    <div className="text-lg font-bold">{summary.profitMargin}%</div>
                  </CardContent>
                </Card>
              </div>
            )}

            {/* Monthly Trend Chart */}
            <Card>
              <CardHeader className="p-3 pb-0">
                <CardTitle className="text-sm">Monthly Income vs Expenses</CardTitle>
              </CardHeader>
              <CardContent className="p-3">
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={monthlySummary}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(value: number) => formatCurrency(value)} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="income" fill="#16a34a" name="Income" />
                    <Bar dataKey="expenses" fill="#dc2626" name="Expenses" />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            {/* Net Profit Trend */}
            <Card>
              <CardHeader className="p-3 pb-0">
                <CardTitle className="text-sm">Monthly Net Profit Trend</CardTitle>
              </CardHeader>
              <CardContent className="p-3">
                <ResponsiveContainer width="100%" height={180}>
                  <LineChart data={monthlySummary}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(value: number) => formatCurrency(value)} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Line
                      type="monotone"
                      dataKey="netProfit"
                      stroke="#2563eb"
                      strokeWidth={2}
                      name="Net Profit"
                    />
                  </LineChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <div className="grid gap-4 md:grid-cols-2">
              {/* Expense by Category Pie Chart */}
              {expenseByCategory.length > 0 && (
                <Card>
                  <CardHeader className="p-3 pb-0">
                    <CardTitle className="text-sm">Expense Distribution by Category</CardTitle>
                  </CardHeader>
                  <CardContent className="p-3">
                    <ResponsiveContainer width="100%" height={220}>
                      <RechartPieChart>
                        <Pie
                          data={expenseByCategory}
                          dataKey="totalAmount"
                          nameKey="categoryName"
                          cx="50%"
                          cy="50%"
                          outerRadius={75}
                          label={(entry) => (entry.categoryName?.length > 10 ? `${entry.categoryName.slice(0, 10)}…` : entry.categoryName)}
                        >
                          {expenseByCategory.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip formatter={(value: number) => formatCurrency(value)} />
                      </RechartPieChart>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>
              )}

              {/* Expense Category Table */}
              <Card>
                <CardHeader className="p-3 pb-0">
                  <CardTitle className="text-sm">Expense by Category</CardTitle>
                </CardHeader>
                <CardContent className="p-3">
                  <div className="rounded-md border max-h-[220px] overflow-y-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="h-8 text-xs">Category</TableHead>
                          <TableHead className="h-8 text-xs">Amount</TableHead>
                          <TableHead className="h-8 text-xs">Count</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {expenseByCategory.map((category, index) => (
                          <TableRow key={index}>
                            <TableCell className="py-1.5 text-sm font-medium">
                              {category.categoryName || 'Uncategorized'}
                            </TableCell>
                            <TableCell className="py-1.5 text-sm font-semibold text-red-600">
                              {formatCurrency(category.totalAmount)}
                            </TableCell>
                            <TableCell className="py-1.5 text-sm">{category.transactionCount}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Monthly Details Table */}
            <Card>
              <CardHeader className="p-3 pb-0">
                <CardTitle className="text-sm">Monthly Summary</CardTitle>
              </CardHeader>
              <CardContent className="p-3">
                <div className="rounded-md border max-h-[280px] overflow-y-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="h-8 text-xs">Month</TableHead>
                        <TableHead className="h-8 text-xs">Income</TableHead>
                        <TableHead className="h-8 text-xs">Expenses</TableHead>
                        <TableHead className="h-8 text-xs">Net Profit</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {monthlySummary.map((month, index) => (
                        <TableRow key={index}>
                          <TableCell className="py-1.5 text-sm font-medium">{month.month}</TableCell>
                          <TableCell className="py-1.5 text-sm font-semibold text-green-600">
                            {formatCurrency(month.income)}
                          </TableCell>
                          <TableCell className="py-1.5 text-sm font-semibold text-red-600">
                            {formatCurrency(month.expenses)}
                          </TableCell>
                          <TableCell
                            className={`py-1.5 text-sm font-semibold ${
                              month.netProfit >= 0 ? 'text-blue-600' : 'text-red-600'
                            }`}
                          >
                            {formatCurrency(month.netProfit)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </>
        ) : null}
      </div>
    </AppLayout>
  );
};
