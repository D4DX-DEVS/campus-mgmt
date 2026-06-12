import { useState, useEffect } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DataTable, DataTableColumn } from '@/components/ui/data-table';
import { Badge } from '@/components/ui/badge';
import { StatusChip } from '@/components/common/StatusChip';
import { Switch } from '@/components/ui/switch';
import { Plus, Pencil, Trash2, Calendar } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { useToast } from '@/hooks/use-toast';
import { formatDate } from '@/lib/utils';
import { academicYearApi, AcademicYear } from '@/services/academicYearService';
import { formatters } from '@/utils/exportUtils';
import { pageConfigurations } from '@/utils/pageTemplates';
import { useConfirmation } from '@/hooks/useConfirmation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { FormDialog } from '@/components/common/FormDialog';
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';

const yearSchema = z
  .object({
    name: z.string().min(1, 'Name is required'),
    startDate: z.string().min(1, 'Start date is required'),
    endDate: z.string().min(1, 'End date is required'),
    isCurrent: z.boolean(),
    status: z.enum(['active', 'inactive']),
  })
  .refine((d) => !d.startDate || !d.endDate || d.endDate > d.startDate, {
    message: 'End date must be after the start date',
    path: ['endDate'],
  });

type YearFormValues = z.infer<typeof yearSchema>;

