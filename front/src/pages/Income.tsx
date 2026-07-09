import { useState, useCallback, useMemo } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DataTable } from '@/components/ui/data-table';
import { useConfirmation } from '@/hooks/useConfirmation';
import { Plus, TrendingUp, Trash2, Loader2, Wallet, CalendarDays, BarChart3, Pencil, FileDown } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useIncomes, useCreateIncome, useUpdateIncome, useDeleteIncome, useIncomeStats } from '@/hooks/useIncome';
import { incomeService } from '@/services/incomeService';
import { downloadReceipt } from '@/utils/receiptGenerator';
import { useIncomeCategories, useCreateIncomeCategory } from '@/hooks/useIncomeCategories';
import { QuickAddDialog, type QuickAddField } from '@/components/common/QuickAddDialog';
import { StatCard, StatGrid } from '@/components/common/StatCard';
import { PageHeader } from '@/components/layout/PageHeader';
import { useAuth } from '@/contexts/AuthContext';
import { userHasAccess } from '@/utils/accessControl';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { useCurrency } from '@/hooks/useCurrency';
import { formatters } from '@/utils/exportUtils';

const IncomeContent = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState('');
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [filterValues, setFilterValues] = useState({});
  const { toast } = useToast();
  const { confirm, ConfirmationComponent } = useConfirmation();
  const { currencyCode, formatCurrency } = useCurrency();

  const debounceSearch = useCallback((term: string) => {
    const timer = setTimeout(() => {
      setDebouncedSearchTerm(term);
      setCurrentPage(1);
    }, 500);
    return () => clearTimeout(timer);
  }, []);

  useMemo(() => {
    const cleanup = debounceSearch(searchTerm);
    return cleanup;
  }, [searchTerm, debounceSearch]);

  const { data: incomesResponse, isLoading, error } = useIncomes({
    page: currentPage,
    limit: itemsPerPage,
    search: debouncedSearchTerm,
  });

  const { data: statsResponse } = useIncomeStats();
  const { data: categoriesResponse } = useIncomeCategories({ status: 'active', limit: 100 });
  const createIncomeMutation = useCreateIncome();
  const updateIncomeMutation = useUpdateIncome();
  const deleteIncomeMutation = useDeleteIncome();
  const createIncomeCategoryMutation = useCreateIncomeCategory();
  const [editingIncome, setEditingIncome] = useState<any | null>(null);
  const [downloadingReceiptId, setDownloadingReceiptId] = useState<string | null>(null);

  const { user } = useAuth();
  const canAddCategory = userHasAccess(user, { module: 'fees', action: 'create' });
  const [categoryQuickAddOpen, setCategoryQuickAddOpen] = useState(false);

  const INCOME_CATEGORY_FIELDS: QuickAddField[] = [
    { key: 'name', label: 'Category Name', required: true, placeholder: 'e.g. Donation' },
  ];

  const handleAddIncomeCategory = async (values: Record<string, string>) => {
    const name = (values.name || '').trim();
    if (!name) return;
    try {
      const response = await createIncomeCategoryMutation.mutateAsync({ name, status: 'active' } as any);
      const createdName = (response as any)?.data?.name || name;
      setFormData((prev) => ({ ...prev, category: createdName }));
      setCategoryQuickAddOpen(false);
    } catch {
      // Error toast handled by the mutation hook.
    }
  };

  if (error && (error as any).response?.status === 401) {
    return (
      <div className="text-center py-12">
        <p className="text-destructive">Authentication error. Please log in again.</p>
      </div>
    );
  }

  const [formData, setFormData] = useState({
    date: new Date().toISOString().split('T')[0],
    category: '',
    description: '',
    amount: '',
    paymentMethod: 'bank' as 'cash' | 'bank' | 'cheque' | 'online',
    receivedFrom: '',
    contactInfo: '',
    remarks: '',
  });

  const resetForm = () => {
    setFormData({
      date: new Date().toISOString().split('T')[0],
      category: '',
      description: '',
      amount: '',
      paymentMethod: 'bank',
      receivedFrom: '',
      contactInfo: '',
      remarks: '',
    });
    setEditingIncome(null);
  };

  const handleEdit = (income: any) => {
    setEditingIncome(income);
    setFormData({
      date: income.date ? new Date(income.date).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
      category: income.category || '',
      description: income.description || '',
      amount: String(income.amount ?? ''),
      paymentMethod: income.paymentMethod || 'bank',
      receivedFrom: income.receivedFrom || '',
      contactInfo: income.contactInfo || '',
      remarks: income.remarks || '',
    });
    setIsDialogOpen(true);
  };

  const handleDownloadReceipt = async (income: any) => {
    setDownloadingReceiptId(income._id);
    try {
      const response = await incomeService.getReceiptData(income._id);
      await downloadReceipt(response.data);
      toast({ title: 'Receipt downloaded', description: `Receipt ${income.receiptNo} saved as PDF.` });
    } catch (err: any) {
      toast({
        title: 'Error',
        description: err.response?.data?.message || "Couldn't generate the receipt. Please try again.",
        variant: 'destructive',
      });
    } finally {
      setDownloadingReceiptId(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.category) {
      toast({ title: 'Validation Error', description: 'Please select a category', variant: 'destructive' });
      return;
    }
    if (!formData.description.trim()) {
      toast({ title: 'Validation Error', description: 'Please enter a description', variant: 'destructive' });
      return;
    }
    if (!formData.amount || Number(formData.amount) <= 0) {
      toast({ title: 'Validation Error', description: 'Please enter a valid amount', variant: 'destructive' });
      return;
    }
    if (!formData.receivedFrom.trim()) {
      toast({ title: 'Validation Error', description: 'Please enter the source of income', variant: 'destructive' });
      return;
    }

    try {
      const payload = {
        date: formData.date,
        category: formData.category,
        description: formData.description,
        amount: Number(formData.amount),
        paymentMethod: formData.paymentMethod,
        receivedFrom: formData.receivedFrom,
        contactInfo: formData.contactInfo || undefined,
        remarks: formData.remarks || undefined,
      };

      if (editingIncome) {
        await updateIncomeMutation.mutateAsync({ id: editingIncome._id, data: payload });
      } else {
        await createIncomeMutation.mutateAsync(payload);
      }

      setIsDialogOpen(false);
      resetForm();
    } catch (error) {
      console.error('Form submission error:', error);
    }
  };

  const handleDelete = (id: string, description: string) => {
    confirm(
      {
        title: 'Delete Income Entry',
        description: `Are you sure you want to delete the income entry "${description}"? This action cannot be undone.`,
        confirmText: 'Delete',
        variant: 'destructive',
      },
      async () => {
        try {
          await deleteIncomeMutation.mutateAsync(id);
        } catch (error) {
          // Error handling is done in the mutation hook
        }
      }
    );
  };

  const incomes = (incomesResponse?.data || []) as any[];
  const categories = (categoriesResponse?.data || []) as any[];
  const statsData = statsResponse?.data || statsResponse || {};
  const totalIncome = (statsData as any).totalIncome || { total: 0, count: 0 };
  const monthlyIncome = (statsData as any).monthlyIncome || { total: 0, count: 0 };
  const pagination = incomesResponse?.pagination;

  const filterOptions = [
    {
      key: 'category',
      label: 'Category',
      type: 'select' as const,
      options: categories.length > 0
        ? categories.map((cat: any) => ({ value: cat.name, label: cat.name }))
        : [
            { value: 'donation', label: 'Donation' },
            { value: 'grant', label: 'Grant' },
            { value: 'other', label: 'Other' },
          ],
    },
    {
      key: 'paymentMethod',
      label: 'Payment Method',
      type: 'select' as const,
      options: [
        { value: 'cash', label: 'Cash' },
        { value: 'bank', label: 'Bank Transfer' },
        { value: 'cheque', label: 'Cheque' },
        { value: 'online', label: 'Online' },
      ],
    },
    {
      key: 'date',
      label: 'Date Range',
      type: 'dateRange' as const,
    },
    {
      key: 'amount',
      label: 'Amount Range',
      type: 'number' as const,
      placeholder: 'Minimum amount',
    },
  ];

  const exportColumns = [
    { key: 'receiptNo', label: 'Receipt No' },
    { key: 'date', label: 'Date', formatter: formatters.date },
    { key: 'category', label: 'Category', formatter: formatters.capitalize },
    { key: 'description', label: 'Description' },
    { key: 'amount', label: `Amount (${currencyCode})`, formatter: formatCurrency },
    { key: 'paymentMethod', label: 'Payment Method', formatter: formatters.capitalize },
    { key: 'receivedFrom', label: 'Received From' },
    { key: 'remarks', label: 'Remarks' },
  ];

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

  const fetchAllIncomesForExport = async (): Promise<any[]> => {
    const res = await incomeService.getIncomes({ search: debouncedSearchTerm, page: 1, limit: 10000 });
    return res?.data || [];
  };

  return (
    <div className="space-y-4">
      <PageHeader title="Income Management" subtitle="Track and manage institutional income" icon={TrendingUp}>
        <Dialog open={isDialogOpen} onOpenChange={(open) => {
          setIsDialogOpen(open);
          if (!open) resetForm();
        }}>
          <DialogTrigger asChild>
            <Button className="gap-2">
              <Plus className="w-4 h-4" />
              Add Income
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{editingIncome ? 'Edit Income' : 'Record New Income'}</DialogTitle>
              <DialogDescription>
                {editingIncome
                  ? `Update the details of ${editingIncome.receiptNo}.`
                  : 'Enter the income details to record a new income transaction.'}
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
                  onValueChange={(value) => setFormData({ ...formData, category: value })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select a category" />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.length > 0 ? (
                      categories.map((cat: any) => (
                        <SelectItem key={cat._id} value={cat.name}>
                          {cat.name}
                        </SelectItem>
                      ))
                    ) : (
                      <>
                        <SelectItem value="donation">Donation</SelectItem>
                        <SelectItem value="grant">Grant</SelectItem>
                        <SelectItem value="other">Other</SelectItem>
                      </>
                    )}
                  </SelectContent>
                </Select>
              </div>

              <QuickAddDialog
                open={categoryQuickAddOpen}
                onOpenChange={setCategoryQuickAddOpen}
                title="Add Income Category"
                description="Create a new income category and it will be selected automatically."
                fields={INCOME_CATEGORY_FIELDS}
                onSubmit={handleAddIncomeCategory}
                submitting={createIncomeCategoryMutation.isPending}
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
                <Label htmlFor="receivedFrom">Received From *</Label>
                <Input
                  id="receivedFrom"
                  value={formData.receivedFrom}
                  onChange={e => setFormData({ ...formData, receivedFrom: e.target.value })}
                  placeholder="Source of income"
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
                    <SelectItem value="cheque">Cheque</SelectItem>
                    <SelectItem value="online">Online</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="contactInfo">Contact Info</Label>
                <Input
                  id="contactInfo"
                  value={formData.contactInfo}
                  onChange={e => setFormData({ ...formData, contactInfo: e.target.value })}
                  placeholder="Optional contact details"
                />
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
                <Button type="submit" disabled={createIncomeMutation.isPending || updateIncomeMutation.isPending}>
                  {(createIncomeMutation.isPending || updateIncomeMutation.isPending) && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                  {editingIncome ? 'Save Changes' : 'Record Income'}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </PageHeader>

      <StatGrid columns={3}>
        <StatCard
          label="Total Income"
          value={formatCurrency(totalIncome.total || 0)}
          icon={Wallet}
          tone="green"
          sub={`${totalIncome.count || 0} transactions`}
        />
        <StatCard
          label="This Month"
          value={formatCurrency(monthlyIncome.total || 0)}
          icon={CalendarDays}
          tone="blue"
          sub={`${monthlyIncome.count || 0} entries`}
        />
        <StatCard
          label="Average Income"
          value={formatCurrency(totalIncome.count > 0 ? (totalIncome.total || 0) / totalIncome.count : 0)}
          icon={BarChart3}
          tone="purple"
          sub="per transaction"
        />
      </StatGrid>

      <DataTable
        searchPlaceholder="Search by description, receipt no, or source..."
        searchValue={searchTerm}
        onSearchChange={setSearchTerm}
        filters={filterOptions}
        filterValues={filterValues}
        onFilterChange={handleFilterChange}
        onFilterReset={handleFilterReset}
        exportConfig={{
          filename: 'income',
          columns: exportColumns,
          fetchAllData: fetchAllIncomesForExport,
        }}
        pagination={{
          currentPage,
          totalPages: pagination?.pages || 1,
          totalItems: pagination?.total || 0,
          itemsPerPage,
          onPageChange: setCurrentPage,
          onItemsPerPageChange: handleItemsPerPageChange,
          simple: true,
        }}
        data={incomes}
        isLoading={isLoading}
        error={error}
        emptyState={{
          icon: <TrendingUp className="w-12 h-12 text-muted-foreground mx-auto mb-4" />,
          message: 'No income entries recorded',
        }}
      >
        <div className="grid gap-3">
          {incomes?.map(income => (
            <Card key={income._id}>
              <CardContent className="p-3">
                <div className="flex justify-between items-start">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-3">
                      <h3 className="font-semibold text-sm">{income.description}</h3>
                      <span className="text-xs text-muted-foreground">{income.receiptNo}</span>
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-sm">
                      <div>
                        <span className="text-muted-foreground">Category:</span>
                        <span className="ml-2 font-medium capitalize">{income.category}</span>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Amount:</span>
                        <span className="ml-2 font-medium text-green-600">
                          {formatCurrency(income.amount || 0)}
                        </span>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Method:</span>
                        <span className="ml-2 font-medium capitalize">{income.paymentMethod || 'N/A'}</span>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Date:</span>
                        <span className="ml-2 font-medium">
                          {income.date ? new Date(income.date).toLocaleDateString() : 'N/A'}
                        </span>
                      </div>
                      <div>
                        <span className="text-muted-foreground">From:</span>
                        <span className="ml-2 font-medium">{income.receivedFrom || 'N/A'}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      title="Download receipt"
                      onClick={() => handleDownloadReceipt(income)}
                      disabled={downloadingReceiptId === income._id}
                    >
                      {downloadingReceiptId === income._id ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <FileDown className="w-4 h-4" />
                      )}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      title="Edit income"
                      onClick={() => handleEdit(income)}
                    >
                      <Pencil className="w-4 h-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      title="Delete income"
                      onClick={() => handleDelete(income._id, income.description)}
                      disabled={deleteIncomeMutation.isPending}
                    >
                      {deleteIncomeMutation.isPending ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Trash2 className="w-4 h-4" />
                      )}
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </DataTable>
      <ConfirmationComponent />
    </div>
  );
};

const Income = () => {
  return (
    <ErrorBoundary>
      <AppLayout>
        <IncomeContent />
      </AppLayout>
    </ErrorBoundary>
  );
};

export default Income;
