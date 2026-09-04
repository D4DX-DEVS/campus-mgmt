import { useState, useEffect } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { DatePicker } from '@/components/ui/date-picker';
import { Badge } from '@/components/ui/badge';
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
import { receiptService } from '@/services/receiptService';
import { format } from 'date-fns';
import { accountingService } from '@/services/accountingService';

export const FeeDetails = () => {
  const [startDate, setStartDate] = useState(() => {
    const now = new Date();
    return format(new Date(now.getFullYear(), now.getMonth(), 1), 'yyyy-MM-dd');
  });
  const [endDate, setEndDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [limit] = useState(10);
  const [logoUrl, setLogoUrl] = useState<string>('');
  const [organizationName, setOrganizationName] = useState<string>('');
  const { currencyCode, formatCurrency } = useCurrency();

  const { data: response, isLoading, error } = useFeeDetails({
    startDate,
    endDate,
    search,
    page,
    limit,
  });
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

  const fetchAllFeePaymentsForExport = async () => {
    const all = await accountingService.getFeeDetails({
      startDate,
      endDate,
      search,
      page: 1,
      limit: 10000,
    });
    return all?.data?.feePayments || [];
  };

  const handleExportCSV = async () => {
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

    const allPayments = await fetchAllFeePaymentsForExport();
    exportToCSV({
      data: allPayments.map((payment: any) => ({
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

  const handleExportExcel = async () => {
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

    const allPayments = await fetchAllFeePaymentsForExport();
    exportToExcel({
      data: allPayments.map((payment: any) => ({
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
      logoUrl,
      organizationName,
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
      <div className="space-y-4">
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
          <div className="grid gap-3 md:grid-cols-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 p-3 pb-1">
                <CardTitle className="text-xs font-medium">Total Collected</CardTitle>
                <DollarSign className="h-3.5 w-3.5 text-green-600" />
              </CardHeader>
              <CardContent className="p-3 pt-0">
                <div className="text-lg font-bold text-green-600">
                  {formatCurrency(breakdown.totalPaid)}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 p-3 pb-1">
                <CardTitle className="text-xs font-medium">Paid Payments</CardTitle>
                <Users className="h-3.5 w-3.5 text-blue-600" />
              </CardHeader>
              <CardContent className="p-3 pt-0">
                <div className="text-lg font-bold">{breakdown.paidCount}</div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 p-3 pb-1">
                <CardTitle className="text-xs font-medium">Pending Payments</CardTitle>
                <Users className="h-3.5 w-3.5 text-orange-600" />
              </CardHeader>
              <CardContent className="p-3 pt-0">
                <div className="text-lg font-bold text-orange-600">{breakdown.pendingCount}</div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 p-3 pb-1">
                <CardTitle className="text-xs font-medium">Partial Payments</CardTitle>
                <CreditCard className="h-3.5 w-3.5 text-yellow-600" />
              </CardHeader>
              <CardContent className="p-3 pt-0">
                <div className="text-lg font-bold text-yellow-600">{breakdown.partialCount}</div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Fee Type Breakdown */}
        {breakdown && (
          <Card>
            <CardHeader className="p-3 pb-0">
              <CardTitle className="text-sm">Fee Type Breakdown</CardTitle>
            </CardHeader>
            <CardContent className="p-3">
              <div className="grid gap-3 md:grid-cols-3 lg:grid-cols-6">
                <div className="space-y-0.5">
                  <div className="text-xs text-muted-foreground">Tuition Fee</div>
                  <div className="text-sm font-semibold">{formatCurrency(breakdown.totalTuitionFee)}</div>
                </div>
                <div className="space-y-0.5">
                  <div className="text-xs text-muted-foreground">Transport Fee</div>
                  <div className="text-sm font-semibold">{formatCurrency(breakdown.totalTransportFee)}</div>
                </div>
                <div className="space-y-0.5">
                  <div className="text-xs text-muted-foreground">Co-curricular</div>
                  <div className="text-sm font-semibold">{formatCurrency(breakdown.totalCocurricularFee)}</div>
                </div>
                <div className="space-y-0.5">
                  <div className="text-xs text-muted-foreground">Maintenance</div>
                  <div className="text-sm font-semibold">{formatCurrency(breakdown.totalMaintenanceFee)}</div>
                </div>
                <div className="space-y-0.5">
                  <div className="text-xs text-muted-foreground">Exam Fee</div>
                  <div className="text-sm font-semibold">{formatCurrency(breakdown.totalExamFee)}</div>
                </div>
                <div className="space-y-0.5">
                  <div className="text-xs text-muted-foreground">Textbook Fee</div>
                  <div className="text-sm font-semibold">{formatCurrency(breakdown.totalTextbookFee)}</div>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Payment Method Breakdown */}
        {paymentMethodBreakdown.length > 0 && (
          <Card>
            <CardHeader className="p-3 pb-0">
              <CardTitle className="text-sm">Payment Method Breakdown</CardTitle>
            </CardHeader>
            <CardContent className="p-3">
              <div className="grid gap-3 md:grid-cols-3">
                {paymentMethodBreakdown.map((method: any) => (
                  <div key={method._id} className="space-y-0.5">
                    <div className="text-xs text-muted-foreground capitalize">{method._id}</div>
                    <div className="text-sm font-semibold">{formatCurrency(method.totalAmount)}</div>
                    <div className="text-xs text-muted-foreground">{method.count} payments</div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Filters */}
        <Card>
          <CardContent className="grid gap-3 p-3 md:grid-cols-3">
            <div className="space-y-1">
              <Label className="text-xs">Start Date</Label>
              <DatePicker
                value={startDate}
                onChange={setStartDate}
                placeholder="Select start date"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">End Date</Label>
              <DatePicker
                value={endDate}
                onChange={setEndDate}
                placeholder="Select end date"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="search" className="text-xs">Search</Label>
              <Input
                id="search"
                placeholder="Receipt or student..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </CardContent>
        </Card>

        {/* Fee Payments Table */}
        <Card>
          <CardHeader className="p-3 pb-0">
            <CardTitle className="text-sm">Fee Payments</CardTitle>
          </CardHeader>
          <CardContent className="p-3">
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
                        <TableHead className="h-8 text-xs">Receipt No.</TableHead>
                        <TableHead className="h-8 text-xs">Student</TableHead>
                        <TableHead className="h-8 text-xs">Class</TableHead>
                        <TableHead className="h-8 text-xs">Payment Date</TableHead>
                        <TableHead className="h-8 text-xs">Fee Items</TableHead>
                        <TableHead className="h-8 text-xs">Total</TableHead>
                        <TableHead className="h-8 text-xs">Method</TableHead>
                        <TableHead className="h-8 text-xs">Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {feePayments.map((payment: any) => (
                        <TableRow key={payment._id}>
                          <TableCell className="py-1.5 text-sm font-medium">
                            {payment.receiptNumber || payment.receiptNo}
                          </TableCell>
                          <TableCell className="py-1.5 text-sm">
                            <div>
                              <div>{payment.studentName || payment.studentId?.name || 'N/A'}</div>
                              <div className="text-xs text-muted-foreground">
                                {payment.studentId?.rollNumber}
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="py-1.5 text-sm">{payment.className || payment.classId?.name || 'N/A'}</TableCell>
                          <TableCell className="py-1.5 text-sm">{format(new Date(payment.paymentDate), 'dd MMM yyyy')}</TableCell>
                          <TableCell className="py-1.5">
                            <div className="space-y-0.5">
                              {(payment.feeItems || []).map((item: any, idx: number) => (
                                <div key={idx} className="text-xs text-muted-foreground">
                                  {item.title}: {formatCurrency(item.amount || 0)}
                                </div>
                              ))}
                            </div>
                          </TableCell>
                          <TableCell className="py-1.5 text-sm font-semibold text-green-600">
                            {formatCurrency(payment.totalAmount || 0)}
                          </TableCell>
                          <TableCell className="py-1.5 text-sm capitalize">{payment.paymentMethod}</TableCell>
                          <TableCell className="py-1.5">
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
                  <div className="flex items-center justify-between mt-3">
                    <div className="text-xs text-muted-foreground">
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
