import { useState } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { DatePicker } from '@/components/ui/date-picker';
import { Badge } from '@/components/ui/badge';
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
import { useFeeDetails } from '@/hooks/useAccounting';
import { Download, Printer, DollarSign, Users, CreditCard } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { exportToCSV, exportToExcel, formatters } from '@/utils/exportUtils';
import { openPrintWindow, escapeHtml } from '@/utils/print';
import { format } from 'date-fns';

export const FeeDetails = () => {
  const [startDate, setStartDate] = useState(() => {
    const now = new Date();
    return format(new Date(now.getFullYear(), now.getMonth(), 1), 'yyyy-MM-dd');
  });
  const [endDate, setEndDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const { currencyCode, formatCurrency } = useCurrency();

  const { data: response, isLoading, error } = useFeeDetails({
    startDate,
    endDate,
    search,
    page,
    limit,
  });

  const data = response?.data;
  const feePayments = data?.feePayments || [];
  const pagination = data?.pagination;
  // Only treat breakdown as available when it has actual summary data (not an empty object)
  const breakdown = data?.breakdown && data.breakdown.paidCount !== undefined ? data.breakdown : null;
  const paymentMethodBreakdown = data?.paymentMethodBreakdown || [];

  // Helper: sum fee items of a given type from a payment record
  const getFeeItemTotal = (payment: any, feeType: string): number => {
    const items: any[] = payment.feeItems || [];
    return items
      .filter((item) => item.feeType?.toLowerCase() === feeType.toLowerCase())
      .reduce((sum: number, item: any) => sum + (item.amount || 0), 0);
  };

  const handleExportCSV = () => {
    const exportColumns = [
      { key: 'receiptNumber', label: 'Receipt No.' },
      { key: 'studentId.name', label: 'Student Name' },
      { key: 'studentId.rollNumber', label: 'Roll Number' },
      { key: 'classId.name', label: 'Class' },
      { key: 'paymentDate', label: 'Payment Date', formatter: formatters.date },
      { key: 'tuitionFee', label: `Tuition Fee (${currencyCode})`, formatter: formatCurrency },
      { key: 'transportFee', label: `Transport Fee (${currencyCode})`, formatter: formatCurrency },
      { key: 'totalAmount', label: `Total Amount (${currencyCode})`, formatter: formatCurrency },
      { key: 'paymentMethod', label: 'Payment Method', formatter: formatters.capitalize },
      { key: 'status', label: 'Status', formatter: formatters.capitalize },
    ];

    exportToCSV({
      data: feePayments.map((payment: any) => ({
        ...payment,
        receiptNumber: payment.receiptNumber || payment.receiptNo,
        'studentId.name': payment.studentName || payment.studentId?.name,
        'studentId.rollNumber': payment.studentId?.rollNumber,
        'classId.name': payment.className || payment.classId?.name,
        tuitionFee: getFeeItemTotal(payment, 'tuition'),
        transportFee: getFeeItemTotal(payment, 'transport'),
      })),
      columns: exportColumns,
      filename: `fee_details_${startDate}_to_${endDate}.csv`,
    });
  };

  const handleExportExcel = () => {
    const exportColumns = [
      { key: 'receiptNumber', label: 'Receipt No.' },
      { key: 'studentId.name', label: 'Student Name' },
      { key: 'studentId.rollNumber', label: 'Roll Number' },
      { key: 'classId.name', label: 'Class' },
      { key: 'paymentDate', label: 'Payment Date', formatter: formatters.date },
      { key: 'tuitionFee', label: `Tuition Fee (${currencyCode})`, formatter: formatCurrency },
      { key: 'transportFee', label: `Transport Fee (${currencyCode})`, formatter: formatCurrency },
      { key: 'cocurricularFee', label: `Co-curricular Fee (${currencyCode})`, formatter: formatCurrency },
      { key: 'maintenanceFee', label: `Maintenance Fee (${currencyCode})`, formatter: formatCurrency },
      { key: 'examFee', label: `Exam Fee (${currencyCode})`, formatter: formatCurrency },
      { key: 'textbookFee', label: `Textbook Fee (${currencyCode})`, formatter: formatCurrency },
      { key: 'totalAmount', label: `Total Amount (${currencyCode})`, formatter: formatCurrency },
      { key: 'paymentMethod', label: 'Payment Method', formatter: formatters.capitalize },
      { key: 'status', label: 'Status', formatter: formatters.capitalize },
    ];

    exportToExcel({
      data: feePayments.map((payment: any) => ({
        ...payment,
        receiptNumber: payment.receiptNumber || payment.receiptNo,
        'studentId.name': payment.studentName || payment.studentId?.name,
        'studentId.rollNumber': payment.studentId?.rollNumber,
        'classId.name': payment.className || payment.classId?.name,
        tuitionFee: getFeeItemTotal(payment, 'tuition'),
        transportFee: getFeeItemTotal(payment, 'transport'),
        cocurricularFee: getFeeItemTotal(payment, 'cocurricular'),
        maintenanceFee: getFeeItemTotal(payment, 'maintenance'),
        examFee: getFeeItemTotal(payment, 'exam'),
        textbookFee: getFeeItemTotal(payment, 'textbook'),
      })),
      columns: exportColumns,
      filename: `fee_details_${startDate}_to_${endDate}.xlsx`,
      sheetName: 'Fee Details',
    });
  };

  const handlePrint = () => {
    const summaryHtml = breakdown
      ? `
        <div class="summary">
          <div class="summary-card">
            <label>Total Collected</label>
            <value>${escapeHtml(formatCurrency(breakdown.totalPaid))}</value>
          </div>
          <div class="summary-card">
            <label>Paid Payments</label>
            <value>${escapeHtml(breakdown.paidCount)}</value>
          </div>
          <div class="summary-card">
            <label>Pending Payments</label>
            <value>${escapeHtml(breakdown.pendingCount)}</value>
          </div>
        </div>
      `
      : '';

    openPrintWindow({
      title: 'Fee Details Report',
      subtitleLines: [`Period: ${format(new Date(startDate), 'dd MMM yyyy')} to ${format(new Date(endDate), 'dd MMM yyyy')}`],
      extraCss: `
        table { font-size: 11px; }
        th, td { padding: 6px; }
      `,
      bodyHtml: `
        ${summaryHtml}
        <table>
          <thead>
            <tr>
              <th>Receipt No.</th>
              <th>Student</th>
              <th>Class</th>
              <th>Date</th>
              <th>Amount</th>
              <th>Method</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            ${feePayments
              .map(
                (payment: any) => `
              <tr>
                <td>${escapeHtml(payment.receiptNumber || payment.receiptNo)}</td>
                <td>${escapeHtml(payment.studentName || payment.studentId?.name || 'N/A')}</td>
                <td>${escapeHtml(payment.className || payment.classId?.name || 'N/A')}</td>
                <td>${escapeHtml(format(new Date(payment.paymentDate), 'dd MMM yyyy'))}</td>
                <td>${escapeHtml(formatCurrency(payment.totalAmount || 0))}</td>
                <td>${escapeHtml((payment.paymentMethod || '').toUpperCase())}</td>
                <td>${escapeHtml((payment.status || '').toUpperCase())}</td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      `,
      footerLines: [`Total Records: ${feePayments.length}`],
    });
  };

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Header */}
        <PageHeader title="Fee Details" subtitle="Comprehensive fee payment analysis" icon={CreditCard}>
          <Button variant="outline" size="sm" onClick={handlePrint}>
            <Printer className="w-4 h-4 mr-2" />
            Print
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportCSV}>
            <Download className="w-4 h-4 mr-2" />
            CSV
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportExcel}>
            <Download className="w-4 h-4 mr-2" />
            Excel
          </Button>
        </PageHeader>

        {/* Summary Cards */}
        {breakdown && (
          <div className="grid gap-4 md:grid-cols-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Total Collected</CardTitle>
                <DollarSign className="h-4 w-4 text-green-600" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-green-600">
                  {formatCurrency(breakdown.totalPaid)}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Paid Payments</CardTitle>
                <Users className="h-4 w-4 text-blue-600" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{breakdown.paidCount}</div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Pending Payments</CardTitle>
                <Users className="h-4 w-4 text-orange-600" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-orange-600">{breakdown.pendingCount}</div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Partial Payments</CardTitle>
                <CreditCard className="h-4 w-4 text-yellow-600" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-yellow-600">{breakdown.partialCount}</div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Fee Type Breakdown */}
        {breakdown && (
          <Card>
            <CardHeader>
              <CardTitle>Fee Type Breakdown</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid gap-3 md:grid-cols-3 lg:grid-cols-6">
                <div className="space-y-1">
                  <div className="text-sm text-muted-foreground">Tuition Fee</div>
                  <div className="text-lg font-semibold">{formatCurrency(breakdown.totalTuitionFee)}</div>
                </div>
                <div className="space-y-1">
                  <div className="text-sm text-muted-foreground">Transport Fee</div>
                  <div className="text-lg font-semibold">{formatCurrency(breakdown.totalTransportFee)}</div>
                </div>
                <div className="space-y-1">
                  <div className="text-sm text-muted-foreground">Co-curricular</div>
                  <div className="text-lg font-semibold">{formatCurrency(breakdown.totalCocurricularFee)}</div>
                </div>
                <div className="space-y-1">
                  <div className="text-sm text-muted-foreground">Maintenance</div>
                  <div className="text-lg font-semibold">{formatCurrency(breakdown.totalMaintenanceFee)}</div>
                </div>
                <div className="space-y-1">
                  <div className="text-sm text-muted-foreground">Exam Fee</div>
                  <div className="text-lg font-semibold">{formatCurrency(breakdown.totalExamFee)}</div>
                </div>
                <div className="space-y-1">
                  <div className="text-sm text-muted-foreground">Textbook Fee</div>
                  <div className="text-lg font-semibold">{formatCurrency(breakdown.totalTextbookFee)}</div>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Payment Method Breakdown */}
        {paymentMethodBreakdown.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Payment Method Breakdown</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid gap-3 md:grid-cols-3">
                {paymentMethodBreakdown.map((method: any) => (
                  <div key={method._id} className="space-y-1">
                    <div className="text-sm text-muted-foreground capitalize">{method._id}</div>
                    <div className="text-lg font-semibold">{formatCurrency(method.totalAmount)}</div>
                    <div className="text-xs text-muted-foreground">{method.count} payments</div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Filters */}
        <Card>
          <CardHeader>
            <CardTitle>Filters</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 md:grid-cols-4">
              <div className="space-y-2">
                <Label>Start Date</Label>
                <DatePicker
                  value={startDate}
                  onChange={setStartDate}
                  placeholder="Select start date"
                />
              </div>
              <div className="space-y-2">
                <Label>End Date</Label>
                <DatePicker
                  value={endDate}
                  onChange={setEndDate}
                  placeholder="Select end date"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="search">Search</Label>
                <Input
                  id="search"
                  placeholder="Receipt or student..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="limit">Items per page</Label>
                <Select value={limit.toString()} onValueChange={(value) => setLimit(Number(value))}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="10">10</SelectItem>
                    <SelectItem value="25">25</SelectItem>
                    <SelectItem value="50">50</SelectItem>
                    <SelectItem value="100">100</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Fee Payments Table */}
        <Card>
          <CardHeader>
            <CardTitle>Fee Payments</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="text-center py-8">Loading...</div>
            ) : error ? (
              <div className="text-center py-8 text-red-600">Error loading fee details</div>
            ) : feePayments.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">No fee payments found</div>
            ) : (
              <>
                <div className="rounded-md border overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Receipt No.</TableHead>
                        <TableHead>Student</TableHead>
                        <TableHead>Class</TableHead>
                        <TableHead>Payment Date</TableHead>
                        <TableHead>Fee Items</TableHead>
                        <TableHead>Total</TableHead>
                        <TableHead>Method</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {feePayments.map((payment: any) => (
                        <TableRow key={payment._id}>
                          <TableCell className="font-medium">
                            {payment.receiptNumber || payment.receiptNo}
                          </TableCell>
                          <TableCell>
                            <div className="space-y-1">
                              <div>{payment.studentName || payment.studentId?.name || 'N/A'}</div>
                              <div className="text-xs text-muted-foreground">
                                {payment.studentId?.rollNumber}
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>{payment.className || payment.classId?.name || 'N/A'}</TableCell>
                          <TableCell>{format(new Date(payment.paymentDate), 'dd MMM yyyy')}</TableCell>
                          <TableCell>
                            <div className="space-y-1">
                              {(payment.feeItems || []).map((item: any, idx: number) => (
                                <div key={idx} className="text-xs text-muted-foreground">
                                  {item.title}: {formatCurrency(item.amount || 0)}
                                </div>
                              ))}
                            </div>
                          </TableCell>
                          <TableCell className="font-semibold text-green-600">
                            {formatCurrency(payment.totalAmount || 0)}
                          </TableCell>
                          <TableCell className="capitalize">{payment.paymentMethod}</TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                payment.status === 'paid'
                                  ? 'default'
                                  : payment.status === 'pending'
                                  ? 'destructive'
                                  : 'secondary'
                              }
                            >
                              {payment.status}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                {/* Pagination */}
                {pagination && pagination.totalPages > 1 && (
                  <div className="flex items-center justify-between mt-4">
                    <div className="text-sm text-muted-foreground">
                      Showing {(pagination.currentPage - 1) * pagination.itemsPerPage + 1} to{' '}
                      {Math.min(pagination.currentPage * pagination.itemsPerPage, pagination.totalItems)}{' '}
                      of {pagination.totalItems} payments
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
    </AppLayout>
  );
};
