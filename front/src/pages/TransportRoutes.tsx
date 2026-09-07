import { useState } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { DataTable } from '@/components/ui/data-table';
import { Checkbox } from '@/components/ui/checkbox';
import { BulkActionBar } from '@/components/ui/bulk-action-bar';
import { useRowSelection } from '@/hooks/useRowSelection';
import { useConfirmation } from '@/hooks/useConfirmation';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Plus, Edit, Trash2, Loader2, MapPin, Users, Car, Route, Info, AlertCircle, Check, Map as MapIcon, Clock, Phone, Eye, MoreHorizontal } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { StatCard, StatGrid } from '@/components/common/StatCard';
import { RouteMap } from '@/components/transport/RouteMap';
import { useToast } from '@/hooks/use-toast';
import { 
  useTransportRoutes, 
  useCreateTransportRoute, 
  useUpdateTransportRoute, 
  useDeleteTransportRoute 
} from '@/hooks/useTransportRoutes';
import { Vehicle, RouteStop } from '@/services/transportRouteService';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { formatters } from '@/utils/exportUtils';
import { pageConfigurations } from '@/utils/pageTemplates';
import { useAuth } from '@/contexts/AuthContext';
import { useBranches } from '@/hooks/useBranches';

const TransportRoutes = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [filterBranchId, setFilterBranchId] = useState<string>('all');
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingRoute, setEditingRoute] = useState<any>(null);
  const [mapRoute, setMapRoute] = useState<any>(null);
  const [viewingRoute, setViewingRoute] = useState<any>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const { toast } = useToast();
  const { confirm, ConfirmationComponent } = useConfirmation();
  const { user } = useAuth();
  const isSuperAdmin = (user?.role === 'platform_admin' || user?.role === 'org_admin');

  const { data: branchesResponse } = useBranches();
  const branches = branchesResponse?.data || [];

  const { data: routesResponse, isLoading, error } = useTransportRoutes({
    page: currentPage,
    limit: itemsPerPage,
    search: searchTerm,
    ...(isSuperAdmin && filterBranchId !== 'all' ? { branchId: filterBranchId } : {})
  });

  const createRouteMutation = useCreateTransportRoute();
  const updateRouteMutation = useUpdateTransportRoute();
  const deleteRouteMutation = useDeleteTransportRoute();
  const selection = useRowSelection<any>((r: any) => r._id);
  const handleBulkDelete = () => {
    confirm(
      { title: 'Delete Selected', description: `Delete ${selection.count} selected route(s)? This action cannot be undone.`, confirmText: 'Delete', variant: 'destructive' },
      async () => {
        for (const id of selection.selectedKeys) { await deleteRouteMutation.mutateAsync(id); }
        selection.clear();
      }
    );
  };


  const [formData, setFormData] = useState({
    routeName: '',
    routeCode: '',
    description: '',
    vehicles: [] as Vehicle[],
    stops: [] as RouteStop[],
    status: 'active' as 'active' | 'inactive',
    branchId: ''
  });

  const [validationErrors, setValidationErrors] = useState<string[]>([]);

  const resetForm = () => {
    setFormData({
      routeName: '',
      routeCode: '',
      description: '',
      vehicles: [],
      stops: [],
      status: 'active',
      branchId: ''
    });
    setEditingRoute(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    const errors: string[] = [];

    if (isSuperAdmin && !formData.branchId) {
      errors.push('Branch is required for super admin');
    }
    
    // Validate vehicles have all required fields (if any vehicles added)
    formData.vehicles.forEach((vehicle, index) => {
      if (!vehicle.vehicleNumber) errors.push(`Vehicle ${index + 1}: Vehicle number is required`);
      if (!vehicle.driverName) errors.push(`Vehicle ${index + 1}: Driver name is required`);
      if (!vehicle.driverPhone) errors.push(`Vehicle ${index + 1}: Driver phone is required`);
    });
    
    // Validate stops have names
    formData.stops.forEach((stop, index) => {
      if (!stop.name?.trim()) errors.push(`Stop ${index + 1}: Stop name is required`);
    });

    if (errors.length > 0) {
      setValidationErrors(errors);
      toast({
        title: 'Validation Error',
        description: `Please fix ${errors.length} error(s) before submitting`,
        variant: 'destructive',
      });
      return;
    }
    
    setValidationErrors([]);

    const payload = {
      ...formData,
      ...(isSuperAdmin && formData.branchId ? { branchId: formData.branchId } : {})
    };

    try {
      if (editingRoute) {
        await updateRouteMutation.mutateAsync({
          id: editingRoute._id,
          data: payload
        });
      } else {
        await createRouteMutation.mutateAsync(payload);
      }
      
      setIsDialogOpen(false);
      resetForm();
    } catch (error) {
      // Error handling is done in the mutation hooks
    }
  };

  const handleEdit = (route: any) => {
    setEditingRoute(route);
    setFormData({
      routeName: route.routeName,
      routeCode: route.routeCode,
      description: route.description || '',
      vehicles: route.vehicles || [],
      stops: route.stops || [],
      status: route.status,
      branchId: route.branchId || ''
    });
    setIsDialogOpen(true);
  };

  const handleDelete = (id: string, routeName: string) => {
    confirm(
      {
        title: 'Delete Transport Route',
        description: `Are you sure you want to delete "${routeName}"? This action cannot be undone.`,
        confirmText: 'Delete',
        variant: 'destructive'
      },
      () => {
        deleteRouteMutation.mutate(id);
      }
    );
  };

  const routes = routesResponse?.data || [];
  const pagination = routesResponse?.pagination;

  const handleItemsPerPageChange = (newItemsPerPage: number) => {
    setItemsPerPage(newItemsPerPage);
    setCurrentPage(1);
  };

  if (error) {
    return (
      <AppLayout>
        <div className="flex items-center justify-center h-64">
          <div className="text-center">
            <p className="text-destructive mb-4">Failed to load transport routes</p>
            <Button onClick={() => window.location.reload()}>Retry</Button>
          </div>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="space-y-6">
        <PageHeader title="Transport Routes" subtitle="Manage transport routes and vehicle information. Transport fees are configured in Fee Structures." icon={MapPin}>
          <Dialog open={isDialogOpen} onOpenChange={(open) => {
            setIsDialogOpen(open);
            if (!open) resetForm();
          }}>
            <DialogTrigger asChild>
              <Button className="gap-2">
                <Plus className="w-4 h-4" />
                Add Transport Route
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Route className="w-5 h-5" />
                  {editingRoute ? 'Edit Transport Route' : 'Add New Transport Route'}
                </DialogTitle>
                <DialogDescription>
                  {editingRoute ? 'Update transport route information and vehicle details' : 'Create a transport route with basic information and vehicle details'}
                </DialogDescription>
              </DialogHeader>
              
              {validationErrors.length > 0 && (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>
                    <div className="font-semibold mb-1">Please fix the following errors:</div>
                    <ul className="list-disc list-inside space-y-1 text-sm">
                      {validationErrors.slice(0, 5).map((error, idx) => (
                        <li key={idx}>{error}</li>
                      ))}
                      {validationErrors.length > 5 && (
                        <li className="text-muted-foreground">...and {validationErrors.length - 5} more</li>
                      )}
                    </ul>
                  </AlertDescription>
                </Alert>
              )}
              
              <form onSubmit={handleSubmit} className="space-y-6">
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base flex items-center gap-2">
                      <Info className="w-4 h-4 text-blue-500" />
                      Basic Information
                    </CardTitle>
                    <CardDescription className="text-sm">
                      Enter the route identification details
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                {isSuperAdmin && (
                  <div className="space-y-2 mb-4">
                    <Label htmlFor="branchId">Branch *</Label>
                    <Select
                      value={formData.branchId}
                      onValueChange={value => setFormData({ ...formData, branchId: value })}
                      required
                    >
                      <SelectTrigger id="branchId">
                        <SelectValue placeholder="Select branch" />
                      </SelectTrigger>
                      <SelectContent>
                        {branches.map((branch: any) => (
                          <SelectItem key={branch._id} value={branch._id}>
                            {branch.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="routeName">Route Name *</Label>
                    <Input
                      id="routeName"
                      placeholder="e.g., Route A, North Zone"
                      value={formData.routeName}
                      onChange={e => setFormData({ ...formData, routeName: e.target.value })}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="routeCode">Route Code *</Label>
                    <Input
                      id="routeCode"
                      placeholder="e.g., RT-A, NZ-01"
                      value={formData.routeCode}
                      onChange={e => setFormData({ ...formData, routeCode: e.target.value.toUpperCase() })}
                      required
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="description">Description</Label>
                  <Textarea
                    id="description"
                    placeholder="Enter route description and coverage areas (e.g., Covers Manama, Riffa areas)"
                    value={formData.description}
                    onChange={e => setFormData({ ...formData, description: e.target.value })}
                    rows={3}
                  />
                </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base flex items-center gap-2">
                      <Car className="w-4 h-4 text-purple-500" />
                      Vehicle & Driver Information
                    </CardTitle>
                    <CardDescription className="text-sm">
                      Add vehicle details and driver contact information for this route
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                <div className="space-y-4">
                  <div className="flex items-center justify-end">
                    <Button
                      type="button"
                      variant="default"
                      size="sm"
                      onClick={() => {
                        setFormData({
                          ...formData,
                          vehicles: [
                            ...formData.vehicles,
                            { vehicleNumber: '', driverName: '', driverPhone: '' }
                          ]
                        });
                      }}
                    >
                      <Plus className="w-4 h-4 mr-1" />
                      Add Vehicle
                    </Button>
                  </div>
                  
                  {formData.vehicles.length > 0 ? (
                    <div className="space-y-3">
                      {formData.vehicles.map((vehicle, index) => (
                        <div key={index} className="grid grid-cols-1 gap-3 items-end p-4 border-2 rounded-lg bg-gradient-to-r from-purple-50 to-blue-50 hover:shadow-md transition-shadow sm:grid-cols-2 lg:grid-cols-4">
                          <div>
                            <Label className="text-sm font-semibold flex items-center gap-1">
                              <Car className="w-3 h-3" />
                              Vehicle Number *
                            </Label>
                            <Input
                              placeholder="BH-12-3456"
                              value={vehicle.vehicleNumber}
                              onChange={(e) => {
                                const newVehicles = [...formData.vehicles];
                                newVehicles[index] = {
                                  ...newVehicles[index],
                                  vehicleNumber: e.target.value
                                };
                                setFormData({ ...formData, vehicles: newVehicles });
                              }}
                            />
                          </div>
                          <div>
                            <Label className="text-sm font-semibold flex items-center gap-1">
                              <Users className="w-3 h-3" />
                              Driver Name *
                            </Label>
                            <Input
                              placeholder="Full name"
                              value={vehicle.driverName}
                              onChange={(e) => {
                                const newVehicles = [...formData.vehicles];
                                newVehicles[index] = {
                                  ...newVehicles[index],
                                  driverName: e.target.value
                                };
                                setFormData({ ...formData, vehicles: newVehicles });
                              }}
                            />
                          </div>
                          <div>
                            <Label className="text-sm font-semibold flex items-center gap-1">
                              <Phone className="h-4 w-4" /> Driver Phone *
                            </Label>
                            <Input
                              type="tel"
                              placeholder="+973 XXXX XXXX"
                              value={vehicle.driverPhone}
                              onChange={(e) => {
                                const newVehicles = [...formData.vehicles];
                                newVehicles[index] = {
                                  ...newVehicles[index],
                                  driverPhone: e.target.value
                                };
                                setFormData({ ...formData, vehicles: newVehicles });
                              }}
                            />
                          </div>
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            onClick={() => {
                              const newVehicles = formData.vehicles.filter((_, i) => i !== index);
                              setFormData({ ...formData, vehicles: newVehicles });
                            }}
                            title="Remove vehicle"
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <Alert>
                      <Car className="h-4 w-4" />
                      <AlertDescription>
                        <div className="font-semibold mb-1">No vehicles added</div>
                        <p className="text-sm">Click "Add Vehicle" above to add vehicle and driver information for this route (optional).</p>
                      </AlertDescription>
                    </Alert>
                  )}
                </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base flex items-center gap-2">
                      <MapIcon className="w-4 h-4 text-emerald-600" />
                      Route Stops & Map
                    </CardTitle>
                    <CardDescription className="text-sm">
                      Add stops in pickup order. Click on the map to drop a stop at that location, or type coordinates manually.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      <div className="flex items-center justify-end">
                        <Button
                          type="button"
                          variant="default"
                          size="sm"
                          onClick={() => {
                            setFormData({
                              ...formData,
                              stops: [
                                ...formData.stops,
                                { name: `Stop ${formData.stops.length + 1}`, lat: null, lng: null, pickupTime: '', dropTime: '' }
                              ]
                            });
                          }}
                        >
                          <Plus className="w-4 h-4 mr-1" />
                          Add Stop
                        </Button>
                      </div>

                      {formData.stops.length > 0 ? (
                        <div className="space-y-3">
                          {formData.stops.map((stop, index) => (
                            <div key={index} className="grid grid-cols-12 gap-2 items-end p-3 border rounded-lg bg-muted/30">
                              <div className="col-span-3">
                                <Label className="text-xs font-semibold flex items-center gap-1">
                                  <MapPin className="w-3 h-3" />
                                  Stop {index + 1} Name *
                                </Label>
                                <Input
                                  placeholder="e.g. City Centre"
                                  value={stop.name}
                                  onChange={(e) => {
                                    const stops = [...formData.stops];
                                    stops[index] = { ...stops[index], name: e.target.value };
                                    setFormData({ ...formData, stops });
                                  }}
                                />
                              </div>
                              <div className="col-span-2">
                                <Label className="text-xs font-semibold">Latitude</Label>
                                <Input
                                  type="number"
                                  step="any"
                                  placeholder="26.2285"
                                  value={stop.lat ?? ''}
                                  onChange={(e) => {
                                    const stops = [...formData.stops];
                                    stops[index] = { ...stops[index], lat: e.target.value === '' ? null : Number(e.target.value) };
                                    setFormData({ ...formData, stops });
                                  }}
                                />
                              </div>
                              <div className="col-span-2">
                                <Label className="text-xs font-semibold">Longitude</Label>
                                <Input
                                  type="number"
                                  step="any"
                                  placeholder="50.5860"
                                  value={stop.lng ?? ''}
                                  onChange={(e) => {
                                    const stops = [...formData.stops];
                                    stops[index] = { ...stops[index], lng: e.target.value === '' ? null : Number(e.target.value) };
                                    setFormData({ ...formData, stops });
                                  }}
                                />
                              </div>
                              <div className="col-span-2">
                                <Label className="text-xs font-semibold flex items-center gap-1">
                                  <Clock className="w-3 h-3" />
                                  Pickup
                                </Label>
                                <Input
                                  type="time"
                                  value={stop.pickupTime || ''}
                                  onChange={(e) => {
                                    const stops = [...formData.stops];
                                    stops[index] = { ...stops[index], pickupTime: e.target.value };
                                    setFormData({ ...formData, stops });
                                  }}
                                />
                              </div>
                              <div className="col-span-2">
                                <Label className="text-xs font-semibold flex items-center gap-1">
                                  <Clock className="w-3 h-3" />
                                  Drop
                                </Label>
                                <Input
                                  type="time"
                                  value={stop.dropTime || ''}
                                  onChange={(e) => {
                                    const stops = [...formData.stops];
                                    stops[index] = { ...stops[index], dropTime: e.target.value };
                                    setFormData({ ...formData, stops });
                                  }}
                                />
                              </div>
                              <div className="col-span-1 flex justify-end">
                                <Button
                                  type="button"
                                  variant="destructive"
                                  size="sm"
                                  onClick={() => {
                                    const stops = formData.stops.filter((_, i) => i !== index);
                                    setFormData({ ...formData, stops });
                                  }}
                                  title="Remove stop"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </Button>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <Alert>
                          <MapPin className="h-4 w-4" />
                          <AlertDescription>
                            <div className="font-semibold mb-1">No stops added</div>
                            <p className="text-sm">Click "Add Stop" or click directly on the map below to add a stop at that point (optional).</p>
                          </AlertDescription>
                        </Alert>
                      )}

                      <RouteMap
                        stops={formData.stops}
                        height="280px"
                        onMapClick={(lat, lng) => {
                          setFormData((prev) => ({
                            ...prev,
                            stops: [
                              ...prev.stops,
                              {
                                name: `Stop ${prev.stops.length + 1}`,
                                lat: Number(lat.toFixed(6)),
                                lng: Number(lng.toFixed(6)),
                                pickupTime: '',
                                dropTime: ''
                              }
                            ]
                          }));
                        }}
                      />
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base flex items-center gap-2">
                      <Check className="w-4 h-4 text-green-500" />
                      Status
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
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
                  </CardContent>
                </Card>

                <div className="flex gap-2 justify-end pt-4 border-t">
                  <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
                    Cancel
                  </Button>
                  <Button 
                    type="submit" 
                    disabled={createRouteMutation.isPending || updateRouteMutation.isPending}
                  >
                    {(createRouteMutation.isPending || updateRouteMutation.isPending) && (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    )}
                    {editingRoute ? 'Update' : 'Create'} Route
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </PageHeader>

        {/* Stats Overview */}
        <StatGrid columns={3}>
          <StatCard label="Total Routes" value={pagination?.total || 0} icon={Route} tone="blue" />
          <StatCard label="Active Routes" value={routes.filter((r: any) => r.status === 'active').length} icon={Check} tone="green" />
          <StatCard label="Total Vehicles" value={routes.reduce((sum: number, r: any) => sum + (r.vehicles?.length || 0), 0)} icon={Car} tone="purple" />
        </StatGrid>

        {isSuperAdmin && branches.length > 0 && (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
            <Label className="text-sm font-medium shrink-0">Filter by Branch:</Label>
            <Select value={filterBranchId} onValueChange={(val) => { setFilterBranchId(val); setCurrentPage(1); }}>
              <SelectTrigger className="w-full sm:w-56">
                <SelectValue placeholder="All Branches" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Branches</SelectItem>
                {branches.map((branch: any) => (
                  <SelectItem key={branch._id} value={branch._id}>{branch.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        <DataTable
          searchPlaceholder="Search by route name or code..."
          searchValue={searchTerm}
          onSearchChange={setSearchTerm}
          exportConfig={{
            filename: 'transport_routes',
            columns: pageConfigurations.transportRoutes.exportColumns.map(col => ({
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
          data={routes}
          isLoading={isLoading}
          error={error}
          emptyState={{
            icon: <MapPin className="w-12 h-12 text-muted-foreground mx-auto mb-4" />,
            message: "No transport routes found"
          }}
        >
          <BulkActionBar count={selection.count} onClear={selection.clear}><Button size="sm" variant="destructive" className="h-7 gap-1" onClick={handleBulkDelete}><Trash2 className="h-3.5 w-3.5" /> Delete</Button></BulkActionBar>

          {/* Mobile: stacked cards */}
          <div className="md:hidden space-y-3">
            {routes.map((route: any) => (
              <div key={route._id} className="min-w-0 rounded-lg border bg-background p-3 space-y-2.5">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="pt-0.5 shrink-0">
                    <Checkbox checked={selection.isSelected(route)} onCheckedChange={() => selection.toggle(route)} aria-label={`Select ${route.routeName}`} />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold break-words">{route.routeName}</p>
                      <Badge variant={route.status === 'active' ? 'default' : 'secondary'} className={`shrink-0 ${route.status === 'active' ? 'bg-green-500' : ''}`}>
                        {route.status === 'active' ? '✓ Active' : 'Inactive'}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground font-mono break-words">{route.routeCode}</p>
                    <div className="flex items-center gap-1 text-xs text-muted-foreground">
                      <Car className="w-3 h-3 shrink-0" />
                      {route.vehicles?.length > 0 ? `${route.vehicles.length} vehicle(s)` : 'No vehicles'}
                    </div>
                    {isSuperAdmin && (
                      <p className="text-xs text-muted-foreground break-words">
                        {branches.find((b: any) => b._id === route.branchId)?.name || '—'}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" className="h-10" onClick={() => setViewingRoute(route)}>
                    <Eye className="w-4 h-4 mr-1" /> View Details
                  </Button>
                  <Button size="sm" variant="outline" className="h-10 w-10 p-0 shrink-0" onClick={() => handleEdit(route)} aria-label={`Edit ${route.routeName}`}>
                    <Edit className="w-4 h-4" />
                  </Button>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button size="sm" variant="outline" className="h-10 w-10 p-0 shrink-0" aria-label={`More actions for ${route.routeName}`}>
                        <MoreHorizontal className="w-4 h-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => setMapRoute(route)}>
                        <MapIcon className="w-4 h-4 mr-2" /> View Route Map
                      </DropdownMenuItem>
                      <DropdownMenuItem className="text-destructive" disabled={deleteRouteMutation.isPending} onClick={() => handleDelete(route._id, route.routeName)}>
                        <Trash2 className="w-4 h-4 mr-2" /> Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop: essential columns — description and per-vehicle list live in View Details */}
          <div className="hidden md:block min-w-0 overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="w-10 p-3"><Checkbox checked={selection.allSelected(routes)} onCheckedChange={() => selection.toggleAll(routes)} aria-label="Select all" /></th>
                  <th className="text-left p-3 font-semibold">Route Code</th>
                  <th className="text-left p-3 font-semibold">Route Name</th>
                  {isSuperAdmin && <th className="text-left p-3 font-semibold">Branch</th>}
                  <th className="text-left p-3 font-semibold">Vehicles</th>
                  <th className="text-left p-3 font-semibold">Status</th>
                  <th className="text-right p-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {routes.map((route: any) => (
                  <tr key={route._id} className="border-b hover:bg-muted/30 cursor-pointer" onClick={() => setViewingRoute(route)}>
                    <td className="w-10 p-3" onClick={e => e.stopPropagation()}><Checkbox checked={selection.isSelected(route)} onCheckedChange={() => selection.toggle(route)} aria-label="Select row" /></td>
                    <td className="p-3">
                      <span className="font-mono text-sm font-semibold">{route.routeCode}</span>
                    </td>
                    <td className="p-3 max-w-[220px]">
                      <span className="font-semibold block truncate">{route.routeName}</span>
                    </td>
                    {isSuperAdmin && (
                      <td className="p-3 max-w-[160px]">
                        <span className="text-sm block truncate">
                          {branches.find((b: any) => b._id === route.branchId)?.name || <span className="text-muted-foreground text-xs">—</span>}
                        </span>
                      </td>
                    )}
                    <td className="p-3">
                      {route.vehicles?.length > 0 ? (
                        <span className="text-xs text-muted-foreground">{route.vehicles.length} vehicle(s)</span>
                      ) : (
                        <span className="text-xs text-muted-foreground">No vehicles</span>
                      )}
                    </td>
                    <td className="p-3">
                      <Badge
                        variant={route.status === 'active' ? 'default' : 'secondary'}
                        className={route.status === 'active' ? 'bg-green-500' : ''}
                      >
                        {route.status === 'active' ? '✓ Active' : 'Inactive'}
                      </Badge>
                    </td>
                    <td className="p-3" onClick={e => e.stopPropagation()}>
                      <div className="flex gap-2 justify-end">
                        <Button size="sm" variant="outline" onClick={() => handleEdit(route)}>
                          <Edit className="w-4 h-4" />
                        </Button>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button size="sm" variant="outline">
                              <MoreHorizontal className="w-4 h-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => setViewingRoute(route)}>
                              <Eye className="w-4 h-4 mr-2" /> View Details
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => setMapRoute(route)}>
                              <MapIcon className="w-4 h-4 mr-2" /> View Route Map
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              className="text-destructive"
                              disabled={deleteRouteMutation.isPending}
                              onClick={() => handleDelete(route._id, route.routeName)}
                            >
                              {deleteRouteMutation.isPending ? (
                                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                              ) : (
                                <Trash2 className="w-4 h-4 mr-2" />
                              )}
                              Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </DataTable>
      </div>

      {/* View Details Dialog */}
      <Dialog open={!!viewingRoute} onOpenChange={(open) => !open && setViewingRoute(null)}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 break-words">
              <Route className="w-5 h-5 shrink-0" />
              {viewingRoute?.routeName}
            </DialogTitle>
            <DialogDescription>Route details and vehicle information</DialogDescription>
          </DialogHeader>
          {viewingRoute && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-muted-foreground">Route Code</p>
                  <p className="font-mono font-semibold break-words">{viewingRoute.routeCode}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Status</p>
                  <Badge
                    variant={viewingRoute.status === 'active' ? 'default' : 'secondary'}
                    className={viewingRoute.status === 'active' ? 'bg-green-500' : ''}
                  >
                    {viewingRoute.status === 'active' ? '✓ Active' : 'Inactive'}
                  </Badge>
                </div>
                {isSuperAdmin && (
                  <div className="sm:col-span-2">
                    <p className="text-xs text-muted-foreground">Branch</p>
                    <p className="break-words">
                      {branches.find((b: any) => b._id === viewingRoute.branchId)?.name || '—'}
                    </p>
                  </div>
                )}
                {viewingRoute.description && (
                  <div className="sm:col-span-2">
                    <p className="text-xs text-muted-foreground">Description</p>
                    <p className="break-words whitespace-normal">{viewingRoute.description}</p>
                  </div>
                )}
              </div>

              <div>
                <p className="text-xs text-muted-foreground mb-2">Vehicles</p>
                {viewingRoute.vehicles?.length > 0 ? (
                  <div className="space-y-2">
                    {viewingRoute.vehicles.map((v: any, idx: number) => (
                      <div key={idx} className="rounded-md border p-3 text-sm space-y-1">
                        <div className="flex items-center gap-1 font-medium">
                          <Car className="w-3 h-3 shrink-0" />
                          <span className="break-words">{v.vehicleNumber}</span>
                        </div>
                        {v.driverName && (
                          <div className="flex items-center gap-1 text-muted-foreground">
                            <Users className="w-3 h-3 shrink-0" />
                            <span className="break-words">{v.driverName}</span>
                          </div>
                        )}
                        {v.driverPhone && (
                          <div className="flex items-center gap-1 text-muted-foreground">
                            <Phone className="w-3 h-3 shrink-0" />
                            <span className="break-words">{v.driverPhone}</span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">No vehicles added</p>
                )}
              </div>

              <div className="flex flex-wrap gap-2 justify-end pt-2 border-t">
                <Button variant="outline" onClick={() => { setMapRoute(viewingRoute); setViewingRoute(null); }}>
                  <MapIcon className="w-4 h-4 mr-2" /> View Map
                </Button>
                <Button variant="outline" onClick={() => { handleEdit(viewingRoute); setViewingRoute(null); }}>
                  <Edit className="w-4 h-4 mr-2" /> Edit
                </Button>
                <Button
                  variant="outline"
                  className="text-destructive hover:text-destructive"
                  disabled={deleteRouteMutation.isPending}
                  onClick={() => { handleDelete(viewingRoute._id, viewingRoute.routeName); setViewingRoute(null); }}
                >
                  {deleteRouteMutation.isPending ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <Trash2 className="w-4 h-4 mr-2" />
                  )}
                  Delete
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Route map viewer */}
      <Dialog open={!!mapRoute} onOpenChange={(open) => { if (!open) setMapRoute(null); }}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <MapIcon className="w-5 h-5" />
              {mapRoute?.routeName} — Route Map
            </DialogTitle>
            <DialogDescription>
              Stops, timings and assigned vehicles for route {mapRoute?.routeCode}
            </DialogDescription>
          </DialogHeader>
          {mapRoute && (
            <div className="space-y-4">
              <RouteMap stops={mapRoute.stops || []} height="340px" />

              {(mapRoute.stops?.length || 0) > 0 ? (
                <div className="grid gap-2 sm:grid-cols-2">
                  {mapRoute.stops.map((stop: any, index: number) => (
                    <div key={index} className="flex items-center justify-between rounded-lg border p-3">
                      <div className="flex items-center gap-2">
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                          {index + 1}
                        </span>
                        <div>
                          <p className="text-sm font-medium">{stop.name}</p>
                          {(stop.pickupTime || stop.dropTime) && (
                            <p className="text-xs text-muted-foreground">
                              {stop.pickupTime ? `Pickup ${stop.pickupTime}` : ''}
                              {stop.pickupTime && stop.dropTime ? ' • ' : ''}
                              {stop.dropTime ? `Drop ${stop.dropTime}` : ''}
                            </p>
                          )}
                        </div>
                      </div>
                      {typeof stop.lat === 'number' && typeof stop.lng === 'number' && (
                        <a
                          href={`https://www.google.com/maps?q=${stop.lat},${stop.lng}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-primary hover:underline"
                        >
                          Open
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No stops recorded for this route yet. Edit the route to add stops.</p>
              )}

              {(mapRoute.vehicles?.length || 0) > 0 && (
                <div className="rounded-lg border bg-muted/30 p-3">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Vehicles & Drivers</p>
                  <div className="grid gap-1 sm:grid-cols-2">
                    {mapRoute.vehicles.map((v: any, idx: number) => (
                      <div key={idx} className="flex items-center gap-2 text-sm">
                        <Car className="h-3.5 w-3.5 text-muted-foreground" />
                        <span className="font-medium">{v.vehicleNumber}</span>
                        <span className="text-muted-foreground">{v.driverName} • {v.driverPhone}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmationComponent />
    </AppLayout>
  );
};

export default TransportRoutes;
