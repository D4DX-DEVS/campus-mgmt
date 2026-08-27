import { useEffect, useState } from 'react';
import { Download, FileText, Loader2, MoreHorizontal, Printer, Search } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { EnhancedPagination } from '@/components/ui/enhanced-pagination';
import { useCancelInvoice, useInvoices } from '@/hooks/useFees';
import { Invoice, invoiceService } from '@/services/invoiceService';
import { downloadInvoicePdf, printInvoicePdf } from '@/utils/receiptGenerator';
import { AcademicYear } from '@/services/academicYearService';
import { useToast } from '@/hooks/use-toast';
import type { FeeCollectPrefill } from './types';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const PAGE_SIZE = 10;

const statusClass = (invoice: Invoice) => {
  if (invoice.status === 'paid') return 'border-green-200 bg-green-50 text-green-700';
  if (invoice.status === 'cancelled') return 'border-slate-200 bg-slate-50 text-slate-700';
  if (invoice.derivedOverdue) return 'border-red-200 bg-red-50 text-red-700';
  return 'border-amber-200 bg-amber-50 text-amber-800';
};

const statusLabel = (invoice: Invoice) => {
  if (invoice.status === 'issued' && invoice.derivedOverdue) return 'overdue';
  return invoice.status;
};

const formatDate = (value?: string) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

interface InvoicesTabProps {
  formatFeeAmount: (amount: number) => string;
  classes: Array<{ _id: string; name: string }>;
  academicYears: AcademicYear[];
  effectiveBranchId?: string;
  defaultAcademicYear: string;
  canCreate: boolean;
  canUpdate: boolean;
  onRecordPayment: (prefill: FeeCollectPrefill) => void;
}

