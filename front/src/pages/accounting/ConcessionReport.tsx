import { useState } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { DatePicker } from '@/components/ui/date-picker';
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
import { useConcessionReport } from '@/hooks/useAccounting';
import { useClasses } from '@/hooks/useClasses';
import { Download, Tag } from 'lucide-react';
import { exportToCSV, exportToExcel, formatters } from '@/utils/exportUtils';
import { format } from 'date-fns';

const FEE_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const currentYear = new Date().getFullYear();
const ACADEMIC_YEARS = Array.from({ length: 5 }, (_, i) => {
  const y = currentYear - 2 + i;
  return `${y}-${y + 1}`;
});

export const ConcessionReport = () => {
  const [startDate, setStartDate] = useState(() => {
    const now = new Date();
    return format(new Date(now.getFullYear(), now.getMonth(), 1), 'yyyy-MM-dd');
  });
  const [endDate, setEndDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [academicYear, setAcademicYear] = useState('all');
  const [feeMonth, setFeeMonth] = useState('all');
  const [classId, setClassId] = useState('all');
  const [page, setPage] = useState(1);
  const limit = 50;

  const { currencyCode, formatCurrency } = useCurrency();
  const { data: classesResponse } = useClasses({ status: 'active', limit: 200 });
  const classes = classesResponse?.data?.classes || [];

  const { data: response, isLoading, error } = useConcessionReport({
    startDate,
    endDate,
    academicYear: academicYear === 'all' ? undefined : academicYear,
    feeMonth: feeMonth === 'all' ? undefined : feeMonth,
    classId: classId === 'all' ? undefined : classId,
    page,
    limit,
  });

  const data = response?.data;
  const rows = data?.rows || [];
  const grandTotal = data?.grandTotal ?? 0;
  const pagination = data?.pagination;

  const handleExportCSV = () => {
    exportToCSV({
      data: rows,
      columns: [
        { key: 'receiptNo', label: 'Receipt No.' },
        { key: 'studentName', label: 'Student' },
        { key: 'className', label: 'Class' },
        { key: 'academicYear', label: 'Academic Year' },
        { key: 'feeMonth', label: 'Fee Month' },
        { key: 'paymentDate', label: 'Date', formatter: formatters.date },
        { key: 'paymentMethod', label: 'Method', formatter: formatters.capitalize },
        { key: 'discountAmount', label: `Concession (${currencyCode})`, formatter: formatCurrency },
        { key: 'discountNote', label: 'Note' },
        { key: 'totalAmount', label: `Paid (${currencyCode})`, formatter: formatCurrency },
      ],
      filename: `concession_report_${startDate}_to_${endDate}.csv`,
    });
  };

  const handleExportExcel = () => {
    exportToExcel({
      data: rows,
      columns: [
        { key: 'receiptNo', label: 'Receipt No.' },
        { key: 'studentName', label: 'Student' },
        { key: 'className', label: 'Class' },
        { key: 'academicYear', label: 'Academic Year' },
        { key: 'feeMonth', label: 'Fee Month' },
        { key: 'paymentDate', label: 'Date', formatter: formatters.date },
        { key: 'paymentMethod', label: 'Method', formatter: formatters.capitalize },
        { key: 'discountAmount', label: `Concession (${currencyCode})`, formatter: formatCurrency },
        { key: 'discountNote', label: 'Note' },
        { key: 'totalAmount', label: `Paid (${currencyCode})`, formatter: formatCurrency },
      ],
      filename: `concession_report_${startDate}_to_${endDate}.xlsx`,
      sheetName: 'Concession Report',
    });
  };

  return (
    <AppLayout>
      <div className="space-y-6 p-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
              <Tag className="h-6 w-6" />
              Concession Report
            </h1>
            <p className="text-muted-foreground text-sm mt-1">
              View all fee payments where a fee concession was applied.
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={handleExportCSV} disabled={rows.length === 0}>
              <Download className="h-4 w-4 mr-2" />
              CSV
            </Button>
            <Button variant="outline" size="sm" onClick={handleExportExcel} disabled={rows.length === 0}>
              <Download className="h-4 w-4 mr-2" />
              Excel
            </Button>
          </div>
        </div>

        {/* Filters */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Filters</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
              <div className="space-y-1">
                <Label className="text-xs">From Date</Label>
                <DatePicker
                  value={startDate}
                  onChange={(v) => { setStartDate(v || ''); setPage(1); }}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">To Date</Label>
                <DatePicker
                  value={endDate}
                  onChange={(v) => { setEndDate(v || ''); setPage(1); }}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Academic Year</Label>
                <Select value={academicYear} onValueChange={(v) => { setAcademicYear(v); setPage(1); }}>
                  <SelectTrigger>
                    <SelectValue placeholder="All years" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Years</SelectItem>
                    {ACADEMIC_YEARS.map(y => (
                      <SelectItem key={y} value={y}>{y}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Fee Month</Label>
                <Select value={feeMonth} onValueChange={(v) => { setFeeMonth(v); setPage(1); }}>
                  <SelectTrigger>
                    <SelectValue placeholder="All months" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Months</SelectItem>
                    {FEE_MONTHS.map(m => (
                      <SelectItem key={m} value={m}>{m}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Class</Label>
                <Select value={classId} onValueChange={(v) => { setClassId(v); setPage(1); }}>
                  <SelectTrigger>
                    <SelectValue placeholder="All classes" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Classes</SelectItem>
                    {classes.map((cls: any) => (
                      <SelectItem key={cls._id} value={cls._id}>{cls.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Grand Total */}
        {!isLoading && rows.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Card>
              <CardContent className="pt-6">
                <p className="text-sm text-muted-foreground">Total Concession Given</p>
                <p className="text-2xl font-bold text-orange-600">{formatCurrency(grandTotal)}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <p className="text-sm text-muted-foreground">Total Records</p>
                <p className="text-2xl font-bold">{pagination?.totalItems ?? rows.length}</p>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Table */}
        <Card>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="flex justify-center items-center h-40 text-muted-foreground">
                Loading...
              </div>
            ) : error ? (
              <div className="flex justify-center items-center h-40 text-destructive">
                Failed to load concession report. Please try again.
              </div>
            ) : rows.length === 0 ? (
              <div className="flex justify-center items-center h-40 text-muted-foreground">
                No concession records found for the selected period.
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Receipt No.</TableHead>
                    <TableHead>Student</TableHead>
                    <TableHead>Class</TableHead>
                    <TableHead>Academic Year</TableHead>
                    <TableHead>Fee Month</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Method</TableHead>
                    <TableHead className="text-right">Concession ({currencyCode})</TableHead>
                    <TableHead>Note</TableHead>
                    <TableHead className="text-right">Paid ({currencyCode})</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row) => (
                    <TableRow key={row._id}>
                      <TableCell className="font-mono text-xs">{row.receiptNo}</TableCell>
                      <TableCell>{row.studentName}</TableCell>
                      <TableCell>{row.className}</TableCell>
                      <TableCell>{row.academicYear || '-'}</TableCell>
                      <TableCell>{row.feeMonth || '-'}</TableCell>
                      <TableCell>{row.paymentDate ? format(new Date(row.paymentDate), 'dd MMM yyyy') : '-'}</TableCell>
                      <TableCell className="capitalize">{row.paymentMethod}</TableCell>
                      <TableCell className="text-right font-semibold text-orange-600">
                        {formatCurrency(row.discountAmount)}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">{row.discountNote || '-'}</TableCell>
                      <TableCell className="text-right font-semibold">{formatCurrency(row.totalAmount)}</TableCell>
                    </TableRow>
                  ))}
                  {/* Grand total row */}
                  <TableRow className="border-t-2 bg-muted/50 font-bold">
                    <TableCell colSpan={7}>Grand Total</TableCell>
                    <TableCell className="text-right text-orange-600">{formatCurrency(grandTotal)}</TableCell>
                    <TableCell />
                    <TableCell />
                  </TableRow>
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        {/* Pagination */}
        {pagination && pagination.totalPages > 1 && (
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">
              Page {pagination.currentPage} of {pagination.totalPages} &nbsp;|&nbsp; {pagination.totalItems} records
            </p>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage(p => p - 1)}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage(p => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
};

export default ConcessionReport;
