import { useMemo, useState } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { DataTable, DataTableColumn } from '@/components/ui/data-table';
import { StatusChip } from '@/components/common/StatusChip';
import { FormDialog } from '@/components/common/FormDialog';
import { FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useConfirmation } from '@/hooks/useConfirmation';
import { useDepartments, useCreateDepartment, useUpdateDepartment, useDeleteDepartment } from '@/hooks/useDepartments';
import { Department } from '@/services/departments';
import { Plus, Edit, Trash2, Building2 } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { useAuth } from '@/contexts/AuthContext';
import { useBranches } from '@/hooks/useBranches';
import { formatDate } from '@/lib/utils';
import { formatters } from '@/utils/exportUtils';
import { pageConfigurations } from '@/utils/pageTemplates';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';

const departmentSchema = z.object({
  name: z.string().min(1, 'Department name is required'),
  code: z.string().min(1, 'Department code is required').max(10, 'Code must be 10 characters or fewer'),
  description: z.string().optional(),
  headOfDepartment: z.string().optional(),
  status: z.enum(['active', 'inactive']),
  branchId: z.string().optional(),
});

type DepartmentFormValues = z.infer<typeof departmentSchema>;

const generateCode = (name: string) =>
  name.toUpperCase().replace(/[^A-Z0-9]/g, '').substring(0, 6);

