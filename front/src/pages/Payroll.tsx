import { useState } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DataTable } from '@/components/ui/data-table';
import { Plus, Receipt, Loader2, User, Briefcase, Building2, CreditCard, Download, Eye } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { StatCard, StatGrid } from '@/components/common/StatCard';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { usePayrollEntries, useCreatePayrollEntry, usePayrollStats } from '@/hooks/usePayroll';
import { useStaff } from '@/hooks/useStaff';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { formatters } from '@/utils/exportUtils';
import { pageConfigurations } from '@/utils/pageTemplates';
import { receiptService } from '@/services/receiptService';
import { downloadPayrollReceipt } from '@/utils/receiptGenerator';
import { listStaffAction } from '@/lib/actions';
import { branchesApi } from '@/services/branches';
import { useCurrency } from '@/hooks/useCurrency';


const PayrollContent = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [filterValues, setFilterValues] = useState({});
  const { toast } = useToast();
  const { currencyCode, currencySymbol, formatCurrency } = useCurrency();

  // API hooks - only pass basic parameters
  const { data: payrollResponse, isLoading, error } = usePayrollEntries({
    page: currentPage,
    limit: itemsPerPage,
    search: searchTerm,
  });

  const { data: staffResponse } = useStaff({ limit: 100 }); // Get staff for dropdown
  const { data: statsResponse } = usePayrollStats();
  const createPayrollMutation = useCreatePayrollEntry();
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [viewingEntry, setViewingEntry] = useState<any>(null);

  const handleDownloadReceipt = async (entry: any) => {
    setDownloadingId(entry._id);
    try {
      // Try receipt config for this entry's branch first, then fall back to branch info
      let config: any = {};
      const entryBranchId = entry.branchId?._id || entry.branchId;
      try {
        const configRes = entryBranchId
          ? await receiptService.getReceiptConfigByBranch(entryBranchId)
          : await receiptService.getCurrentReceiptConfig();
        config = configRes.data;
      } catch {
        // No receipt config — build from branch details
        try {
          const branchId =
            entryBranchId ||
            JSON.parse(localStorage.getItem('auth_user') || '{}').branchId;
          if (branchId) {
            const branchRes = await branchesApi.getBranch(branchId);
            const branch = branchRes.data;
            config = {
              schoolName: branch.name,
              address: branch.address || '',
              phone: branch.phone || '',
              email: branch.email || '',
              currency: branch.currency || currencyCode,
              currencySymbol: branch.currencySymbol || currencySymbol,
            };
          }
        } catch {
          config = { schoolName: 'School', address: '', phone: '', email: '' };
        }
      }
      let authorisedSignature = '';
      try {
        const staff = await listStaffAction();
        authorisedSignature = staff.find((s) => s.category === 'authorised_signature')?.signature || '';
      } catch {
        // No signatories configured — leave the signature line blank.
      }
      await downloadPayrollReceipt({
        receiptNo: `PAY-${entry._id.slice(-8).toUpperCase()}`,
        staffName: entry.staffId?.name || entry.staffName,
        employeeId: entry.staffId?.employeeId,
        designation: entry.staffId?.designation,
        department: entry.staffId?.department,
        month: entry.month,
        year: entry.year,
        basicSalary: entry.basicSalary || 0,
        allowances: entry.allowances || 0,
        deductions: entry.deductions || 0,
        deductionDescription: entry.deductionDescription || '',
        netSalary: entry.netSalary || 0,
        paymentMethod: entry.paymentMethod,
        paymentDate: entry.paymentDate || new Date().toISOString(),
        status: entry.status,
        config: {
          schoolName: config.schoolName || 'School',
          address: config.address || '',
          phone: config.phone || '',
          email: config.email || '',
          currency: config.currency,
          currencySymbol: config.currencySymbol,
          website: config.website,
          logo: config.logo,
          footerText: config.footerText,
          authorisedSignature,
        },
      });
    } catch (error) {
      toast({ title: 'Error', description: 'Failed to generate salary slip.', variant: 'destructive' });
    } finally {
      setDownloadingId(null);
    }
  };

  // Early return if there's a critical error
  if (error && (error as any).response?.status === 401) {
    return (
      <div className="text-center py-12">
        <p className="text-destructive">Authentication error. Please log in again.</p>
      </div>
    );
  }



  const [formData, setFormData] = useState({
    staffId: '',
    month: '',
    year: new Date().getFullYear().toString(),
    paymentDate: new Date().toISOString().split('T')[0],
    allowances: '',
    deductions: '',
    deductionDescription: '',
    paymentMethod: 'bank' as 'cash' | 'bank',
  });

  const resetForm = () => {
    setFormData({
      staffId: '',
      month: '',
      year: new Date().getFullYear().toString(),
      paymentDate: new Date().toISOString().split('T')[0],
      allowances: '',
      deductions: '',
      deductionDescription: '',
      paymentMethod: 'bank',
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    try {
      await createPayrollMutation.mutateAsync({
        staffId: formData.staffId,
        month: formData.month,
        year: Number(formData.year),
        paymentDate: formData.paymentDate,
        allowances: Number(formData.allowances) || 0,
        deductions: Number(formData.deductions) || 0,
        deductionDescription: Number(formData.deductions) > 0 ? formData.deductionDescription : '',
        paymentMethod: formData.paymentMethod,
      });
      
      setIsDialogOpen(false);
      resetForm();
    } catch (error) {
      // Error handling is done in the mutation hook
    }
  };

  // Get data from API (server-side filtered and paginated)
  const payrollEntries = (payrollResponse?.data || []) as any[];
  const staff = (staffResponse?.data || []) as any[];
  const statsData = statsResponse?.data?.totalEntries !== undefined ? statsResponse.data : (statsResponse || {
    totalPaid: 0,
    thisMonthTotal: 0,
    totalEntries: 0, 
    thisMonthEntries: 0,
    totalAmountPaid: 0
  });
  const stats = statsData as { totalPaid: number; thisMonthTotal: number; totalEntries: number; thisMonthEntries: number; totalAmountPaid: number };

  const pagination = payrollResponse?.pagination;

  // Get configuration from templates
  const config = pageConfigurations.payroll;
  
  // Filter handlers
  const handleFilterChange = (values: any) => {
    setFilterValues(values);
    setCurrentPage(1);
  };

  const handleFilterReset = () => {
    setFilterValues({});
    setCurrentPage(1);
  };

  const handleItemsPerPageChange = (newItemsPerPage: number) => {
    setItemsPerPage(newItemsPerPage);
    setCurrentPage(1);
  };

  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  return (
    <div className="space-y-6">
        <PageHeader title="Payroll Management" subtitle="Manage staff salary payments" icon={Receipt}>
          <Dialog open={isDialogOpen} onOpenChange={(open) => {
            setIsDialogOpen(open);
            if (!open) resetForm();
          }}>
            <DialogTrigger asChild>
              <Button className="gap-2">
                <Plus className="w-4 h-4" />
                Process Salary
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Process Staff Salary</DialogTitle>
                <DialogDescription>
                  Enter salary details to process payroll for the selected staff member.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="staffId">Select Staff Member *</Label>
                  <Select
                    value={formData.staffId}
                    onValueChange={(value) => setFormData({ ...formData, staffId: value })}
                    required
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Choose a staff member" />
                    </SelectTrigger>
                    <SelectContent>
                      {staff?.map(s => (
                        <SelectItem key={s._id} value={s._id}>
                          {s.name} - {s.designation} ({formatCurrency(s.salary || 0)})
                        </SelectItem>
                      )) || []}
                    </SelectContent>
                  </Select>
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="paymentDate">Payment Date *</Label>
                  <Input
                    id="paymentDate"
                    type="date"
                    value={formData.paymentDate}
                    onChange={e => setFormData({ ...formData, paymentDate: e.target.value })}
                    required
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="month">Month *</Label>
                    <Select
                      value={formData.month}
                      onValueChange={(value) => setFormData({ ...formData, month: value })}
                      required
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select month" />
                      </SelectTrigger>
                      <SelectContent>
                        {months.map(month => (
                          <SelectItem key={month} value={month}>{month}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="year">Year *</Label>
                    <Input
                      id="year"
                      type="number"
                      value={formData.year}
                      onChange={e => setFormData({ ...formData, year: e.target.value })}
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="allowances">Allowances</Label>
                    <Input
                      id="allowances"
                      type="number"
                      value={formData.allowances}
                      onChange={e => setFormData({ ...formData, allowances: e.target.value })}
                      placeholder="0"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="deductions">Deductions</Label>
                    <Input
                      id="deductions"
                      type="number"
                      value={formData.deductions}
                      onChange={e => setFormData({ ...formData, deductions: e.target.value })}
                      placeholder="0"
                    />
                  </div>
                </div>

                {Number(formData.deductions) > 0 && (
                  <div className="space-y-2">
                    <Label htmlFor="deductionDescription">Deduction Reason</Label>
                    <Textarea
                      id="deductionDescription"
                      value={formData.deductionDescription}
                      onChange={e => setFormData({ ...formData, deductionDescription: e.target.value })}
                      placeholder="Describe the reason for the deduction"
                      rows={2}
                    />
                  </div>
                )}

                <div className="space-y-2">
                  <Label htmlFor="paymentMethod">Payment Method *</Label>
                  <Select
                    value={formData.paymentMethod}
                    onValueChange={(value: any) => setFormData({ ...formData, paymentMethod: value })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="bank">Bank Transfer</SelectItem>
                      <SelectItem value="cash">Cash</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {formData.staffId && (
                  <div className="p-4 bg-muted rounded-lg">
                    <p className="text-sm font-medium mb-2">Salary Calculation:</p>
                    <div className="space-y-1 text-sm">
                      <div className="flex justify-between">
                        <span>Basic Salary:</span>
                        <span>{formatCurrency(staff?.find(s => s._id === formData.staffId)?.salary || 0)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Allowances:</span>
                        <span className="text-green-600">+{formatCurrency(Number(formData.allowances) || 0)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Deductions:</span>
                        <span className="text-destructive">-{formatCurrency(Number(formData.deductions) || 0)}</span>
                      </div>
                      {Number(formData.deductions) > 0 && formData.deductionDescription && (
                        <div className="text-xs text-muted-foreground italic pt-1">
                          Reason: {formData.deductionDescription}
                        </div>
                      )}
                      <div className="flex justify-between font-bold pt-2 border-t">
                        <span>Net Salary:</span>
                        <span>{formatCurrency((staff?.find(s => s._id === formData.staffId)?.salary || 0) + (Number(formData.allowances) || 0) - (Number(formData.deductions) || 0))}</span>
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={createPayrollMutation.isPending}>
                    {createPayrollMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                    Process Salary
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </PageHeader>

        <StatGrid columns={3}>
          <StatCard label="Total Paid" value={formatCurrency(stats.totalPaid || stats.totalAmountPaid || 0)} icon={CreditCard} tone="green" sub={`${stats.totalEntries || 0} entries`} />
          <StatCard label="This Month" value={formatCurrency(stats.thisMonthTotal || 0)} icon={Receipt} tone="blue" sub={`${stats.thisMonthEntries || 0} staff paid`} />
          <StatCard label="Active Staff" value={staff?.length || 0} icon={User} tone="purple" sub="total staff members" />
        </StatGrid>

        <DataTable
          searchPlaceholder="Search by staff name or month..."
          searchValue={searchTerm}
          onSearchChange={setSearchTerm}
          filters={config.filters}
          filterValues={filterValues}
          onFilterChange={handleFilterChange}
          onFilterReset={handleFilterReset}
          exportConfig={{
            filename: 'payroll',
            columns: config.exportColumns.map(col => ({
              ...col,
              formatter: col.formatter ? formatters[col.formatter] : undefined
            }))
          }}
          pagination={{
            currentPage,
            totalPages: pagination?.pages || 1,
            totalItems: pagination?.total || 0,
            itemsPerPage,
            onPageChange: setCurrentPage,
            onItemsPerPageChange: handleItemsPerPageChange
          }}
          data={payrollEntries}
          isLoading={isLoading}
          error={error}
          emptyState={{
            icon: <Receipt className="w-12 h-12 text-muted-foreground mx-auto mb-4" />,
            message: "No payroll entries found"
          }}
        >
          <div className="grid gap-4">
            {payrollEntries?.map(entry => (
              <Card key={entry._id}>
                <CardContent className="p-4">
                  <div className="space-y-3">
                    {/* Header: Name, Period, Status */}
                    <div className="flex flex-wrap justify-between items-start gap-2">
                      <div className="flex items-center gap-3">
                        <h3 className="font-semibold text-lg">{entry.staffId?.name || entry.staffName}</h3>
                        <span className="text-sm text-muted-foreground">{entry.month} {entry.year}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant={entry.status === 'paid' ? 'default' : 'secondary'}>
                          {entry.status === 'paid' ? 'Paid' : 'Pending'}
                        </Badge>
                        <Badge variant="outline" className="gap-1">
                          <CreditCard className="w-3 h-3" />
                          {entry.paymentMethod === 'bank' ? 'Bank Transfer' : 'Cash'}
                        </Badge>
                        <Button
                          size="sm"
                          variant="outline"
                          className="gap-1 h-7 text-xs"
                          onClick={() => handleDownloadReceipt(entry)}
                          disabled={downloadingId === entry._id}
                        >
                          {downloadingId === entry._id
                            ? <Loader2 className="w-3 h-3 animate-spin" />
                            : <Download className="w-3 h-3" />}
                          Salary Slip
                        </Button>
                      </div>
                    </div>

                    {/* Essential summary: net salary + View Details */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t">
                      <div>
                        <span className="text-sm text-muted-foreground">Net Salary:</span>
                        <span className="ml-2 text-lg font-bold text-primary">{formatCurrency(entry.netSalary || 0)}</span>
                      </div>
                      <Button size="sm" variant="outline" className="gap-1 h-8" onClick={() => setViewingEntry(entry)}>
                        <Eye className="w-3.5 h-3.5" /> View Details
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </DataTable>

        {/* Details dialog — employee info, full salary breakdown, deduction reason */}
        <Dialog open={!!viewingEntry} onOpenChange={(v) => !v && setViewingEntry(null)}>
          <DialogContent className="max-w-md">
            {viewingEntry && (
              <>
                <DialogHeader>
                  <DialogTitle className="break-words">{viewingEntry.staffId?.name || viewingEntry.staffName}</DialogTitle>
                  <DialogDescription>{viewingEntry.month} {viewingEntry.year}</DialogDescription>
                </DialogHeader>
                <div className="space-y-3 text-sm">
                  <div className="flex flex-wrap gap-3 text-muted-foreground">
                    {viewingEntry.staffId?.employeeId && (
                      <div className="flex items-center gap-1 min-w-0"><User className="w-3.5 h-3.5 shrink-0" /><span className="break-words">ID: <span className="font-medium text-foreground">{viewingEntry.staffId.employeeId}</span></span></div>
                    )}
                    {viewingEntry.staffId?.designation && (
                      <div className="flex items-center gap-1 min-w-0"><Briefcase className="w-3.5 h-3.5 shrink-0" /><span className="font-medium text-foreground break-words">{viewingEntry.staffId.designation}</span></div>
                    )}
                    {viewingEntry.staffId?.department && (
                      <div className="flex items-center gap-1 min-w-0"><Building2 className="w-3.5 h-3.5 shrink-0" /><span className="font-medium text-foreground break-words">{viewingEntry.staffId.department}</span></div>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-3 pt-2 border-t">
                    <div><p className="text-xs text-muted-foreground">Basic</p><p className="font-medium break-words">{formatCurrency(viewingEntry.basicSalary || 0)}</p></div>
                    <div><p className="text-xs text-muted-foreground">Allowances</p><p className="font-medium text-green-600 break-words">+{formatCurrency(viewingEntry.allowances || 0)}</p></div>
                    <div><p className="text-xs text-muted-foreground">Deductions</p><p className="font-medium text-destructive break-words">-{formatCurrency(viewingEntry.deductions || 0)}</p></div>
                    <div><p className="text-xs text-muted-foreground">Net Salary</p><p className="font-bold text-primary break-words">{formatCurrency(viewingEntry.netSalary || 0)}</p></div>
                    <div><p className="text-xs text-muted-foreground">Payment Method</p><p className="font-medium break-words">{viewingEntry.paymentMethod === 'bank' ? 'Bank Transfer' : 'Cash'}</p></div>
                    <div><p className="text-xs text-muted-foreground">Paid On</p><p className="font-medium break-words">{viewingEntry.paymentDate ? new Date(viewingEntry.paymentDate).toLocaleDateString() : 'N/A'}</p></div>
                  </div>
                  <div>
                    <Badge variant={viewingEntry.status === 'paid' ? 'default' : 'secondary'}>{viewingEntry.status === 'paid' ? 'Paid' : 'Pending'}</Badge>
                  </div>
                  {viewingEntry.deductions > 0 && viewingEntry.deductionDescription && (
                    <div className="pt-1"><p className="text-xs text-muted-foreground">Deduction reason</p><p className="break-words">{viewingEntry.deductionDescription}</p></div>
                  )}
                </div>
                <DialogFooter>
                  <Button
                    size="sm"
                    variant="outline"
                    className="gap-1"
                    disabled={downloadingId === viewingEntry._id}
                    onClick={() => handleDownloadReceipt(viewingEntry)}
                  >
                    {downloadingId === viewingEntry._id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                    Salary Slip
                  </Button>
                </DialogFooter>
              </>
            )}
          </DialogContent>
        </Dialog>
    </div>
  );
};

const Payroll = () => {
  return (
    <ErrorBoundary>
      <AppLayout>
        <PayrollContent />
      </AppLayout>
    </ErrorBoundary>
  );
};

export default Payroll;