export const InvoicesTab = ({
  formatFeeAmount,
  classes,
  academicYears,
  effectiveBranchId,
  defaultAcademicYear,
  canCreate,
  canUpdate,
  onRecordPayment,
}: InvoicesTabProps) => {
  const { toast } = useToast();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [academicYear, setAcademicYear] = useState(defaultAcademicYear);
  const [feeMonth, setFeeMonth] = useState('all');
  const [classId, setClassId] = useState('all');
  const [page, setPage] = useState(1);
  const [viewInvoice, setViewInvoice] = useState<Invoice | null>(null);
  const [cancelInvoice, setCancelInvoice] = useState<Invoice | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [pdfBusy, setPdfBusy] = useState(false);

  const cancelMutation = useCancelInvoice();

  useEffect(() => {
    if (defaultAcademicYear && !academicYear) setAcademicYear(defaultAcademicYear);
  }, [defaultAcademicYear, academicYear]);

  useEffect(() => { setPage(1); }, [search, status, academicYear, feeMonth, classId]);

  const { data: response, isLoading } = useInvoices({
    search: search.trim() || undefined,
    status: status !== 'all' ? status : undefined,
    academicYear: academicYear || undefined,
    feeMonth: feeMonth !== 'all' ? feeMonth : undefined,
    classId: classId !== 'all' ? classId : undefined,
    page,
    limit: PAGE_SIZE,
    branchId: effectiveBranchId,
  });

  const invoices = response?.data || [];
  const pagination = response?.pagination;

  const runPdf = async (invoice: Invoice, mode: 'download' | 'print' | 'view') => {
    setPdfBusy(true);
    try {
      const pdfResponse = await invoiceService.getPdfData(invoice._id);
      if (!pdfResponse.data) throw new Error('Missing invoice PDF data');
      if (mode === 'print') {
        await printInvoicePdf(pdfResponse.data);
      } else {
        await downloadInvoicePdf(pdfResponse.data);
      }
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error?.message || 'Unable to generate invoice PDF',
        variant: 'destructive',
      });
    } finally {
      setPdfBusy(false);
    }
  };

  const handlePay = (invoice: Invoice) => {
    onRecordPayment({
      student: {
        _id: invoice.studentId,
        name: invoice.studentName,
        admissionNo: invoice.admissionNo,
        class: invoice.className,
        classId: invoice.classId,
        section: invoice.divisionName,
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
  };

  const handleCancel = async () => {
    if (!cancelInvoice || !cancelReason.trim()) return;
    try {
      await cancelMutation.mutateAsync({ id: cancelInvoice._id, reason: cancelReason.trim() });
      setCancelInvoice(null);
      setCancelReason('');
      setViewInvoice(null);
    } catch {
      // toast handled by mutation
    }
  };

  return (
    <div className="space-y-4 min-w-0">
      <div>
        <h2 className="text-lg font-semibold">Invoices</h2>
        <p className="text-sm text-muted-foreground">Billing snapshots. Payment still uses the existing fee collection flow and receipt.</p>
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
            <SelectItem value="all">All months</SelectItem>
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
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-full sm:w-[150px]"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="issued">Issued</SelectItem>
            <SelectItem value="overdue">Overdue</SelectItem>
            <SelectItem value="paid">Paid</SelectItem>
            <SelectItem value="cancelled">Cancelled</SelectItem>
          </SelectContent>
        </Select>
        <div className="relative w-full min-w-0 sm:flex-1 sm:basis-0 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(event) => setSearch(event.target.value)} className="pl-9 min-w-0" placeholder="Search invoice or student" />
        </div>
      </div>

      {isLoading ? (
        <div className="flex h-40 items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : invoices.length === 0 ? (
        <div className="flex h-40 flex-col items-center justify-center gap-2 rounded-xl border bg-muted/20">
          <FileText className="h-8 w-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">No invoices found</p>
        </div>
      ) : (
        <>
          <div className="md:hidden space-y-3">
            {invoices.map((invoice) => (
              <div key={invoice._id} className="min-w-0 rounded-lg border bg-background p-3 space-y-2">
                <div className="flex items-start justify-between gap-2 min-w-0">
                  <div className="min-w-0">
                    <p className="font-semibold break-words">{invoice.invoiceNo}</p>
                    <p className="text-sm break-words">{invoice.studentName}</p>
                    <p className="text-xs text-muted-foreground break-words">{invoice.className}{invoice.divisionName ? `-${invoice.divisionName}` : ''} · {invoice.feeMonth}</p>
                  </div>
                  <Badge variant="outline" className={statusClass(invoice)}>{statusLabel(invoice)}</Badge>
                </div>
                <p className="text-sm font-semibold break-words">{formatFeeAmount(invoice.totalAmount)}</p>
                <p className="text-xs text-muted-foreground">Due {formatDate(invoice.dueDate)}</p>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" size="sm" variant="outline" onClick={() => setViewInvoice(invoice)}>View</Button>
                  <Button type="button" size="sm" variant="outline" disabled={pdfBusy} onClick={() => runPdf(invoice, 'download')}>
                    <Download className="h-3.5 w-3.5 mr-1" />PDF
                  </Button>
                  {canCreate && invoice.status === 'issued' && (
                    <Button type="button" size="sm" onClick={() => handlePay(invoice)}>Pay</Button>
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
                    <th className="px-4 py-3 text-left font-medium text-muted-foreground">Invoice No</th>
                    <th className="px-4 py-3 text-left font-medium text-muted-foreground">Student</th>
                    <th className="px-4 py-3 text-left font-medium text-muted-foreground">Class</th>
                    <th className="px-4 py-3 text-left font-medium text-muted-foreground">Fee Month</th>
                    <th className="px-4 py-3 text-right font-medium text-muted-foreground">Total</th>
                    <th className="px-4 py-3 text-left font-medium text-muted-foreground">Status</th>
                    <th className="px-4 py-3 text-left font-medium text-muted-foreground">Due Date</th>
                    <th className="px-4 py-3 text-right font-medium text-muted-foreground">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {invoices.map((invoice) => (
                    <tr key={invoice._id} className="hover:bg-muted/20">
                      <td className="px-4 py-3 font-mono text-xs">{invoice.invoiceNo}</td>
                      <td className="px-4 py-3">{invoice.studentName}</td>
                      <td className="px-4 py-3">{invoice.className}{invoice.divisionName ? `-${invoice.divisionName}` : ''}</td>
                      <td className="px-4 py-3">{invoice.feeMonth}</td>
                      <td className="px-4 py-3 text-right font-semibold">{formatFeeAmount(invoice.totalAmount)}</td>
                      <td className="px-4 py-3"><Badge variant="outline" className={statusClass(invoice)}>{statusLabel(invoice)}</Badge></td>
                      <td className="px-4 py-3">{formatDate(invoice.dueDate)}</td>
                      <td className="px-4 py-3 text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-8 w-8"><MoreHorizontal className="h-4 w-4" /></Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => setViewInvoice(invoice)}>View</DropdownMenuItem>
                            <DropdownMenuItem disabled={pdfBusy} onClick={() => runPdf(invoice, 'download')}>Download</DropdownMenuItem>
                            <DropdownMenuItem disabled={pdfBusy} onClick={() => runPdf(invoice, 'print')}>
                              <Printer className="h-4 w-4 mr-2" />Print
                            </DropdownMenuItem>
                            {canCreate && invoice.status === 'issued' && (
                              <DropdownMenuItem onClick={() => handlePay(invoice)}>Record Payment</DropdownMenuItem>
                            )}
                            {canUpdate && invoice.status === 'issued' && (
                              <DropdownMenuItem onClick={() => { setCancelInvoice(invoice); setCancelReason(''); }}>Cancel</DropdownMenuItem>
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

          {pagination && pagination.total > 0 && (
            <EnhancedPagination
              simple
              currentPage={pagination.page}
              totalPages={pagination.pages}
              totalItems={pagination.total}
              itemsPerPage={pagination.limit}
              onPageChange={setPage}
            />
          )}
        </>
      )}

      <Dialog open={Boolean(viewInvoice)} onOpenChange={(open) => { if (!open) setViewInvoice(null); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{viewInvoice?.invoiceNo}</DialogTitle>
            <DialogDescription>Invoice snapshot. Amounts do not change if the fee structure is edited later.</DialogDescription>
          </DialogHeader>
          {viewInvoice && (
            <div className="space-y-3 text-sm min-w-0">
              <p className="font-semibold break-words">{viewInvoice.studentName}</p>
              <p className="text-muted-foreground break-words">
                {viewInvoice.admissionNo} · {viewInvoice.className}{viewInvoice.divisionName ? `-${viewInvoice.divisionName}` : ''}
              </p>
              <p>{viewInvoice.academicYear} · {viewInvoice.feeMonth}</p>
              <div className="space-y-1 rounded-lg border p-3">
                {viewInvoice.lineItems.map((item) => (
                  <div key={item.feeStructureId} className="flex justify-between gap-3 min-w-0">
                    <span className="break-words min-w-0">{item.title}</span>
                    <span className="shrink-0">{formatFeeAmount(item.amount)}</span>
                  </div>
                ))}
                <div className="flex justify-between pt-2 border-t text-muted-foreground">
                  <span>Subtotal</span><span>{formatFeeAmount(viewInvoice.subtotal)}</span>
                </div>
                {(viewInvoice.discountAmount || 0) > 0 && (
                  <div className="flex justify-between text-green-700">
                    <span>Discount</span><span>- {formatFeeAmount(viewInvoice.discountAmount || 0)}</span>
                  </div>
                )}
                <div className="flex justify-between font-semibold">
                  <span>Total</span><span>{formatFeeAmount(viewInvoice.totalAmount)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Paid</span><span>{formatFeeAmount(viewInvoice.amountPaid || 0)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Balance</span><span>{formatFeeAmount(viewInvoice.balanceDue ?? viewInvoice.totalAmount)}</span>
                </div>
              </div>
            </div>
          )}
          <DialogFooter className="flex flex-col-reverse sm:flex-row gap-2">
            <Button type="button" variant="outline" disabled={pdfBusy} onClick={() => viewInvoice && runPdf(viewInvoice, 'download')}>Download</Button>
            <Button type="button" variant="outline" disabled={pdfBusy} onClick={() => viewInvoice && runPdf(viewInvoice, 'print')}>Print</Button>
            {canCreate && viewInvoice?.status === 'issued' && (
              <Button type="button" onClick={() => { handlePay(viewInvoice); setViewInvoice(null); }}>Record Payment</Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(cancelInvoice)} onOpenChange={(open) => { if (!open) setCancelInvoice(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Cancel invoice</DialogTitle>
            <DialogDescription>Cancelled invoices can be regenerated. Paid invoices cannot be cancelled.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label>Reason</Label>
            <Textarea value={cancelReason} onChange={(event) => setCancelReason(event.target.value)} rows={3} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setCancelInvoice(null)}>Keep</Button>
            <Button type="button" variant="destructive" disabled={!cancelReason.trim() || cancelMutation.isPending} onClick={handleCancel}>
              Cancel invoice
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
