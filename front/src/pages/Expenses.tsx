import { useState, useCallback, useMemo } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DataTable } from '@/components/ui/data-table';
import { Checkbox } from '@/components/ui/checkbox';
import { BulkActionBar } from '@/components/ui/bulk-action-bar';
import { useConfirmation } from '@/hooks/useConfirmation';
import { useRowSelection } from '@/hooks/useRowSelection';
import { Plus, FileText, Trash2, Loader2, Printer, Pencil, Wallet, CalendarDays, BarChart3, Share2, MoreHorizontal, Eye } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import { useExpenses, useCreateExpense, useDeleteExpense, useUpdateExpense, useExpenseStats } from '@/hooks/useExpenses';
import { useExpenseCategories, useCreateExpenseCategory } from '@/hooks/useExpenseCategories';
import { QuickAddDialog, type QuickAddField } from '@/components/common/QuickAddDialog';
import { StatCard, StatGrid } from '@/components/common/StatCard';
import { PageHeader } from '@/components/layout/PageHeader';
import { userHasAccess } from '@/utils/accessControl';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { useCurrency } from '@/hooks/useCurrency';
import { formatters } from '@/utils/exportUtils';
import { downloadExpenseVoucher, shareExpenseVoucher, shareExpenseVouchers } from '@/utils/receiptGenerator';
import { expenseService } from '@/services/expenseService';
import { receiptService } from '@/services/receiptService';
import { branchesApi } from '@/services/branches';
import { listStaffAction } from '@/lib/actions';


