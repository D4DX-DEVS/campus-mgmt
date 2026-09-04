import { useEffect, useState } from 'react';
import { AlertCircle, CircleOff, Loader2, MoreHorizontal, Search, Users } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { EnhancedPagination } from '@/components/ui/enhanced-pagination';
import { useOutstandingFees, useCreateInvoice } from '@/hooks/useFees';
import { useDivisionsByClass } from '@/hooks/useDivisions';
import { OutstandingRow } from '@/services/feeService';
import { invoiceService } from '@/services/invoiceService';
import feeTypeConfigService from '@/services/feeTypeConfigService';
import { AcademicYear } from '@/services/academicYearService';
import type { FeeCollectPrefill } from './types';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const PAGE_SIZE = 20;

const statusBadge = (status: OutstandingRow['status']) => {
  if (status === 'paid') return 'border-green-200 bg-green-50 text-green-700';
  if (status === 'overdue') return 'border-red-200 bg-red-50 text-red-700';
  return 'border-amber-200 bg-amber-50 text-amber-800';
};

const formatDueDate = (value: string) => {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
};

interface FeeDueTabProps {
  formatFeeAmount: (amount: number) => string;
  classes: Array<{ _id: string; name: string }>;
  academicYears: AcademicYear[];
  effectiveBranchId?: string;
  defaultAcademicYear: string;
  defaultMonth: string;
  canCreate: boolean;
  onRecordPayment: (prefill: FeeCollectPrefill) => void;
}

