import { useState, useEffect } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { PageSkeleton } from '@/components/ui/page-skeleton';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { DataTable } from '@/components/ui/data-table';
import { Checkbox } from '@/components/ui/checkbox';
import { BulkActionBar } from '@/components/ui/bulk-action-bar';
import { useRowSelection } from '@/hooks/useRowSelection';
import { useConfirmation } from '@/hooks/useConfirmation';
import { useDesignations, useCreateDesignation, useUpdateDesignation, useDeleteDesignation } from '@/hooks/useDesignations';
import { Plus, Search, Edit, Trash2, Briefcase, Loader2 } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { useToast } from '@/hooks/use-toast';
import { formatters } from '@/utils/exportUtils';
import { pageConfigurations } from '@/utils/pageTemplates';
import { useAuth } from '@/contexts/AuthContext';
import { useBranches } from '@/hooks/useBranches';

const Designations = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingDesignation, setEditingDesignation] = useState<any>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [filterValues, setFilterValues] = useState({});
  const { toast } = useToast();
  const { confirm, ConfirmationComponent } = useConfirmation();
  const { user } = useAuth();
  const { data: branchesResponse } = useBranches();

  // API hooks - only pass basic parameters
  const { data: designationsResponse, isLoading, error } = useDesignations({
    page: currentPage,
    limit: itemsPerPage,
    search: searchTerm,
  });
  const createDesignationMutation = useCreateDesignation();
  const updateDesignationMutation = useUpdateDesignation();
  const deleteDesignationMutation = useDeleteDesignation();
  const selection = useRowSelection<any>((d) => d._id);

  // Get data from API (server-side filtered and paginated)
  const designations = designationsResponse?.data || [];
  const pagination = designationsResponse?.pagination;

  // Get configuration from templates
  const config = pageConfigurations.designations;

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

  const [formData, setFormData] = useState({
    name: '',
    description: '',
    status: 'active' as 'active' | 'inactive',
    branchId: '',
  });

  const resetForm = () => {
    setFormData({
      name: '',
      description: '',
      status: 'active',
      branchId: '',
    });
    setEditingDesignation(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    try {
      // Validate branch selection for super admin
      if ((user?.role === 'platform_admin' || user?.role === 'org_admin') && !formData.branchId) {
        toast({
          title: 'Validation Error',
          description: 'Please select a branch for this designation.',
          variant: 'destructive',
        });
        return;
      }

      // Prepare submit data with proper branchId handling
      const targetBranchId = (user?.role === 'platform_admin' || user?.role === 'org_admin') ? formData.branchId : user?.branchId;
      
      const submitData = {
        name: formData.name,
        description: formData.description,
        status: formData.status,
        branchId: targetBranchId
      };

      // Debug logging

      if (editingDesignation) {
        await updateDesignationMutation.mutateAsync({
          id: editingDesignation._id,
          ...submitData
        });
      } else {
        await createDesignationMutation.mutateAsync(submitData);
      }
      
      setIsDialogOpen(false);
      resetForm();
    } catch (error) {
      // Error handling is done in the mutation hooks
    }
  };

  const handleEdit = (designation: any) => {
    setEditingDesignation(designation);
    setFormData({
      name: designation.name,
      description: designation.description || '',
      status: designation.status,
      branchId: designation.branchId || '',
    });
    setIsDialogOpen(true);
  };

  const handleDelete = (id: string, designationName: string) => {
    confirm(
      {
        title: 'Delete Designation',
        description: `Are you sure you want to delete "${designationName}"? This action cannot be undone.`,
        confirmText: 'Delete',
        variant: 'destructive'
      },
      () => {
        deleteDesignationMutation.mutate(id);
      }
    );
  };

  const handleBulkDelete = () => {
    confirm(
      {
        title: 'Delete Designations',
        description: `Delete ${selection.count} selected designation(s)? This action cannot be undone.`,
        confirmText: 'Delete',
        variant: 'destructive'
      },
      async () => {
        for (const id of selection.selectedKeys) {
          await deleteDesignationMutation.mutateAsync(id);
        }
        selection.clear();
      }
    );
  };



  // Show loading state
  if (isLoading) {
    return (
      <AppLayout>
        <PageSkeleton />
      </AppLayout>
    );
  }

  // Show error state
  if (error) {
    return (
      <AppLayout>
        <div className="flex items-center justify-center min-h-[400px]">
          <div className="text-center">
            <p className="text-destructive mb-4">Failed to load designations</p>
            <Button onClick={() => window.location.reload()}>Retry</Button>
          </div>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="space-y-6">
        <PageHeader title="Designations" subtitle="Manage staff designations and job titles" icon={Briefcase}>
          <Dialog open={isDialogOpen} onOpenChange={(open) => {
            setIsDialogOpen(open);
            if (!open) resetForm();
          }}>
            <DialogTrigger asChild>
              <Button className="gap-2">
                <Plus className="w-4 h-4" />
                Add Designation
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>{editingDesignation ? 'Edit Designation' : 'Add New Designation'}</DialogTitle>
                <DialogDescription>
                  {editingDesignation 
                    ? 'Update the designation details below.' 
                    : 'Create a new designation by filling out the form below.'}
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                {(user?.role === 'platform_admin' || user?.role === 'org_admin') && (
                  <div className="space-y-2">
                    <Label htmlFor="branchId">Branch *</Label>
                    <Select
                      value={formData.branchId}
                      onValueChange={(value) => setFormData({ ...formData, branchId: value })}
                      required
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select a branch" />
                      </SelectTrigger>
                      <SelectContent>
                        {branchesResponse?.data?.map((branch: any) => (
                          <SelectItem key={branch._id} value={branch._id}>
                            {branch.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
                <div className="space-y-2">
                  <Label htmlFor="name">Designation Name *</Label>
                  <Input
                    id="name"
                    placeholder="e.g., Teacher, Principal, Librarian"
                    value={formData.name}
                    onChange={e => setFormData({ ...formData, name: e.target.value })}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="description">Description</Label>
                  <Textarea
                    id="description"
                    placeholder="Optional description about this designation"
                    value={formData.description}
                    onChange={e => setFormData({ ...formData, description: e.target.value })}
                    rows={3}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="status">Status</Label>
                  <Select
                    value={formData.status}
                    onValueChange={(value: 'active' | 'inactive') => setFormData({ ...formData, status: value })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="active">Active</SelectItem>
                      <SelectItem value="inactive">Inactive</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
                    Cancel
                  </Button>
                  <Button 
                    type="submit" 
                    disabled={createDesignationMutation.isPending || updateDesignationMutation.isPending}
                  >
                    {(createDesignationMutation.isPending || updateDesignationMutation.isPending) && (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    )}
                    {editingDesignation ? 'Update' : 'Add'} Designation
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </PageHeader>

        <DataTable
          searchPlaceholder="Search by name or description..."
          searchValue={searchTerm}
          onSearchChange={setSearchTerm}
          filters={config.filters}
          filterValues={filterValues}
          onFilterChange={handleFilterChange}
          onFilterReset={handleFilterReset}
          exportConfig={{
            filename: 'designations',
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
          data={designations}
          isLoading={isLoading}
          error={error}
          emptyState={{
            icon: <Briefcase className="w-12 h-12 text-muted-foreground mx-auto mb-4" />,
            message: "No designations found"
          }}
        >
          <div className="overflow-x-auto">
            <BulkActionBar count={selection.count} onClear={selection.clear}>
              <Button size="sm" variant="destructive" className="h-7 gap-1" onClick={handleBulkDelete}>
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </Button>
            </BulkActionBar>
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="w-10 p-4">
                    <Checkbox
                      checked={selection.allSelected(designations)}
                      onCheckedChange={() => selection.toggleAll(designations)}
                      aria-label="Select all"
                    />
                  </th>
                  <th className="text-left p-4 font-semibold">Name</th>
                  <th className="text-left p-4 font-semibold">Description</th>
                  <th className="text-left p-4 font-semibold">Status</th>
                  <th className="text-left p-4 font-semibold">Created Date</th>
                  <th className="text-right p-4 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {designations.map(designation => (
                  <tr key={designation._id} className="border-b hover:bg-muted/50 transition-colors">
                    <td className="w-10 p-4" onClick={e => e.stopPropagation()}>
                      <Checkbox
                        checked={selection.isSelected(designation)}
                        onCheckedChange={() => selection.toggle(designation)}
                        aria-label="Select row"
                      />
                    </td>
                    <td className="p-4 font-medium">{designation.name}</td>
                    <td className="p-4 text-sm text-muted-foreground">{designation.description || 'N/A'}</td>
                    <td className="p-4">
                      <span className={`text-xs px-2 py-1 rounded-full ${
                        designation.status === 'active' 
                          ? 'bg-green-100 text-green-800' 
                          : 'bg-gray-100 text-gray-800'
                      }`}>
                        {designation.status}
                      </span>
                    </td>
                    <td className="p-4 text-sm text-muted-foreground">
                      {new Date(designation.createdAt).toLocaleDateString()}
                    </td>
                    <td className="p-4">
                      <div className="flex gap-1 justify-end">
                        <Button 
                          size="sm" 
                          variant="outline" 
                          onClick={() => handleEdit(designation)}
                          disabled={updateDesignationMutation.isPending}
                        >
                          <Edit className="w-4 h-4" />
                        </Button>
                        <Button 
                          size="sm" 
                          variant="outline" 
                          onClick={() => handleDelete(designation._id, designation.name)}
                          disabled={deleteDesignationMutation.isPending}
                        >
                          {deleteDesignationMutation.isPending ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Trash2 className="w-4 h-4" />
                          )}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </DataTable>
      </div>
      <ConfirmationComponent />
    </AppLayout>
  );
};

export default Designations;