const ExpensesContent = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState('');
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [filterValues, setFilterValues] = useState({});
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [sharingId, setSharingId] = useState<string | null>(null);
  const [bulkSharing, setBulkSharing] = useState(false);
  const [viewingExpense, setViewingExpense] = useState<any>(null);
  const selection = useRowSelection<any>((expense) => expense._id);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<any>(null);
  const [editFormData, setEditFormData] = useState({
    date: '',
    month: '',
    year: '',
    category: '',
    description: '',
    amount: '',
    paymentMethod: 'bank' as 'cash' | 'bank',
    remarks: '',
  });
  const { toast } = useToast();
  const { user } = useAuth();
  const { confirm, ConfirmationComponent } = useConfirmation();
  const { currencyCode, currencySymbol, formatCurrency } = useCurrency();

  // Debounce search to prevent excessive API calls
  const debounceSearch = useCallback((term: string) => {
    const timer = setTimeout(() => {
      setDebouncedSearchTerm(term);
      setCurrentPage(1); // Reset to first page on search
    }, 500);
    return () => clearTimeout(timer);
  }, []);

  // Update debounced search when searchTerm changes
  useMemo(() => {
    const cleanup = debounceSearch(searchTerm);
    return cleanup;
  }, [searchTerm, debounceSearch]);

  // API hooks with debounced search - only pass basic parameters
  const { data: expensesResponse, isLoading, error } = useExpenses({
    page: currentPage,
    limit: itemsPerPage,
    search: debouncedSearchTerm,
  });

  const { data: statsResponse } = useExpenseStats();
  const { data: categoriesResponse } = useExpenseCategories({ status: 'active', limit: 100 });
  const createExpenseMutation = useCreateExpense();
  const deleteExpenseMutation = useDeleteExpense();
  const updateExpenseMutation = useUpdateExpense();



  // Early return if there's a critical error
  if (error && (error as any).response?.status === 401) {
    return (
      <div className="text-center py-12">
        <p className="text-destructive">Authentication error. Please log in again.</p>
      </div>
    );
  }



  const [formData, setFormData] = useState({
    date: new Date().toISOString().split('T')[0],
    month: new Date().toLocaleString('en-US', { month: 'long' }),
    year: new Date().getFullYear().toString(),
    category: '',
    description: '',
    amount: '',
    paymentMethod: 'bank' as 'cash' | 'bank',
    remarks: '',
  });

  const resetForm = () => {
    setFormData({
      date: new Date().toISOString().split('T')[0],
      month: new Date().toLocaleString('en-US', { month: 'long' }),
      year: new Date().getFullYear().toString(),
      category: '',
      description: '',
      amount: '',
      paymentMethod: 'bank',
      remarks: '',
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Basic validation
    if (!formData.category) {
      toast({
        title: 'Validation Error',
        description: 'Please select a category',
        variant: 'destructive',
      });
      return;
    }

    if (!formData.description.trim()) {
      toast({
        title: 'Validation Error', 
        description: 'Please enter a description',
        variant: 'destructive',
      });
      return;
    }

    if (!formData.amount || Number(formData.amount) <= 0) {
      toast({
        title: 'Validation Error',
        description: 'Please enter a valid amount',
        variant: 'destructive',
      });
      return;
    }
    
    try {
      await createExpenseMutation.mutateAsync({
        date: formData.date,
        month: formData.month,
        year: Number(formData.year),
        category: formData.category,
        description: formData.description,
        amount: Number(formData.amount),
        paymentMethod: formData.paymentMethod,
        approvedBy: user?.name || 'System',
        remarks: formData.remarks,
      });
      
      setIsDialogOpen(false);
      resetForm();
    } catch (error) {
      console.error('Form submission error:', error);
      // Error handling is done in the mutation hook
    }
  };

  const handleDelete = (id: string, description: string) => {
    confirm(
      {
        title: 'Delete Expense',
        description: `Are you sure you want to delete the expense "${description}"? This action cannot be undone.`,
        confirmText: 'Delete',
        variant: 'destructive'
      },
      async () => {
        try {
          await deleteExpenseMutation.mutateAsync(id);
        } catch (error) {
          // Error handling is done in the mutation hook
        }
      }
    );
  };

  const handleEdit = (expense: any) => {
    setEditingExpense(expense);
    setEditFormData({
      date: expense.date ? new Date(expense.date).toISOString().split('T')[0] : '',
      month: expense.month || '',
      year: expense.year ? String(expense.year) : '',
      category: expense.category || '',
      description: expense.description || '',
      amount: expense.amount ? String(expense.amount) : '',
      paymentMethod: expense.paymentMethod || 'bank',
      remarks: expense.remarks || '',
    });
    setIsEditDialogOpen(true);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingExpense) return;

    if (!editFormData.category) {
      toast({ title: 'Validation Error', description: 'Please select a category', variant: 'destructive' });
      return;
    }
    if (!editFormData.description.trim()) {
      toast({ title: 'Validation Error', description: 'Please enter a description', variant: 'destructive' });
      return;
    }
    if (!editFormData.amount || Number(editFormData.amount) <= 0) {
      toast({ title: 'Validation Error', description: 'Please enter a valid amount', variant: 'destructive' });
      return;
    }

    try {
      await updateExpenseMutation.mutateAsync({
        id: editingExpense._id,
        data: {
          date: editFormData.date,
          month: editFormData.month,
          year: Number(editFormData.year),
          category: editFormData.category,
          description: editFormData.description,
          amount: Number(editFormData.amount),
          paymentMethod: editFormData.paymentMethod,
          remarks: editFormData.remarks,
        },
      });
      setIsEditDialogOpen(false);
      setEditingExpense(null);
    } catch (error) {
      // Error handling is done in the mutation hook
    }
  };

  const buildVoucherPayload = async (expense: any) => {
    let config: any = {};
    const expenseBranchId = expense.branchId?._id || expense.branchId;
    try {
      const configRes = expenseBranchId
        ? await receiptService.getReceiptConfigByBranch(expenseBranchId)
        : await receiptService.getCurrentReceiptConfig();
      config = configRes.data;
    } catch {
      try {
        const branchId =
          expenseBranchId ||
          JSON.parse(localStorage.getItem('auth_user') || '{}').branchId;
        if (branchId) {
          const branchRes = await branchesApi.getBranch(branchId);
          const branch = branchRes.data;
          config = {
            schoolName: branch.name,
            address: branch.address || '',
            phone: branch.phone || '',
            email: branch.email || '',
            currency: branch.currency || 'BHD',
            currencySymbol: branch.currencySymbol || 'BHD',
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
    return {
      voucherNo: expense.voucherNo,
      date: expense.date,
      month: expense.month,
      year: expense.year,
      category: expense.category,
      description: expense.description,
      amount: expense.amount,
      paymentMethod: expense.paymentMethod,
      approvedBy: expense.approvedBy,
      remarks: expense.remarks,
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
    };
  };

  const handlePrintVoucher = async (expense: any) => {
    setDownloadingId(expense._id);
    try {
      const payload = await buildVoucherPayload(expense);
      await downloadExpenseVoucher(payload);
      toast({ title: 'Success', description: 'Voucher downloaded successfully' });
    } catch (error) {
      toast({ title: 'Error', description: 'Something went wrong while generating the voucher. Please try again.', variant: 'destructive' });
    } finally {
      setDownloadingId(null);
    }
  };

  const handleShareVoucher = async (expense: any) => {
    setSharingId(expense._id);
    try {
      const payload = await buildVoucherPayload(expense);
      await shareExpenseVoucher(payload);
    } catch (error) {
      toast({ title: 'Error', description: 'Something went wrong while sharing the voucher. Please try again.', variant: 'destructive' });
    } finally {
      setSharingId(null);
    }
  };

  const handleBulkShareVouchers = async () => {
    const selected = expenses.filter((expense) => selection.selectedKeys.includes(expense._id));
    if (selected.length === 0) return;
    setBulkSharing(true);
    try {
      const payloads = await Promise.all(selected.map(buildVoucherPayload));
      await shareExpenseVouchers(payloads);
      selection.clear();
    } catch (error) {
      toast({ title: 'Error', description: 'Something went wrong while sharing the vouchers. Please try again.', variant: 'destructive' });
    } finally {
      setBulkSharing(false);
    }
  };

  // Get data from API (server-side filtered and paginated)
  const expenses = (expensesResponse?.data || []) as any[];
  const categories = (categoriesResponse?.data || []) as any[];

  const createExpenseCategoryMutation = useCreateExpenseCategory();
  const canAddCategory = userHasAccess(user, { module: 'expenses', action: 'create' });
  const [categoryQuickAddOpen, setCategoryQuickAddOpen] = useState(false);
  const EXPENSE_CATEGORY_FIELDS: QuickAddField[] = [
    { key: 'name', label: 'Category Name', required: true, placeholder: 'e.g. Maintenance' },
  ];
  const handleAddExpenseCategory = async (values: Record<string, string>) => {
    const name = (values.name || '').trim();
    if (!name) return;
    try {
      const response = await createExpenseCategoryMutation.mutateAsync({ name, status: 'active' } as any);
      const createdName = (response as any)?.data?.name || name;
      setFormData((prev) => ({ ...prev, category: createdName }));
      setCategoryQuickAddOpen(false);
    } catch {
      // Error toast handled by the mutation hook.
    }
  };
  const statsData = statsResponse?.data?.totalExpenses ? statsResponse.data : (statsResponse || {
    totalExpenses: { total: 0, count: 0 }, 
    monthlyExpenses: { total: 0, count: 0 },
    yearlyExpenses: { total: 0, count: 0 }
  });
  const stats = statsData as { totalExpenses: { total: number; count: number }; monthlyExpenses: { total: number; count: number }; yearlyExpenses: { total: number; count: number } };
  const pagination = expensesResponse?.pagination;

  // Filter configuration
  const filterOptions = [
    {
      key: 'category',
      label: 'Category',
      type: 'select' as const,
      options: categories.length > 0 
        ? categories.map((category: any) => ({ value: category.name, label: category.name }))
        : [
            { value: 'salary', label: 'Salary' },
            { value: 'maintenance', label: 'Maintenance' },
            { value: 'utilities', label: 'Utilities' },
            { value: 'supplies', label: 'Supplies' },
            { value: 'transport', label: 'Transport' },
            { value: 'other', label: 'Other' }
          ]
    },
    {
      key: 'paymentMethod',
      label: 'Payment Method',
      type: 'select' as const,
      options: [
        { value: 'cash', label: 'Cash' },
        { value: 'bank', label: 'Bank Transfer' }
      ]
    },
    {
      key: 'date',
      label: 'Date Range',
      type: 'dateRange' as const
    },
    {
      key: 'amount',
      label: 'Amount Range',
      type: 'number' as const,
      placeholder: 'Minimum amount'
    }
  ];

  // Export columns configuration
  const exportColumns = [
    { key: 'voucherNo', label: 'Voucher No' },
    { key: 'date', label: 'Date', formatter: formatters.date },
    { key: 'category', label: 'Category', formatter: formatters.capitalize },
    { key: 'description', label: 'Description' },
    { key: 'amount', label: `Amount (${currencyCode})`, formatter: formatCurrency },
    { key: 'paymentMethod', label: 'Payment Method', formatter: formatters.capitalize },
    { key: 'approvedBy', label: 'Approved By' },
    { key: 'remarks', label: 'Remarks' }
  ];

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

  const fetchAllExpensesForExport = async (): Promise<any[]> => {
    const res = await expenseService.getExpenses({ search: debouncedSearchTerm, page: 1, limit: 10000 });
    return res?.data || [];
  };

  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  return (
    <div className="space-y-4">
        <PageHeader title="Expense Management" subtitle="Track and manage institutional expenses" icon={FileText}>
          <Dialog open={isDialogOpen} onOpenChange={(open) => {
            setIsDialogOpen(open);
            if (!open) resetForm();
          }}>
            <DialogTrigger asChild>
              <Button className="gap-2">
                <Plus className="w-4 h-4" />
                Add Expense
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Record New Expense</DialogTitle>
                <DialogDescription>
                  Enter the expense details to record a new expense transaction.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="date">Date *</Label>
                  <Input
                    id="date"
                    type="date"
                    value={formData.date}
                    onChange={e => setFormData({ ...formData, date: e.target.value })}
                    required
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="month">Month *</Label>
                    <Select
                      value={formData.month}
                      onValueChange={(value) => setFormData({ ...formData, month: value })}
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
                
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="category">Category *</Label>
                    {canAddCategory && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={() => setCategoryQuickAddOpen(true)}
                      >
                        <Plus className="h-3.5 w-3.5 mr-1" /> Add new
                      </Button>
                    )}
                  </div>
                  <Select
                    value={formData.category}
                    onValueChange={(value: any) => setFormData({ ...formData, category: value })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select a category" />
                    </SelectTrigger>
                    <SelectContent>
                      {categories.length > 0 ? (
                        categories.map((category) => (
                          <SelectItem key={category._id} value={category.name}>
                            {category.name}
                          </SelectItem>
                        ))
                      ) : (
                        <>
                          <SelectItem value="salary">Salary</SelectItem>
                          <SelectItem value="maintenance">Maintenance</SelectItem>
                          <SelectItem value="utilities">Utilities</SelectItem>
                          <SelectItem value="supplies">Supplies</SelectItem>
                          <SelectItem value="transport">Transport</SelectItem>
                          <SelectItem value="other">Other</SelectItem>
                        </>
                      )}
                    </SelectContent>
                  </Select>
                </div>

                <QuickAddDialog
                  open={categoryQuickAddOpen}
                  onOpenChange={setCategoryQuickAddOpen}
                  title="Add Expense Category"
                  description="Create a new expense category and it will be selected automatically."
                  fields={EXPENSE_CATEGORY_FIELDS}
                  onSubmit={handleAddExpenseCategory}
                  submitting={createExpenseCategoryMutation.isPending}
                />

                <div className="space-y-2">
                  <Label htmlFor="description">Description *</Label>
                  <Input
                    id="description"
                    value={formData.description}
                    onChange={e => setFormData({ ...formData, description: e.target.value })}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="amount">Amount ({currencyCode}) *</Label>
                  <Input
                    id="amount"
                    type="number"
                    value={formData.amount}
                    onChange={e => setFormData({ ...formData, amount: e.target.value })}
                    required
                  />
                </div>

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
                      <SelectItem value="cash">Cash</SelectItem>
                      <SelectItem value="bank">Bank Transfer</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="remarks">Remarks</Label>
                  <Input
                    id="remarks"
                    value={formData.remarks}
                    onChange={e => setFormData({ ...formData, remarks: e.target.value })}
                  />
                </div>

                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={createExpenseMutation.isPending}>
                    {createExpenseMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                    Record Expense
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </PageHeader>

        <StatGrid columns={3}>
          <StatCard
            label="Total Expenses"
            value={formatCurrency(stats.totalExpenses?.total || 0)}
            icon={Wallet}
            tone="red"
            sub={`${stats.totalExpenses?.count || 0} transactions`}
          />
          <StatCard
            label="This Month"
            value={formatCurrency(stats.monthlyExpenses?.total || 0)}
            icon={CalendarDays}
            tone="orange"
            sub={`${stats.monthlyExpenses?.count || 0} expenses`}
          />
          <StatCard
            label="Average Expense"
            value={formatCurrency(
              stats.totalExpenses?.count > 0
                ? (stats.totalExpenses?.total || 0) / stats.totalExpenses.count
                : 0
            )}
            icon={BarChart3}
            tone="purple"
            sub="per transaction"
          />
        </StatGrid>

        <DataTable
          searchPlaceholder="Search by description, voucher no, or category..."
          searchValue={searchTerm}
          onSearchChange={setSearchTerm}
          filters={filterOptions}
          filterValues={filterValues}
          onFilterChange={handleFilterChange}
          onFilterReset={handleFilterReset}
          exportConfig={{
            filename: 'expenses',
            columns: exportColumns,
            fetchAllData: fetchAllExpensesForExport
          }}
          pagination={{
            currentPage,
            totalPages: pagination?.pages || 1,
            totalItems: pagination?.total || 0,
            itemsPerPage,
            onPageChange: setCurrentPage,
            onItemsPerPageChange: handleItemsPerPageChange,
            simple: true
          }}
          data={expenses}
          isLoading={isLoading}
          error={error}
          emptyState={{
            icon: <FileText className="w-12 h-12 text-muted-foreground mx-auto mb-4" />,
            message: "No expenses recorded"
          }}
        >
          <BulkActionBar count={selection.count} onClear={selection.clear}>
            <Button
              size="sm"
              variant="outline"
              className="h-7 gap-1 text-xs"
              onClick={handleBulkShareVouchers}
              disabled={bulkSharing}
            >
              {bulkSharing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Share2 className="h-3.5 w-3.5" />
              )}
              Share via WhatsApp
            </Button>
          </BulkActionBar>
          <div className="grid gap-3">
            {expenses?.map(expense => (
              <Card key={expense._id}>
                <CardContent className="p-3">
                  <div className="flex flex-wrap justify-between items-start gap-2">
                    <div className="flex items-start gap-3">
                      <Checkbox
                        checked={selection.isSelected(expense)}
                        onCheckedChange={() => selection.toggle(expense)}
                        aria-label="Select expense"
                        className="mt-1"
                      />
                      <div className="space-y-1.5">
                      <div className="flex items-center gap-3 flex-wrap">
                        <h3 className="font-semibold text-sm">{expense.description}</h3>
                        <span className="text-xs text-muted-foreground">
                          {expense.voucherNo}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
                        <div className="min-w-0">
                          <span className="text-muted-foreground">Category:</span>
                          <span className="ml-2 font-medium capitalize break-words">{expense.category}</span>
                        </div>
                        <div className="min-w-0">
                          <span className="text-muted-foreground">Amount:</span>
                          <span className="ml-2 font-medium text-destructive break-words">
                            {formatCurrency(expense.amount || 0)}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <span className="text-muted-foreground">Date:</span>
                          <span className="ml-2 font-medium break-words">{expense.date ? new Date(expense.date).toLocaleDateString() : 'N/A'}</span>
                        </div>
                      </div>
                      </div>
                    </div>
                    <div className="flex gap-2 flex-wrap">
                      <Button size="sm" variant="outline" onClick={() => setViewingExpense(expense)}>
                        <Eye className="w-4 h-4 mr-1" /> View Details
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleEdit(expense)}
                        title="Edit Expense"
                      >
                        <Pencil className="w-4 h-4" />
                      </Button>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button size="sm" variant="outline" aria-label="More actions">
                            <MoreHorizontal className="w-4 h-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem disabled={sharingId === expense._id} onClick={() => handleShareVoucher(expense)}>
                            <Share2 className="w-4 h-4 mr-2" /> Share via WhatsApp
                          </DropdownMenuItem>
                          <DropdownMenuItem disabled={downloadingId === expense._id} onClick={() => handlePrintVoucher(expense)}>
                            <Printer className="w-4 h-4 mr-2" /> Print Voucher
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            className="text-destructive"
                            disabled={deleteExpenseMutation.isPending}
                            onClick={() => handleDelete(expense._id, expense.description)}
                          >
                            <Trash2 className="w-4 h-4 mr-2" /> Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </DataTable>

        {/* Details dialog — full record incl. fields moved out of the compact card */}
        <Dialog open={!!viewingExpense} onOpenChange={(v) => !v && setViewingExpense(null)}>
          <DialogContent className="max-w-md">
            {viewingExpense && (
              <>
                <DialogHeader>
                  <DialogTitle className="break-words">{viewingExpense.description}</DialogTitle>
                  <DialogDescription>{viewingExpense.voucherNo}</DialogDescription>
                </DialogHeader>
                <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                  <div><p className="text-xs text-muted-foreground">Category</p><p className="capitalize break-words">{viewingExpense.category}</p></div>
                  <div><p className="text-xs text-muted-foreground">Amount</p><p className="font-semibold text-destructive break-words">{formatCurrency(viewingExpense.amount || 0)}</p></div>
                  <div><p className="text-xs text-muted-foreground">Date</p><p className="break-words">{viewingExpense.date ? new Date(viewingExpense.date).toLocaleDateString() : 'N/A'}</p></div>
                  <div><p className="text-xs text-muted-foreground">Payment Method</p><p className="capitalize break-words">{viewingExpense.paymentMethod || 'N/A'}</p></div>
                  {(viewingExpense.month || viewingExpense.year) && (
                    <div><p className="text-xs text-muted-foreground">Period</p><p className="break-words">{[viewingExpense.month, viewingExpense.year].filter(Boolean).join(' ')}</p></div>
                  )}
                  <div><p className="text-xs text-muted-foreground">Approved By</p><p className="break-words">{viewingExpense.approvedBy || 'N/A'}</p></div>
                  {viewingExpense.notes && (
                    <div className="sm:col-span-2"><p className="text-xs text-muted-foreground">Notes</p><p className="break-words whitespace-pre-wrap">{viewingExpense.notes}</p></div>
                  )}
                </div>
                <DialogFooter className="flex-row flex-wrap gap-2">
                  <Button size="sm" variant="outline" disabled={sharingId === viewingExpense._id} onClick={() => handleShareVoucher(viewingExpense)}>
                    <Share2 className="w-4 h-4 mr-1" /> Share
                  </Button>
                  <Button size="sm" variant="outline" disabled={downloadingId === viewingExpense._id} onClick={() => handlePrintVoucher(viewingExpense)}>
                    <Printer className="w-4 h-4 mr-1" /> Print
                  </Button>
                  <Button size="sm" onClick={() => { const e = viewingExpense; setViewingExpense(null); handleEdit(e); }}>
                    <Pencil className="w-4 h-4 mr-1" /> Edit
                  </Button>
                </DialogFooter>
              </>
            )}
          </DialogContent>
        </Dialog>
      <ConfirmationComponent />

      {/* Edit Expense Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={(open) => { setIsEditDialogOpen(open); if (!open) setEditingExpense(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Expense</DialogTitle>
            <DialogDescription>Update the expense details below.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleEditSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="edit-date">Date *</Label>
              <Input
                id="edit-date"
                type="date"
                value={editFormData.date}
                onChange={e => setEditFormData({ ...editFormData, date: e.target.value })}
                required
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="edit-month">Month *</Label>
                <Select
                  value={editFormData.month}
                  onValueChange={(value) => setEditFormData({ ...editFormData, month: value })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select month" />
                  </SelectTrigger>
                  <SelectContent>
                    {['January','February','March','April','May','June','July','August','September','October','November','December'].map(m => (
                      <SelectItem key={m} value={m}>{m}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-year">Year *</Label>
                <Input
                  id="edit-year"
                  type="number"
                  value={editFormData.year}
                  onChange={e => setEditFormData({ ...editFormData, year: e.target.value })}
                  required
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-category">Category *</Label>
              <Select
                value={editFormData.category}
                onValueChange={(value) => setEditFormData({ ...editFormData, category: value })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select a category" />
                </SelectTrigger>
                <SelectContent>
                  {categories.length > 0 ? (
                    categories.map((category) => (
                      <SelectItem key={category._id} value={category.name}>
                        {category.name}
                      </SelectItem>
                    ))
                  ) : (
                    <>
                      <SelectItem value="salary">Salary</SelectItem>
                      <SelectItem value="maintenance">Maintenance</SelectItem>
                      <SelectItem value="utilities">Utilities</SelectItem>
                      <SelectItem value="supplies">Supplies</SelectItem>
                      <SelectItem value="transport">Transport</SelectItem>
                      <SelectItem value="other">Other</SelectItem>
                    </>
                  )}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-description">Description *</Label>
              <Input
                id="edit-description"
                value={editFormData.description}
                onChange={e => setEditFormData({ ...editFormData, description: e.target.value })}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-amount">Amount ({currencyCode}) *</Label>
              <Input
                id="edit-amount"
                type="number"
                value={editFormData.amount}
                onChange={e => setEditFormData({ ...editFormData, amount: e.target.value })}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-paymentMethod">Payment Method *</Label>
              <Select
                value={editFormData.paymentMethod}
                onValueChange={(value: any) => setEditFormData({ ...editFormData, paymentMethod: value })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="cash">Cash</SelectItem>
                  <SelectItem value="bank">Bank Transfer</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-remarks">Remarks</Label>
              <Input
                id="edit-remarks"
                value={editFormData.remarks}
                onChange={e => setEditFormData({ ...editFormData, remarks: e.target.value })}
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setIsEditDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={updateExpenseMutation.isPending}>
                {updateExpenseMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                Save Changes
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

const Expenses = () => {
  return (
    <ErrorBoundary>
      <AppLayout>
        <ExpensesContent />
      </AppLayout>
    </ErrorBoundary>
  );
};

export default Expenses;