const AcademicYearManagement = () => {
  const { toast } = useToast();
  const { confirm, ConfirmationComponent } = useConfirmation();
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [loading, setLoading] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<AcademicYear | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterValues, setFilterValues] = useState<any>({});
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);

  const form = useForm<YearFormValues>({
    resolver: zodResolver(yearSchema),
    defaultValues: { name: '', startDate: '', endDate: '', isCurrent: false, status: 'active' },
  });

  useEffect(() => { loadYears(); }, []);

  const loadYears = async () => {
    setLoading(true);
    try {
      const res = await academicYearApi.getAll({ limit: 100, sortBy: 'name', sortOrder: 'desc' });
      setYears(res.data || []);
    } catch {
      toast({ title: 'Error', description: "Couldn't load academic years. Please try again.", variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  const filteredYears = years.filter(y => {
    const matchSearch = !searchTerm || y.name.toLowerCase().includes(searchTerm.toLowerCase());
    const matchStatus = !filterValues.status || y.status === filterValues.status;
    return matchSearch && matchStatus;
  });

  const totalItems = filteredYears.length;
  const totalPages = Math.ceil(totalItems / itemsPerPage);
  const paginatedYears = filteredYears.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const config = pageConfigurations.academicYears;

  const handleFilterChange = (values: any) => { setFilterValues(values); setCurrentPage(1); };
  const handleFilterReset = () => { setFilterValues({}); setCurrentPage(1); };

  const openCreate = () => {
    setEditing(null);
    const currentYear = new Date().getFullYear();
    const month = new Date().getMonth();
    const startYear = month >= 3 ? currentYear : currentYear - 1;
    form.reset({
      name: `${startYear}-${(startYear + 1).toString().slice(-2)}`,
      startDate: `${startYear}-06-01`,
      endDate: `${startYear + 1}-03-31`,
      isCurrent: false,
      status: 'active'
    });
    setDialogOpen(true);
  };

  const openEdit = (y: AcademicYear) => {
    setEditing(y);
    form.reset({
      name: y.name,
      startDate: y.startDate ? new Date(y.startDate).toISOString().split('T')[0] : '',
      endDate: y.endDate ? new Date(y.endDate).toISOString().split('T')[0] : '',
      isCurrent: y.isCurrent,
      status: y.status
    });
    setDialogOpen(true);
  };

  const onSubmit = async (values: YearFormValues) => {
    try {
      if (editing) {
        await academicYearApi.update(editing._id, values);
        toast({ title: 'Success', description: 'Academic year updated' });
      } else {
        await academicYearApi.create(values);
        toast({ title: 'Success', description: 'Academic year created' });
      }
      setDialogOpen(false);
      loadYears();
    } catch (err: any) {
      toast({ title: 'Error', description: err.response?.data?.message || 'Something went wrong while saving. Please try again', variant: 'destructive' });
    }
  };

  const handleDelete = (y: AcademicYear) => {
    confirm(
      {
        title: 'Delete Academic Year',
        description: `Are you sure you want to delete "${y.name}"? This action cannot be undone.`,
        confirmText: 'Delete',
        variant: 'destructive',
      },
      async () => {
        try {
          await academicYearApi.delete(y._id);
          toast({ title: 'Deleted', description: 'Academic year deleted' });
          loadYears();
        } catch {
          toast({ title: 'Error', description: 'Something went wrong while deleting. Please try again.', variant: 'destructive' });
        }
      }
    );
  };

  const setCurrent = async (y: AcademicYear) => {
    try {
      await academicYearApi.update(y._id, { isCurrent: true });
      toast({ title: 'Success', description: `${y.name} set as current academic year` });
      loadYears();
    } catch {
      toast({ title: 'Error', description: 'Something went wrong while updating. Please try again', variant: 'destructive' });
    }
  };

  const columns: DataTableColumn<AcademicYear>[] = [
    {
      key: 'index',
      header: '#',
      hideable: false,
      cell: (_y, i) => (currentPage - 1) * itemsPerPage + i + 1,
    },
    {
      key: 'name',
      header: 'Name',
      sortValue: (y) => y.name,
      cell: (y) => <span className="font-medium">{y.name}</span>,
    },
    {
      key: 'startDate',
      header: 'Start Date',
      sortValue: (y) => y.startDate ?? '',
      cell: (y) => formatDate(y.startDate),
    },
    {
      key: 'endDate',
      header: 'End Date',
      sortValue: (y) => y.endDate ?? '',
      cell: (y) => formatDate(y.endDate),
    },
    {
      key: 'current',
      header: 'Current',
      cell: (y) =>
        y.isCurrent ? (
          <StatusChip status="current" />
        ) : (
          <Button variant="ghost" size="sm" onClick={() => setCurrent(y)} className="text-xs">Set as Current</Button>
        ),
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (y) => y.status,
      cell: (y) => <Badge variant={y.status === 'active' ? 'default' : 'secondary'}>{y.status}</Badge>,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      hideable: false,
      cell: (y) => (
        <div className="space-x-2">
          <Button variant="ghost" size="icon" aria-label={`Edit ${y.name}`} onClick={() => openEdit(y)}><Pencil className="w-4 h-4" /></Button>
          <Button variant="ghost" size="icon" aria-label={`Delete ${y.name}`} onClick={() => handleDelete(y)}><Trash2 className="w-4 h-4 text-destructive" /></Button>
        </div>
      ),
    },
  ];

  return (
    <AppLayout>
      <div className="space-y-6">
        <PageHeader title="Academic Years" subtitle="Manage academic years and set the active year" icon={Calendar}>
          <Button onClick={openCreate}><Plus className="w-4 h-4 mr-2" />Add Academic Year</Button>
        </PageHeader>

        <DataTable
          searchPlaceholder="Search academic years..."
          searchValue={searchTerm}
          onSearchChange={(v) => { setSearchTerm(v); setCurrentPage(1); }}
          filters={config.filters}
          filterValues={filterValues}
          onFilterChange={handleFilterChange}
          onFilterReset={handleFilterReset}
          exportConfig={{
            filename: 'academic_years',
            columns: config.exportColumns.map(col => ({
              ...col,
              formatter: col.formatter ? formatters[col.formatter] : undefined
            }))
          }}
          pagination={{
            currentPage,
            totalPages,
            totalItems,
            itemsPerPage,
            onPageChange: setCurrentPage,
            onItemsPerPageChange: (v) => { setItemsPerPage(v); setCurrentPage(1); }
          }}
          data={paginatedYears}
          isLoading={loading}
          emptyState={{
            icon: <Calendar className="w-12 h-12 text-muted-foreground mx-auto mb-4" />,
            message: "No academic years found"
          }}
          columns={columns}
        />

        <FormDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          title={editing ? 'Edit Academic Year' : 'Add Academic Year'}
          form={form}
          onSubmit={onSubmit}
          submitText={editing ? 'Update' : 'Create'}
          contentClassName="sm:max-w-[450px]"
        >
          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Name *</FormLabel>
                <FormControl><Input placeholder="e.g. 2025-26" {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <div className="grid grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="startDate"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Start Date *</FormLabel>
                  <FormControl><Input type="date" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="endDate"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>End Date *</FormLabel>
                  <FormControl><Input type="date" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
          <FormField
            control={form.control}
            name="isCurrent"
            render={({ field }) => (
              <FormItem className="flex items-center justify-between space-y-0">
                <FormLabel>Set as Current Year</FormLabel>
                <FormControl><Switch checked={field.value} onCheckedChange={field.onChange} /></FormControl>
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="status"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Status</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                  <SelectContent>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="inactive">Inactive</SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
        </FormDialog>
      </div>
      <ConfirmationComponent />
    </AppLayout>
  );
};

export default AcademicYearManagement;
