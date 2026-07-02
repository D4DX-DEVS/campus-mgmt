import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { AppLayout } from '@/components/layout/AppLayout';
import { PageHeader } from '@/components/layout/PageHeader';
import { StatCard, StatGrid } from '@/components/common/StatCard';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useConfirmation } from '@/hooks/useConfirmation';
import { Checkbox } from '@/components/ui/checkbox';
import { BulkActionBar } from '@/components/ui/bulk-action-bar';
import { useRowSelection } from '@/hooks/useRowSelection';
import { useToast } from '@/hooks/use-toast';
import { couponService, Coupon, CouponFormData } from '@/services/couponService';
import { Plus, Edit, Trash2, Loader2, TicketPercent, BadgePercent, CheckCircle2, Ban } from 'lucide-react';

const emptyForm: CouponFormData = {
  code: '',
  description: '',
  discountType: 'percentage',
  discountValue: 10,
  appliesTo: 'all',
  status: 'active',
};

const Coupons = () => {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<Coupon | null>(null);
  const [formData, setFormData] = useState<CouponFormData>(emptyForm);
  const { toast } = useToast();
  const { confirm, ConfirmationComponent } = useConfirmation();
  const queryClient = useQueryClient();

  const { data: response, isLoading } = useQuery({
    queryKey: ['coupons'],
    queryFn: () => couponService.getAll(),
  });
  const coupons = response?.data || [];
  const selection = useRowSelection<any>((c: any) => c._id);
  const handleBulkDelete = () => {
    confirm(
      { title: 'Delete Selected', description: `Delete ${selection.count} selected coupon(s)? This action cannot be undone.`, confirmText: 'Delete', variant: 'destructive' },
      async () => {
        for (const id of selection.selectedKeys) { await deleteMutation.mutateAsync(id); }
        selection.clear();
      }
    );
  };

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['coupons'] });

  const createMutation = useMutation({
    mutationFn: (data: CouponFormData) => couponService.create(data),
    onSuccess: () => {
      toast({ title: 'Success', description: 'Coupon created successfully' });
      invalidate();
      setIsDialogOpen(false);
      setFormData(emptyForm);
    },
    onError: (error: any) => {
      toast({
        title: 'Error',
        description: error.response?.data?.message || "Couldn't create the coupon. Please try again.",
        variant: 'destructive',
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<CouponFormData> }) => couponService.update(id, data),
    onSuccess: () => {
      toast({ title: 'Success', description: 'Coupon updated successfully' });
      invalidate();
      setIsDialogOpen(false);
      setEditingCoupon(null);
      setFormData(emptyForm);
    },
    onError: (error: any) => {
      toast({
        title: 'Error',
        description: error.response?.data?.message || "Couldn't update the coupon. Please try again.",
        variant: 'destructive',
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => couponService.remove(id),
    onSuccess: () => {
      toast({ title: 'Success', description: 'Coupon deleted successfully' });
      invalidate();
    },
    onError: (error: any) => {
      toast({
        title: 'Error',
        description: error.response?.data?.message || "Couldn't delete the coupon. Please try again.",
        variant: 'destructive',
      });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload: CouponFormData = {
      ...formData,
      code: formData.code.trim().toUpperCase(),
      discountValue: Number(formData.discountValue),
      maxDiscountAmount: formData.maxDiscountAmount ? Number(formData.maxDiscountAmount) : undefined,
      minOrderAmount: formData.minOrderAmount ? Number(formData.minOrderAmount) : undefined,
      usageLimit: formData.usageLimit ? Number(formData.usageLimit) : undefined,
      perStudentLimit: formData.perStudentLimit ? Number(formData.perStudentLimit) : undefined,
    };
    if (editingCoupon) {
      updateMutation.mutate({ id: editingCoupon._id, data: payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  const handleEdit = (coupon: Coupon) => {
    setEditingCoupon(coupon);
    setFormData({
      code: coupon.code,
      description: coupon.description || '',
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
      maxDiscountAmount: coupon.maxDiscountAmount,
      minOrderAmount: coupon.minOrderAmount,
      appliesTo: coupon.appliesTo,
      validFrom: coupon.validFrom ? coupon.validFrom.slice(0, 10) : undefined,
      validUntil: coupon.validUntil ? coupon.validUntil.slice(0, 10) : undefined,
      usageLimit: coupon.usageLimit,
      perStudentLimit: coupon.perStudentLimit,
      status: coupon.status,
    });
    setIsDialogOpen(true);
  };

  const handleDelete = (coupon: Coupon) => {
    confirm(
      {
        title: 'Delete Coupon',
        description: `Are you sure you want to delete "${coupon.code}"? This action cannot be undone.`,
        confirmText: 'Delete',
        variant: 'destructive',
      },
      () => deleteMutation.mutate(coupon._id)
    );
  };

  const activeCoupons = coupons.filter((c) => c.status === 'active').length;
  const totalRedemptions = coupons.reduce((sum, c) => sum + (c.usedCount || 0), 0);

  const discountLabel = (coupon: Coupon) =>
    coupon.discountType === 'percentage'
      ? `${coupon.discountValue}%${coupon.maxDiscountAmount ? ` (max ${coupon.maxDiscountAmount})` : ''}`
      : `${coupon.discountValue} flat`;

  return (
    <AppLayout>
      <div className="space-y-6">
        <PageHeader
          title="Discount Coupons"
          subtitle="Create and manage discount coupons for online fee payments"
          icon={TicketPercent}
        >
          <Dialog
            open={isDialogOpen}
            onOpenChange={(open) => {
              setIsDialogOpen(open);
              if (!open) {
                setEditingCoupon(null);
                setFormData(emptyForm);
              }
            }}
          >
            <DialogTrigger asChild>
              <Button className="gap-2">
                <Plus className="w-4 h-4" />
                New Coupon
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>{editingCoupon ? 'Edit Coupon' : 'Create Coupon'}</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="code">Coupon Code *</Label>
                    <Input
                      id="code"
                      placeholder="e.g. WELCOME10"
                      value={formData.code}
                      onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                      required
                      minLength={3}
                      maxLength={24}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Status</Label>
                    <Select
                      value={formData.status}
                      onValueChange={(value: 'active' | 'inactive') => setFormData({ ...formData, status: value })}
                    >
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="active">Active</SelectItem>
                        <SelectItem value="inactive">Inactive</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="description">Description</Label>
                  <Textarea
                    id="description"
                    placeholder="Optional note shown internally"
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    rows={2}
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Discount Type *</Label>
                    <Select
                      value={formData.discountType}
                      onValueChange={(value: 'percentage' | 'fixed') => setFormData({ ...formData, discountType: value })}
                    >
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="percentage">Percentage (%)</SelectItem>
                        <SelectItem value="fixed">Fixed Amount</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="discountValue">
                      {formData.discountType === 'percentage' ? 'Discount (%) *' : 'Discount Amount *'}
                    </Label>
                    <Input
                      id="discountValue"
                      type="number"
                      min={0.001}
                      max={formData.discountType === 'percentage' ? 100 : undefined}
                      step="any"
                      value={formData.discountValue}
                      onChange={(e) => setFormData({ ...formData, discountValue: Number(e.target.value) })}
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  {formData.discountType === 'percentage' && (
                    <div className="space-y-2">
                      <Label htmlFor="maxDiscountAmount">Max Discount Cap</Label>
                      <Input
                        id="maxDiscountAmount"
                        type="number"
                        min={0}
                        step="any"
                        placeholder="No cap"
                        value={formData.maxDiscountAmount ?? ''}
                        onChange={(e) =>
                          setFormData({ ...formData, maxDiscountAmount: e.target.value ? Number(e.target.value) : undefined })
                        }
                      />
                    </div>
                  )}
                  <div className="space-y-2">
                    <Label htmlFor="minOrderAmount">Minimum Order Amount</Label>
                    <Input
                      id="minOrderAmount"
                      type="number"
                      min={0}
                      step="any"
                      placeholder="No minimum"
                      value={formData.minOrderAmount ?? ''}
                      onChange={(e) =>
                        setFormData({ ...formData, minOrderAmount: e.target.value ? Number(e.target.value) : undefined })
                      }
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="validFrom">Valid From</Label>
                    <Input
                      id="validFrom"
                      type="date"
                      value={formData.validFrom || ''}
                      onChange={(e) => setFormData({ ...formData, validFrom: e.target.value || undefined })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="validUntil">Valid Until</Label>
                    <Input
                      id="validUntil"
                      type="date"
                      value={formData.validUntil || ''}
                      onChange={(e) => setFormData({ ...formData, validUntil: e.target.value || undefined })}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="usageLimit">Total Usage Limit</Label>
                    <Input
                      id="usageLimit"
                      type="number"
                      min={1}
                      placeholder="Unlimited"
                      value={formData.usageLimit ?? ''}
                      onChange={(e) =>
                        setFormData({ ...formData, usageLimit: e.target.value ? Number(e.target.value) : undefined })
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="perStudentLimit">Per-Student Limit</Label>
                    <Input
                      id="perStudentLimit"
                      type="number"
                      min={1}
                      placeholder="Unlimited"
                      value={formData.perStudentLimit ?? ''}
                      onChange={(e) =>
                        setFormData({ ...formData, perStudentLimit: e.target.value ? Number(e.target.value) : undefined })
                      }
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={createMutation.isPending || updateMutation.isPending}>
                    {(createMutation.isPending || updateMutation.isPending) && (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    )}
                    {editingCoupon ? 'Update Coupon' : 'Create Coupon'}
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </PageHeader>

        <StatGrid columns={3}>
          <StatCard label="Total Coupons" value={coupons.length} icon={TicketPercent} tone="blue" />
          <StatCard label="Active Coupons" value={activeCoupons} icon={CheckCircle2} tone="green" />
          <StatCard label="Total Redemptions" value={totalRedemptions} icon={BadgePercent} tone="purple" />
        </StatGrid>

        <Card>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="flex items-center justify-center py-16">
                <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
              </div>
            ) : coupons.length === 0 ? (
              <div className="py-16 text-center text-sm text-muted-foreground">
                No coupons yet. Create your first coupon to offer discounts on online fee payments.
              </div>
            ) : (
              <div className="overflow-x-auto">
                  <BulkActionBar count={selection.count} onClear={selection.clear}><Button size="sm" variant="destructive" className="h-7 gap-1" onClick={handleBulkDelete}><Trash2 className="h-3.5 w-3.5" /> Delete</Button></BulkActionBar>
                <table className="w-full border-collapse">
                  <thead>
                    <tr className="border-b bg-muted/50">
                      <th className="w-10 p-4"><Checkbox checked={selection.allSelected(coupons)} onCheckedChange={() => selection.toggleAll(coupons)} aria-label="Select all" /></th>
                        <th className="text-left p-4 text-sm font-medium text-muted-foreground">Code</th>
                      <th className="text-left p-4 text-sm font-medium text-muted-foreground">Discount</th>
                      <th className="text-left p-4 text-sm font-medium text-muted-foreground">Validity</th>
                      <th className="text-left p-4 text-sm font-medium text-muted-foreground">Usage</th>
                      <th className="text-left p-4 text-sm font-medium text-muted-foreground">Status</th>
                      <th className="text-right p-4 text-sm font-medium text-muted-foreground">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {coupons.map((coupon) => (
                      <tr key={coupon._id} className="border-b hover:bg-muted/50 transition-colors">
                          <td className="w-10 p-4" onClick={e => e.stopPropagation()}><Checkbox checked={selection.isSelected(coupon)} onCheckedChange={() => selection.toggle(coupon)} aria-label="Select row" /></td>
                        <td className="p-4">
                          <div className="font-mono font-semibold">{coupon.code}</div>
                          {coupon.description && (
                            <div className="text-xs text-muted-foreground mt-0.5">{coupon.description}</div>
                          )}
                        </td>
                        <td className="p-4 text-sm">{discountLabel(coupon)}</td>
                        <td className="p-4 text-sm text-muted-foreground">
                          {coupon.validFrom || coupon.validUntil ? (
                            <>
                              {coupon.validFrom ? new Date(coupon.validFrom).toLocaleDateString() : '—'}
                              {' → '}
                              {coupon.validUntil ? new Date(coupon.validUntil).toLocaleDateString() : 'No expiry'}
                            </>
                          ) : (
                            'Always valid'
                          )}
                        </td>
                        <td className="p-4 text-sm">
                          {coupon.usedCount}
                          {coupon.usageLimit ? ` / ${coupon.usageLimit}` : ''}
                        </td>
                        <td className="p-4">
                          <span
                            className={`inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full ${
                              coupon.status === 'active'
                                ? 'bg-green-50 text-green-700'
                                : 'bg-gray-100 text-gray-600'
                            }`}
                          >
                            {coupon.status === 'active' ? (
                              <CheckCircle2 className="w-3 h-3" />
                            ) : (
                              <Ban className="w-3 h-3" />
                            )}
                            {coupon.status === 'active' ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td className="p-4">
                          <div className="flex gap-1 justify-end">
                            <Button size="sm" variant="outline" onClick={() => handleEdit(coupon)}>
                              <Edit className="w-4 h-4" />
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => handleDelete(coupon)}>
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
      <ConfirmationComponent />
    </AppLayout>
  );
};

export default Coupons;