export const FeeDueTab = ({
  formatFeeAmount,
  classes,
  academicYears,
  effectiveBranchId,
  defaultAcademicYear,
  defaultMonth,
  canCreate,
  onRecordPayment,
}: FeeDueTabProps) => {
  const [feeMonth, setFeeMonth] = useState(defaultMonth);
  const [academicYear, setAcademicYear] = useState(defaultAcademicYear);
  const [classId, setClassId] = useState('all');
  const [divisionName, setDivisionName] = useState('all');
  const [feeType, setFeeType] = useState('all');
  const [dueStatus, setDueStatus] = useState<'outstanding' | 'due' | 'overdue' | 'paid'>('outstanding');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [feeTypes, setFeeTypes] = useState<string[]>([]);
  const [detailRow, setDetailRow] = useState<OutstandingRow | null>(null);

  const createInvoice = useCreateInvoice();

  useEffect(() => {
    if (defaultAcademicYear && !academicYear) setAcademicYear(defaultAcademicYear);
  }, [defaultAcademicYear, academicYear]);

  const classIdParam = classId !== 'all' ? classId : undefined;
  const { data: divisionsResponse } = useDivisionsByClass(classIdParam || '');
  const divisions = divisionsResponse?.data || [];

  useEffect(() => { setDivisionName('all'); }, [classId]);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 400);
    return () => window.clearTimeout(timer);
  }, [search]);
  useEffect(() => { setPage(1); }, [feeMonth, academicYear, classId, divisionName, feeType, dueStatus, debouncedSearch]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const res = await feeTypeConfigService.getFeeTypeConfigs({
          isActive: true,
          branchId: effectiveBranchId,
        });
        if (!cancelled) {
          const names = (res?.data || []).map((item: { name: string }) => item.name).filter(Boolean);
          setFeeTypes(names);
        }
      } catch {
        if (!cancelled) setFeeTypes([]);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [effectiveBranchId]);

  const { data: response, isLoading, isError, error, isFetching } = useOutstandingFees({
    feeMonth,
    academicYear: academicYear || undefined,
    classId: classIdParam,
    section: divisionName !== 'all' ? divisionName : undefined,
    feeType: feeType !== 'all' ? feeType : undefined,
    dueStatus,
    search: debouncedSearch || undefined,
    page,
    limit: PAGE_SIZE,
    branchId: effectiveBranchId,
  });

  const meta = response?.data;
  const rows = meta?.rows || [];
  const summary = meta?.summary;
  const showInitialLoader = isLoading && !response;
  const errorMessage = isError
    ? ((error as { response?: { data?: { message?: string } }; message?: string })?.response?.data?.message
      || (error as Error)?.message
      || 'Failed to load outstanding fees.')
    : null;

  const toPrefill = (row: OutstandingRow, invoiceLinked = false): FeeCollectPrefill => ({
    student: {
      _id: row.studentId,
      name: row.studentName,
      admissionNo: row.admissionNo,
      class: row.className,
      classId: row.classId,
      section: row.divisionName,
    },
    academicYear: row.academicYear,
    feeMonth: row.feeMonth,
    feeStructureIds: [row.feeStructureId],
    invoiceId: invoiceLinked ? row.invoiceId : undefined,
    invoiceNo: invoiceLinked ? row.invoiceNo : undefined,
  });

  const handleGenerateInvoice = async (row: OutstandingRow, allUnpaid = false) => {
    try {
      await createInvoice.mutateAsync({
        studentId: row.studentId,
        academicYear: row.academicYear,
        feeMonth: row.feeMonth,
        feeStructureIds: allUnpaid ? undefined : [row.feeStructureId],
      });
      setDetailRow(null);
    } catch {
      // toast handled by mutation
    }
  };

  const handleRecordPayment = async (row: OutstandingRow) => {
    const hasActiveInvoice = Boolean(row.invoiceId) && row.invoiceStatus === 'issued';
    if (hasActiveInvoice && row.invoiceId) {
      try {
        const response = await invoiceService.getInvoice(row.invoiceId);
        const invoice = response.data;
        if (invoice) {
          onRecordPayment({
            student: {
              _id: row.studentId,
              name: row.studentName,
              admissionNo: row.admissionNo,
              class: row.className,
              classId: row.classId,
              section: row.divisionName,
            },
            academicYear: invoice.academicYear,
            feeMonth: invoice.feeMonth,
            feeStructureIds: invoice.lineItems.map((item) => item.feeStructureId),
            invoiceId: invoice._id,
            invoiceNo: invoice.invoiceNo,
            lineItems: invoice.lineItems,
            discountAmount: invoice.discountAmount,
            discountNote: invoice.discountNote,
          });
          return;
        }
      } catch {
        // fall through to unlinked collect
      }
    }
    onRecordPayment(toPrefill(row, false));
  };

  return (
    <div className="space-y-4 min-w-0">
      <div>
        <h2 className="text-lg font-semibold">Fee Due / Outstanding</h2>
        <p className="text-sm text-muted-foreground">
          Unpaid amounts come from applicable fee structures minus valid payments. Overdue means the derived due date (last day of the fee month) is before today.
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <Select value={academicYear} onValueChange={setAcademicYear}>
          <SelectTrigger className="w-full sm:w-[160px]"><SelectValue placeholder="Academic year" /></SelectTrigger>
          <SelectContent>
            {academicYears.map((year) => (
              <SelectItem key={year._id} value={year.name}>{year.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={feeMonth} onValueChange={setFeeMonth}>
          <SelectTrigger className="w-full sm:w-[150px]"><SelectValue placeholder="Fee month" /></SelectTrigger>
          <SelectContent>
            {MONTHS.map((month) => (
              <SelectItem key={month} value={month}>{month}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={classId} onValueChange={setClassId}>
          <SelectTrigger className="w-full sm:w-[160px]"><SelectValue placeholder="Class" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All classes</SelectItem>
            {classes.map((item) => (
              <SelectItem key={item._id} value={item._id}>{item.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        {classIdParam && divisions.length > 0 && (
          <Select value={divisionName} onValueChange={setDivisionName}>
            <SelectTrigger className="w-full sm:w-[150px]"><SelectValue placeholder="Division" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All divisions</SelectItem>
              {divisions.map((division: any) => (
                <SelectItem key={division._id} value={division.name}>{division.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <Select value={feeType} onValueChange={setFeeType}>
          <SelectTrigger className="w-full sm:w-[160px]"><SelectValue placeholder="Fee type" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All fee types</SelectItem>
            {feeTypes.map((type) => (
              <SelectItem key={type} value={type}>{type}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={dueStatus} onValueChange={(value: typeof dueStatus) => setDueStatus(value)}>
          <SelectTrigger className="w-full sm:w-[160px]"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="outstanding">Due + Overdue</SelectItem>
            <SelectItem value="due">Due</SelectItem>
            <SelectItem value="overdue">Overdue</SelectItem>
            <SelectItem value="paid">Paid</SelectItem>
          </SelectContent>
        </Select>
        <div className="relative w-full min-w-0 sm:flex-1 sm:basis-0 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="pl-9 min-w-0"
            placeholder="Search student"
          />
        </div>
      </div>

      {errorMessage && (
        <div className="flex h-40 flex-col items-center justify-center gap-2 rounded-xl border border-destructive/30 bg-destructive/5">
          <AlertCircle className="h-8 w-8 text-destructive" />
          <p className="text-sm text-destructive px-4 text-center">{errorMessage}</p>
        </div>
      )}

      {!showInitialLoader && !errorMessage && meta?.status === 'not_applicable' && (
        <div className="flex h-40 flex-col items-center justify-center gap-2 rounded-xl border bg-muted/20">
          <CircleOff className="h-8 w-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground px-4 text-center">{meta.message}</p>
        </div>
      )}

      {!showInitialLoader && !errorMessage && meta?.status === 'no_academic_year' && (
        <div className="flex h-40 flex-col items-center justify-center gap-2 rounded-xl border bg-muted/20">
          <CircleOff className="h-8 w-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground px-4 text-center">No academic year found. Please configure an academic year first.</p>
        </div>
      )}

      {meta?.status === 'ok' && summary && (
        <div className="grid gap-3 grid-cols-2 lg:grid-cols-4 min-w-0">
          <Card className="min-w-0">
            <CardHeader className="p-3 pb-1"><CardTitle className="text-xs font-medium text-muted-foreground">Total Outstanding</CardTitle></CardHeader>
            <CardContent className="p-3 pt-0"><div className="text-lg font-bold text-destructive break-words">{formatFeeAmount(summary.totalOutstanding)}</div></CardContent>
          </Card>
          <Card className="min-w-0">
            <CardHeader className="p-3 pb-1"><CardTitle className="text-xs font-medium text-muted-foreground">Students With Due</CardTitle></CardHeader>
            <CardContent className="p-3 pt-0"><div className="text-lg font-bold">{summary.studentsWithDue}</div></CardContent>
          </Card>
          <Card className="min-w-0">
            <CardHeader className="p-3 pb-1"><CardTitle className="text-xs font-medium text-muted-foreground">Overdue Students</CardTitle></CardHeader>
            <CardContent className="p-3 pt-0"><div className="text-lg font-bold text-destructive">{summary.overdueStudents}</div></CardContent>
          </Card>
          <Card className="min-w-0">
            <CardHeader className="p-3 pb-1"><CardTitle className="text-xs font-medium text-muted-foreground">Due This Month</CardTitle></CardHeader>
            <CardContent className="p-3 pt-0"><div className="text-lg font-bold">{summary.dueThisMonth}</div></CardContent>
          </Card>
        </div>
      )}

      {showInitialLoader ? (
        <div className="flex h-40 items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : errorMessage ? null : meta?.status === 'ok' && rows.length === 0 ? (
        <div className="flex h-40 flex-col items-center justify-center gap-2 rounded-xl border bg-muted/20">
          <Users className="h-8 w-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            {dueStatus === 'paid' && 'No paid fee records found'}
            {dueStatus === 'due' && 'No due (unpaid and not overdue) records found'}
            {dueStatus === 'overdue' && 'No overdue records found'}
            {dueStatus === 'outstanding' && `No outstanding fee records for ${feeMonth}`}
          </p>
        </div>
      ) : errorMessage ? null : meta?.status === 'ok' ? (
        <>
          {isFetching && (
            <p className="text-xs text-muted-foreground">Refreshing results…</p>
          )}
          <div className="md:hidden space-y-3">
            {rows.map((row) => (
              <div key={`${row.studentId}-${row.feeStructureId}`} className="min-w-0 rounded-lg border bg-background p-3 space-y-2">
                <div className="flex items-start justify-between gap-2 min-w-0">
                  <div className="min-w-0">
                    <p className="font-semibold break-words">{row.studentName}</p>
                    <p className="text-xs text-muted-foreground break-words">{row.admissionNo} · {row.className}{row.divisionName ? `-${row.divisionName}` : ''}</p>
                  </div>
                  <Badge variant="outline" className={statusBadge(row.status)}>{row.status}</Badge>
                </div>
                <div className="grid grid-cols-2 gap-2 text-sm min-w-0">
                  <div className="min-w-0"><p className="text-xs text-muted-foreground">Fee</p><p className="break-words">{row.title}</p></div>
                  <div className="min-w-0"><p className="text-xs text-muted-foreground">Month</p><p>{row.feeMonth}</p></div>
                  <div className="min-w-0"><p className="text-xs text-muted-foreground">Total</p><p className="break-words">{formatFeeAmount(row.totalFee)}</p></div>
                  <div className="min-w-0"><p className="text-xs text-muted-foreground">Due</p><p className="font-semibold text-destructive break-words">{formatFeeAmount(row.amountDue)}</p></div>
                </div>
                <p className="text-xs text-muted-foreground">Due date {formatDueDate(row.dueDate)}</p>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" size="sm" variant="outline" onClick={() => setDetailRow(row)}>View</Button>
                  {canCreate && row.status !== 'paid' && !row.invoiceId && (
                    <Button type="button" size="sm" variant="outline" onClick={() => handleGenerateInvoice(row)} disabled={createInvoice.isPending}>
                      Invoice
                    </Button>
                  )}
                  {canCreate && row.status !== 'paid' && (
                    <Button type="button" size="sm" onClick={() => handleRecordPayment(row)}>Pay</Button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="hidden md:block min-w-0 rounded-xl border overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/40">
                    <th className="px-4 py-3 text-left font-medium text-muted-foreground">Student</th>
                    <th className="px-4 py-3 text-left font-medium text-muted-foreground">Admission No</th>
                    <th className="px-4 py-3 text-left font-medium text-muted-foreground">Class</th>
                    <th className="px-4 py-3 text-left font-medium text-muted-foreground">Fee Month</th>
                    <th className="px-4 py-3 text-left font-medium text-muted-foreground">Fee Type</th>
                    <th className="px-4 py-3 text-right font-medium text-muted-foreground">Total Fee</th>
                    <th className="px-4 py-3 text-right font-medium text-muted-foreground">Paid</th>
                    <th className="px-4 py-3 text-right font-medium text-muted-foreground">Amount Due</th>
                    <th className="px-4 py-3 text-left font-medium text-muted-foreground">Due Date</th>
                    <th className="px-4 py-3 text-left font-medium text-muted-foreground">Status</th>
                    <th className="px-4 py-3 text-right font-medium text-muted-foreground">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {rows.map((row) => (
                    <tr key={`${row.studentId}-${row.feeStructureId}`} className="hover:bg-muted/20">
                      <td className="px-4 py-3 font-medium">{row.studentName}</td>
                      <td className="px-4 py-3 text-muted-foreground">{row.admissionNo}</td>
                      <td className="px-4 py-3">{row.className}{row.divisionName ? `-${row.divisionName}` : ''}</td>
                      <td className="px-4 py-3">{row.feeMonth}</td>
                      <td className="px-4 py-3">{row.feeType || row.title}</td>
                      <td className="px-4 py-3 text-right">{formatFeeAmount(row.totalFee)}</td>
                      <td className="px-4 py-3 text-right">{formatFeeAmount(row.amountPaid)}</td>
                      <td className="px-4 py-3 text-right font-semibold text-destructive">{formatFeeAmount(row.amountDue)}</td>
                      <td className="px-4 py-3">{formatDueDate(row.dueDate)}</td>
                      <td className="px-4 py-3"><Badge variant="outline" className={statusBadge(row.status)}>{row.status}</Badge></td>
                      <td className="px-4 py-3 text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-8 w-8"><MoreHorizontal className="h-4 w-4" /></Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => setDetailRow(row)}>View Details</DropdownMenuItem>
                            {canCreate && row.status !== 'paid' && !row.invoiceId && (
                              <DropdownMenuItem onClick={() => handleGenerateInvoice(row)}>Generate Invoice</DropdownMenuItem>
                            )}
                            {canCreate && row.status !== 'paid' && (
                              <DropdownMenuItem onClick={() => handleRecordPayment(row)}>Record Payment</DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {meta.pagination && meta.pagination.total > 0 && (
            <EnhancedPagination
              simple
              currentPage={meta.pagination.page}
              totalPages={meta.pagination.pages}
              totalItems={meta.pagination.total}
              itemsPerPage={meta.pagination.limit}
              onPageChange={setPage}
            />
          )}
        </>
      ) : null}

      <Dialog open={Boolean(detailRow)} onOpenChange={(open) => { if (!open) setDetailRow(null); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Fee details</DialogTitle>
            <DialogDescription>Applicable fee minus valid payments for this student and month.</DialogDescription>
          </DialogHeader>
          {detailRow && (
            <div className="space-y-3 text-sm min-w-0">
              <p className="font-semibold break-words">{detailRow.studentName}</p>
              <p className="text-muted-foreground break-words">{detailRow.admissionNo} · {detailRow.className}{detailRow.divisionName ? `-${detailRow.divisionName}` : ''}</p>
              <div className="grid grid-cols-2 gap-2">
                <div><p className="text-xs text-muted-foreground">Fee</p><p className="break-words">{detailRow.title}</p></div>
                <div><p className="text-xs text-muted-foreground">Month</p><p>{detailRow.feeMonth}</p></div>
                <div><p className="text-xs text-muted-foreground">Total</p><p>{formatFeeAmount(detailRow.totalFee)}</p></div>
                <div><p className="text-xs text-muted-foreground">Paid</p><p>{formatFeeAmount(detailRow.amountPaid)}</p></div>
                <div><p className="text-xs text-muted-foreground">Amount due</p><p className="font-semibold text-destructive">{formatFeeAmount(detailRow.amountDue)}</p></div>
                <div><p className="text-xs text-muted-foreground">Due date</p><p>{formatDueDate(detailRow.dueDate)}</p></div>
              </div>
              {detailRow.invoiceNo && (
                <p className="text-xs text-muted-foreground">Invoice {detailRow.invoiceNo} ({detailRow.invoiceStatus})</p>
              )}
            </div>
          )}
          <DialogFooter className="flex flex-col-reverse sm:flex-row gap-2">
            {canCreate && detailRow && detailRow.status !== 'paid' && !detailRow.invoiceId && (
              <Button type="button" variant="outline" onClick={() => handleGenerateInvoice(detailRow, true)} disabled={createInvoice.isPending}>
                Invoice all unpaid
              </Button>
            )}
            {canCreate && detailRow && detailRow.status !== 'paid' && (
              <Button type="button" onClick={() => { handleRecordPayment(detailRow); setDetailRow(null); }}>
                Record Payment
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