const Departments = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingDepartment, setEditingDepartment] = useState<Department | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [filterValues, setFilterValues] = useState({});
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const { user } = useAuth();
  const { confirm, ConfirmationComponent } = useConfirmation();

  const isAdmin = user?.role === 'platform_admin' || user?.role === 'org_admin';

  // Get branches for super admin users
  const { data: branchesResponse } = useBranches(isAdmin);
  const branches = branchesResponse?.data || [];

  // API hooks - only pass basic parameters
  const { data: departmentsResponse, isLoading, error } = useDepartments({ 
    page: currentPage,
    limit: itemsPerPage,
    search: searchTerm,
  });
  const createDepartmentMutation = useCreateDepartment();
  const updateDepartmentMutation = useUpdateDepartment();
  const deleteDepartmentMutation = useDeleteDepartment();

  // Get data from API (server-side filtered and paginated)
  const departments = departmentsResponse?.data || [];
  const pagination = departmentsResponse?.pagination;

  // Get configuration from templates
  const config = pageConfigurations.departments;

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

  const schema = useMemo(
    () =>
      isAdmin
        ? departmentSchema.superRefine((data, ctx) => {
            if (!data.branchId) {
              ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Please select a branch for this department', path: ['branchId'] });
            }
          })
        : departmentSchema,
    [isAdmin]
  );

  const form = useForm<DepartmentFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', code: '', description: '', headOfDepartment: '', status: 'active', branchId: '' },
  });

  const openCreate = () => {
    setEditingDepartment(null);
    form.reset({ name: '', code: '', description: '', headOfDepartment: '', status: 'active', branchId: '' });
    setIsDialogOpen(true);
  };

  const onSubmit = async (values: DepartmentFormValues) => {
    try {
      const targetBranchId = isAdmin ? values.branchId : user?.branchId;

      const submitData = {
        name: values.name,
        code: values.code,
        description: values.description,
        headOfDepartment: values.headOfDepartment,
        status: values.status,
        // Only include branchId if it has a value
        ...(targetBranchId && { branchId: targetBranchId })
      };

      if (editingDepartment) {
        const { branchId, ...updateData } = submitData;
        await updateDepartmentMutation.mutateAsync({
          id: editingDepartment._id,
          ...updateData
        });
      } else {
        await createDepartmentMutation.mutateAsync(submitData);
      }

      setIsDialogOpen(false);
      setEditingDepartment(null);
    } catch (error: any) {
      // Error handling is done in the mutation hooks
      console.error('Error submitting department:', error);
      if (error.response?.data) {
        console.error('Server error response:', error.response.data);
      }
    }
  };

  const handleEdit = (department: Department) => {
    setEditingDepartment(department);
    form.reset({
      name: department.name,
      code: department.code,
      description: department.description || '',
      headOfDepartment: department.headOfDepartment || '',
      status: department.status,
      branchId: department.branchId,
    });
    setIsDialogOpen(true);
  };

  const handleDelete = (id: string, departmentName: string) => {
    confirm(
      {
        title: 'Delete Department',
        description: `Are you sure you want to delete "${departmentName}"? This action cannot be undone.`,
        confirmText: 'Delete',
        variant: 'destructive'
      },
      async () => {
        try {
          await deleteDepartmentMutation.mutateAsync(id);
          setSelectedIds(prev => prev.filter(k => k !== id));
        } catch (error) {
          // Error handling is done in the mutation hook
          console.error('Error deleting department:', error);
        }
      }
    );
  };

  const handleBulkDelete = (ids: string[]) => {
    confirm(
      {
        title: 'Delete Departments',
        description: `Are you sure you want to delete ${ids.length} department${ids.length > 1 ? 's' : ''}? This action cannot be undone.`,
        confirmText: 'Delete All',
        variant: 'destructive'
      },
      async () => {
        try {
          await Promise.all(ids.map(id => deleteDepartmentMutation.mutateAsync(id)));
          setSelectedIds([]);
        } catch (error) {
          console.error('Error deleting departments:', error);
        }
      }
    );
  };

  const columns: DataTableColumn<Department>[] = [
    {
      key: 'name',
      header: 'Department Name',
      sortValue: (d) => d.name,
      cell: (d) => <span className="font-semibold">{d.name}</span>,
    },
    {
      key: 'code',
      header: 'Code',
      sortValue: (d) => d.code,
      cell: (d) => <span className="text-sm font-mono text-muted-foreground">{d.code}</span>,
    },
    {
      key: 'description',
      header: 'Description',
      cell: (d) => <span className="text-sm text-muted-foreground">{d.description || '-'}</span>,
    },
    {
      key: 'head',
      header: 'Head',
      sortValue: (d) => d.headOfDepartment ?? '',
      cell: (d) => <span className="text-sm">{d.headOfDepartment || '-'}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (d) => d.status,
      cell: (d) => <StatusChip status={d.status} />,
    },
    {
      key: 'createdAt',
      header: 'Created Date',
      sortValue: (d) => d.createdAt,
      defaultHidden: false,
      cell: (d) => <span className="text-sm text-muted-foreground">{formatDate(d.createdAt)}</span>,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      hideable: false,
      cell: (d) => (
        <div className="flex gap-2 justify-end">
          <Button
            size="sm"
            variant="outline"
            aria-label={`Edit ${d.name}`}
            onClick={() => handleEdit(d)}
            disabled={updateDepartmentMutation.isPending}
          >
            <Edit className="w-4 h-4" />
          </Button>
          <Button
            size="sm"
            variant="outline"
            aria-label={`Delete ${d.name}`}
            onClick={() => handleDelete(d._id, d.name)}
            disabled={deleteDepartmentMutation.isPending}
          >
            <Trash2 className="w-4 h-4" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <AppLayout>
      <div className="space-y-6">
        <PageHeader title="Departments" subtitle="Manage school departments and organizational structure" icon={Building2}>
          <Button className="gap-2" onClick={openCreate}>
            <Plus className="w-4 h-4" />
            Add Department
          </Button>
        </PageHeader>

        <FormDialog
          open={isDialogOpen}
          onOpenChange={(open) => {
            setIsDialogOpen(open);
            if (!open) setEditingDepartment(null);
          }}
          title={editingDepartment ? 'Edit Department' : 'Add New Department'}
          description={editingDepartment
            ? 'Update the department details below.'
            : 'Create a new department by filling out the form below.'}
          form={form}
          onSubmit={onSubmit}
          submitText={editingDepartment ? 'Update Department' : 'Add Department'}
          isSubmitting={createDepartmentMutation.isPending || updateDepartmentMutation.isPending}
          contentClassName="max-w-md"
        >
          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Department Name *</FormLabel>
                <FormControl>
                  <Input
                    placeholder="e.g., Mathematics, Science, Administration"
                    {...field}
                    onChange={(e) => {
                      field.onChange(e);
                      if (!editingDepartment) {
                        form.setValue('code', generateCode(e.target.value), { shouldValidate: form.formState.isSubmitted });
                      }
                    }}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="code"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Department Code *</FormLabel>
                <FormControl>
                  <Input
                    placeholder="e.g., MATH, SCI, ADMIN"
                    maxLength={10}
                    {...field}
                    onChange={(e) => field.onChange(e.target.value.toUpperCase())}
                  />
                </FormControl>
                <FormDescription>Unique code for this department (auto-generated from name)</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="description"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Description</FormLabel>
                <FormControl>
                  <Textarea placeholder="Brief description of the department" rows={3} {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="headOfDepartment"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Head of Department</FormLabel>
                <FormControl>
                  <Input placeholder="Name of department head" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          {isAdmin && (
            <FormField
              control={form.control}
              name="branchId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Branch *</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select a branch" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {branches.map((branch: any) => (
                        <SelectItem key={branch._id} value={branch._id}>
                          {branch.name} ({branch.code})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
          )}
          <FormField
            control={form.control}
            name="status"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Status</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                  </FormControl>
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

        <DataTable
          searchPlaceholder="Search by name or code..."
          searchValue={searchTerm}
          onSearchChange={setSearchTerm}
          filters={config.filters}
          filterValues={filterValues}
          onFilterChange={handleFilterChange}
          onFilterReset={handleFilterReset}
          exportConfig={{
            filename: 'departments',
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
          data={departments}
          isLoading={isLoading}
          error={error}
          emptyState={{
            icon: <Building2 className="w-12 h-12 text-muted-foreground mx-auto mb-4" />,
            message: "No departments found"
          }}
          columns={columns}
          selection={{
            rowKey: (d: Department) => d._id,
            selectedKeys: selectedIds,
            onChange: setSelectedIds,
            bulkActions: (keys) => (
              <Button
                variant="destructive"
                size="sm"
                className="h-7 px-2 text-xs"
                disabled={deleteDepartmentMutation.isPending}
                onClick={() => handleBulkDelete(keys)}
              >
                <Trash2 className="mr-1 h-3 w-3" />
                Delete selected ({keys.length})
              </Button>
            ),
          }}
        />
      </div>
      <ConfirmationComponent />
    </AppLayout>
  );
};

export default Departments;