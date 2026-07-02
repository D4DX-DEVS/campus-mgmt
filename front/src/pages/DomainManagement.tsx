import { useState } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Checkbox } from '@/components/ui/checkbox';
import { BulkActionBar } from '@/components/ui/bulk-action-bar';
import { useRowSelection } from '@/hooks/useRowSelection';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  Plus,
  Globe,
  Trash2,
  CheckCircle,
  AlertCircle,
  Clock,
  Star,
  RefreshCw,
  Search,
  Copy,
  CheckCheck,
  Zap,
  ExternalLink,
  Info,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { domainService, DomainMapping, DomainConfig } from '@/services/domainService';
import { useConfirmation } from '@/hooks/useConfirmation';
import { ExportButton } from '@/components/ui/export-button';
import { formatters } from '@/utils/exportUtils';
import { pageConfigurations } from '@/utils/pageTemplates';

const DomainManagement = () => {
  const { user, organizations } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [subdomainPrefix, setSubdomainPrefix] = useState('');
  const [customDomain, setCustomDomain] = useState('');
  const [domainType, setDomainType] = useState<'subdomain' | 'custom'>('subdomain');
  const [isPrimary, setIsPrimary] = useState(false);
  const [copiedTarget, setCopiedTarget] = useState(false);
  const [checkingStatusId, setCheckingStatusId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('');
  const [filterType, setFilterType] = useState<string>('');
  const { confirm, ConfirmationComponent } = useConfirmation();

  const isPlatformAdmin = user?.role === 'platform_admin';

  // Current org code (used to prefill subdomain and build preview URL).
  const orgCode =
    (organizations?.find((o) => o.organizationId === user?.organizationId)?.code ||
      organizations?.find((o) => o.isHome)?.code ||
      organizations?.[0]?.code ||
      ''
    ).toLowerCase();

  // Fetch domains
  const { data: domains = [], isLoading } = useQuery({
    queryKey: ['domains'],
    queryFn: () => domainService.getDomains(),
  });

  // Fetch domain config (CNAME target, base domain, auto-config state)
  const { data: domainConfig } = useQuery<DomainConfig>({
    queryKey: ['domain-config'],
    queryFn: () => domainService.getConfig(),
    staleTime: 5 * 60 * 1000,
  });

  const cnameTarget =
    domainConfig?.cnameTarget ||
    (import.meta.env.VITE_WEB_URL || '').replace(/^https?:\/\//, '') ||
    (import.meta.env.VITE_NETLIFY_URL || '').replace(/^https?:\/\//, '') ||
    'campus-management-app.netlify.app';

  const baseDomain = domainConfig?.baseDomain || '';
  const dnsAutoConfigured = domainConfig?.dnsAutoConfigured ?? false;

  // Per-org preview URL.
  // On localhost: always use the built-in /org/:code/landing route so a
  // connected production domain doesn't redirect away from local dev.
  const isLocalhost = typeof window !== 'undefined' && window.location.hostname === 'localhost';
  const activeDomain = !isLocalhost && (
    domains.find((d) => d.status === 'active' && d.isPrimary) ||
    domains.find((d) => d.status === 'active')
  );
  const previewUrl = activeDomain
    ? `https://${activeDomain.domain}`
    : orgCode
      ? `${window.location.origin}/org/${orgCode}/landing`
      : null;

  const getFinalDomain = () => {
    if (domainType === 'subdomain') {
      const prefix = subdomainPrefix.trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
      return baseDomain ? `${prefix}.${baseDomain}` : prefix;
    }
    return customDomain.trim().toLowerCase();
  };

  const handleCopyCname = () => {
    navigator.clipboard.writeText(cnameTarget).then(() => {
      setCopiedTarget(true);
      setTimeout(() => setCopiedTarget(false), 2000);
    });
  };

  // Create mutation
  const createMutation = useMutation({
    mutationFn: domainService.createDomain,
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['domains'] });
      setDialogOpen(false);
      setSubdomainPrefix('');
      setCustomDomain('');
      setIsPrimary(false);

      const netlifyOk = result.netlify?.success;
      const dnsStep = result.steps?.find((s) => s.step === 'dns_record');

      if (!netlifyOk) {
        toast({
          title: 'Domain saved — Netlify registration failed',
          description: result.netlify?.message || 'Could not register domain with Netlify. Use Verify to retry.',
          variant: 'destructive',
        });
      } else if (dnsStep && !dnsStep.success) {
        toast({
          title: 'Domain saved — DNS auto-setup failed',
          description: dnsStep.message || 'Could not create DNS record automatically. You may need to add it manually.',
          variant: 'destructive',
        });
      } else {
        toast({
          title: 'Domain added successfully',
          description: netlifyOk ? 'Registered with Netlify. SSL will be provisioned shortly.' : undefined,
        });
      }
    },
    onError: (err: any) => {
      toast({
        title: 'Failed to add domain',
        description: err?.response?.data?.message || err.message,
        variant: 'destructive',
      });
    },
  });

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: domainService.deleteDomain,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['domains'] });
      toast({ title: 'Domain removed' });
    },
    onError: (err: any) => {
      toast({
        title: 'Failed to delete domain',
        description: err?.response?.data?.message || err.message,
        variant: 'destructive',
      });
    },
  });

  // Verify mutation
  const verifyMutation = useMutation({
    mutationFn: domainService.verifyDomain,
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['domains'] });
      const details = result.details;
      const descParts: string[] = [];
      if (details?.dnsMessage) descParts.push(details.dnsMessage);
      if (!details?.netlifyRegistered && details?.netlifyMessage) {
        descParts.push(`Netlify: ${details.netlifyMessage}`);
      }
      toast({
        title: result.success ? 'Domain verified!' : 'Verification failed',
        description: descParts.join(' | ') || result.message,
        variant: result.success ? 'default' : 'destructive',
      });
    },
    onError: (err: any) => {
      toast({
        title: 'Verification error',
        description: err?.response?.data?.message || err.message,
        variant: 'destructive',
      });
    },
  });

  // Set primary mutation
  const setPrimaryMutation = useMutation({
    mutationFn: (id: string) => domainService.updateDomain(id, { isPrimary: true }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['domains'] });
      toast({ title: 'Primary domain updated' });
    },
  });

  const handleCreate = () => {
    const finalDomain = getFinalDomain();
    if (!finalDomain) return;
    createMutation.mutate({
      domain: finalDomain,
      domainType,
      organizationId: user?.organizationId,
      isPrimary,
    });
  };

  const handleCheckStatus = async (d: DomainMapping) => {
    setCheckingStatusId(d._id);
    try {
      const status = await domainService.checkDomainStatus(d._id);
      queryClient.invalidateQueries({ queryKey: ['domains'] });
      const parts: string[] = [];
      parts.push(status.dnsConfigured ? `DNS: ✓ ${status.dnsMessage}` : `DNS: ✗ ${status.dnsMessage}`);
      parts.push(status.netlifyRegistered ? 'Netlify: registered' : 'Netlify: not registered');
      parts.push(`SSL: ${status.sslStatus}`);
      toast({
        title: `Status: ${status.status}`,
        description: parts.join(' | '),
        variant: status.dnsConfigured && status.netlifyRegistered ? 'default' : 'destructive',
      });
    } catch (err: any) {
      toast({
        title: 'Status check failed',
        description: err?.response?.data?.message || err.message,
        variant: 'destructive',
      });
    } finally {
      setCheckingStatusId(null);
    }
  };

  const handleDelete = (d: DomainMapping) => {
    confirm(
      {
        title: 'Delete Domain Mapping',
        description: `Remove "${d.domain}" mapping? This will affect users accessing via this domain.`,
        variant: 'destructive',
      },
      () => deleteMutation.mutate(d._id)
    );
  };

  const getStatusBadge = (status: string) => {
    const config: Record<string, { icon: typeof CheckCircle; color: string; label: string }> = {
      active: { icon: CheckCircle, color: 'text-green-600 bg-green-50', label: 'Active' },
      inactive: { icon: AlertCircle, color: 'text-gray-500 bg-gray-50', label: 'Inactive' },
      pending_verification: { icon: Clock, color: 'text-yellow-600 bg-yellow-50', label: 'Pending' },
    };
    const c = config[status] || config.inactive;
    const Icon = c.icon;
    return (
      <span className={`inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full ${c.color}`}>
        <Icon className="w-3 h-3" />
        {c.label}
      </span>
    );
  };

  const getSslBadge = (ssl: string) => {
    if (ssl === 'active') return <span className="text-xs text-green-600 font-medium">SSL ✓</span>;
    if (ssl === 'error') return <span className="text-xs text-red-600 font-medium">SSL ✗</span>;
    return <span className="text-xs text-yellow-600 font-medium">SSL ⏳</span>;
  };

  const getOrgName = (orgId: DomainMapping['organizationId']): string => {
    if (typeof orgId === 'object' && orgId !== null) return orgId.name;
    return (orgId as string) || '';
  };

  const isSubdomainWithAutoConfig =
    domainType === 'subdomain' && dnsAutoConfigured && Boolean(baseDomain);

  const selection = useRowSelection<any>((x: any) => x._id);
  const handleBulkDelete = async () => {
    for (const id of selection.selectedKeys) { await deleteMutation.mutateAsync(id); }
    selection.clear();
  };

  return (
    <TooltipProvider>
      <AppLayout>
        <div className="space-y-6">
          <PageHeader
            title="Domain Management"
            subtitle={`Map custom domains or subdomains to ${isPlatformAdmin ? 'organizations' : 'your organization'}`}
            icon={Globe}
          >
            <Button onClick={() => { setSubdomainPrefix(orgCode); setDialogOpen(true); }}>
              <Plus className="w-4 h-4 mr-2" />
              Add Domain
            </Button>
          </PageHeader>

          {/* Info card */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 space-y-3">
            <h3 className="font-semibold text-blue-900 flex items-center gap-2">
              <Globe className="w-4 h-4" />
              How Domain Mapping Works
            </h3>

            {/* Subdomain flow */}
            <div>
              <p className="text-sm font-medium text-blue-800 mb-1 flex items-center gap-1 flex-wrap">
                <Zap className="w-3.5 h-3.5 text-blue-600" />
                Subdomains under{' '}
                <code className="bg-blue-100 px-1 rounded text-blue-900">{baseDomain || 'd4dx.co'}</code>
                {dnsAutoConfigured ? (
                  <span className="ml-1 text-xs bg-green-100 text-green-700 px-1.5 py-0.5 rounded">Auto-configured</span>
                ) : (
                  <span className="ml-1 text-xs bg-yellow-100 text-yellow-700 px-1.5 py-0.5 rounded">DNS Zone setup needed</span>
                )}
              </p>
              <ol className="text-sm text-blue-800 space-y-0.5 list-decimal list-inside ml-1">
                {dnsAutoConfigured ? (
                  <>
                    <li>Enter a prefix (e.g. <code className="bg-blue-100 px-1 rounded">school</code>) — domain becomes <code className="bg-blue-100 px-1 rounded">school.{baseDomain}</code></li>
                    <li>DNS CNAME and Netlify alias are configured <strong>automatically</strong></li>
                    <li>Domain goes live within minutes, SSL provisioned by Netlify</li>
                  </>
                ) : (
                  <>
                    <li>Add your subdomain (e.g. <code className="bg-blue-100 px-1 rounded">school.{baseDomain || 'd4dx.co'}</code>)</li>
                    <li>Manually create a <strong>CNAME</strong> record pointing to <code className="bg-blue-100 px-1 rounded">{cnameTarget}</code></li>
                    <li>Click Verify once DNS propagates</li>
                  </>
                )}
              </ol>
            </div>

            {/* Custom domain flow */}
            <div>
              <p className="text-sm font-medium text-blue-800 mb-1 flex items-center gap-1">
                <ExternalLink className="w-3.5 h-3.5 text-blue-600" />
                Custom domains (e.g. <code className="bg-blue-100 px-1 rounded">myschool.edu</code>)
              </p>
              <ol className="text-sm text-blue-800 space-y-0.5 list-decimal list-inside ml-1">
                <li>Add the full domain here</li>
                <li>
                  At your DNS provider, create a <strong>CNAME</strong> record pointing to{' '}
                  <span className="inline-flex items-center gap-1">
                    <code className="bg-blue-100 px-1 rounded text-blue-900">{cnameTarget}</code>
                    <button
                      onClick={handleCopyCname}
                      className="text-blue-600 hover:text-blue-800"
                      title="Copy CNAME target"
                      type="button"
                    >
                      {copiedTarget ? <CheckCheck className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </span>
                </li>
                <li>Click <RefreshCw className="w-3 h-3 inline" /> Verify — DNS is checked and Netlify alias registered</li>
                <li>SSL is provisioned automatically by Netlify within a few minutes</li>
              </ol>
            </div>

            <p className="text-xs text-blue-600 flex items-center gap-1">
              <Info className="w-3 h-3" />
              DNS changes may take up to 24 hours to propagate globally.
            </p>

            {/* Per-org preview link */}
            {previewUrl && (
              <div className="flex items-center gap-2 rounded-md border border-blue-200 bg-blue-100/60 px-3 py-2">
                <ExternalLink className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span className="text-xs text-blue-800 font-medium">Your website preview:</span>
                <a
                  href={previewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-mono text-blue-900 underline truncate max-w-[280px]"
                >
                  {previewUrl}
                </a>
              </div>
            )}
          </div>

          {/* Search + Filters + Export */}
          <div className="flex items-center gap-4 flex-wrap">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-4 h-4" />
              <Input
                placeholder="Search domains..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>
            <Select value={filterType || '__all__'} onValueChange={v => setFilterType(v === '__all__' ? '' : v)}>
              <SelectTrigger className="w-[150px]"><SelectValue placeholder="Type" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">All Types</SelectItem>
                <SelectItem value="subdomain">Subdomain</SelectItem>
                <SelectItem value="custom">Custom</SelectItem>
              </SelectContent>
            </Select>
            <Select value={filterStatus || '__all__'} onValueChange={v => setFilterStatus(v === '__all__' ? '' : v)}>
              <SelectTrigger className="w-[150px]"><SelectValue placeholder="Status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">All Status</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="pending_verification">Pending</SelectItem>
                <SelectItem value="inactive">Inactive</SelectItem>
              </SelectContent>
            </Select>
            <ExportButton
              data={domains}
              filename="domains"
              columns={pageConfigurations.domains.exportColumns.map(col => ({
                ...col,
                formatter: col.formatter ? formatters[col.formatter] : undefined
              }))}
            />
          </div>

          {/* Domain table */}
          {(() => {
            const filteredDomains = domains.filter(d => {
              const matchSearch = !searchTerm || d.domain.toLowerCase().includes(searchTerm.toLowerCase());
              const matchStatus = !filterStatus || d.status === filterStatus;
              const matchType = !filterType || d.domainType === filterType;
              return matchSearch && matchStatus && matchType;
            });

            return (
              <div className="border rounded-lg overflow-x-auto">
                <><BulkActionBar count={selection.count} onClear={selection.clear}><Button size="sm" variant="destructive" className="h-7 gap-1" onClick={handleBulkDelete}><Trash2 className="h-3.5 w-3.5" /> Delete</Button></BulkActionBar>
              <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-10"><Checkbox checked={selection.allSelected(filteredDomains)} onCheckedChange={() => selection.toggleAll(filteredDomains)} aria-label="Select all" /></TableHead><TableHead>Domain</TableHead>
                      <TableHead>Type</TableHead>
                      {isPlatformAdmin && <TableHead>Organization</TableHead>}
                      <TableHead>Status</TableHead>
                      <TableHead>SSL</TableHead>
                      <TableHead>Primary</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {isLoading ? (
                      <TableRow>
                        <TableCell colSpan={isPlatformAdmin ? 7 : 6} className="text-center py-8 text-muted-foreground">
                          Loading...
                        </TableCell>
                      </TableRow>
                    ) : filteredDomains.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={isPlatformAdmin ? 7 : 6} className="text-center py-8 text-muted-foreground">
                          No domains found. Click &quot;Add Domain&quot; to get started.
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredDomains.map((d) => (
                        <TableRow key={d._id}><TableCell className="w-10" onClick={e => e.stopPropagation()}><Checkbox checked={selection.isSelected(d)} onCheckedChange={() => selection.toggle(d)} aria-label="Select row" /></TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <Globe className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                              <span className="font-medium">{d.domain}</span>
                            </div>
                          </TableCell>
                          <TableCell>
                            <span className={`text-xs px-2 py-0.5 rounded ${d.domainType === 'subdomain' ? 'bg-purple-50 text-purple-700' : 'bg-indigo-50 text-indigo-700'}`}>
                              {d.domainType === 'subdomain' ? 'Subdomain' : 'Custom Domain'}
                            </span>
                          </TableCell>
                          {isPlatformAdmin && (
                            <TableCell className="text-sm">{getOrgName(d.organizationId)}</TableCell>
                          )}
                          <TableCell>{getStatusBadge(d.status)}</TableCell>
                          <TableCell>{getSslBadge(d.sslStatus)}</TableCell>
                          <TableCell>
                            {d.isPrimary ? (
                              <Star className="w-4 h-4 text-yellow-500 fill-yellow-500" />
                            ) : (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="text-xs"
                                onClick={() => setPrimaryMutation.mutate(d._id)}
                              >
                                Set Primary
                              </Button>
                            )}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1">
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => handleCheckStatus(d)}
                                    disabled={checkingStatusId === d._id}
                                  >
                                    <Info className={`w-4 h-4 ${checkingStatusId === d._id ? 'animate-pulse' : ''}`} />
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent>Check DNS + Netlify + SSL status</TooltipContent>
                              </Tooltip>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => verifyMutation.mutate(d._id)}
                                    disabled={verifyMutation.isPending}
                                  >
                                    <RefreshCw className={`w-4 h-4 ${verifyMutation.isPending ? 'animate-spin' : ''}`} />
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent>Verify DNS + register with Netlify</TooltipContent>
                              </Tooltip>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="text-red-600 hover:text-red-700"
                                onClick={() => handleDelete(d)}
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table></>
              </div>
            );
          })()}
        </div>

        {/* Add Domain Dialog */}
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Add Domain Mapping</DialogTitle>
              <DialogDescription>Map a domain or subdomain to your organization</DialogDescription>
            </DialogHeader>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleCreate();
              }}
              className="space-y-4"
            >
              <div className="space-y-2">
                <Label>Domain Type</Label>
                <Select
                  value={domainType}
                  onValueChange={(v) => setDomainType(v as 'subdomain' | 'custom')}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="subdomain">
                      Subdomain {baseDomain ? `(*.${baseDomain})` : ''}
                    </SelectItem>
                    <SelectItem value="custom">Custom Domain (e.g. myschool.edu)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {domainType === 'subdomain' ? (
                <div className="space-y-2">
                  <Label>Subdomain Prefix</Label>
                  {baseDomain ? (
                    <div className="flex items-center border rounded-md overflow-hidden focus-within:ring-2 focus-within:ring-ring">
                      <Input
                        value={subdomainPrefix}
                        onChange={(e) => setSubdomainPrefix(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                        placeholder="schoolname"
                        className="border-0 focus-visible:ring-0 rounded-r-none"
                      />
                      <span className="bg-muted text-muted-foreground text-sm px-3 py-2 border-l whitespace-nowrap">
                        .{baseDomain}
                      </span>
                    </div>
                  ) : (
                    <Input
                      value={subdomainPrefix}
                      onChange={(e) => setSubdomainPrefix(e.target.value)}
                      placeholder="school.yourdomain.com"
                    />
                  )}
                  {isSubdomainWithAutoConfig ? (
                    <p className="text-xs text-green-700 flex items-center gap-1">
                      <Zap className="w-3 h-3" />
                      DNS CNAME will be created automatically — no manual setup needed
                    </p>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      You will need to manually add a CNAME record at your DNS provider
                    </p>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  <Label>Custom Domain</Label>
                  <Input
                    value={customDomain}
                    onChange={(e) => setCustomDomain(e.target.value)}
                    placeholder="www.myschool.edu"
                  />
                  <div className="bg-amber-50 border border-amber-200 rounded p-3 text-xs text-amber-800 space-y-1.5">
                    <p className="font-medium">DNS setup required after adding:</p>
                    <p>Create a <strong>CNAME</strong> record at your DNS provider:</p>
                    <div className="flex items-center gap-1.5 font-mono bg-amber-100 rounded px-2 py-1 flex-wrap">
                      <span className="text-amber-900">{customDomain || 'yourdomain.com'}</span>
                      <span className="text-amber-600">→</span>
                      <span className="text-amber-900">{cnameTarget}</span>
                      <button
                        type="button"
                        onClick={handleCopyCname}
                        className="ml-auto text-amber-700 hover:text-amber-900"
                        title="Copy CNAME target"
                      >
                        {copiedTarget ? <CheckCheck className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                    <p className="text-amber-600">Then click Verify in the table to activate.</p>
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="isPrimary"
                  checked={isPrimary}
                  onChange={(e) => setIsPrimary(e.target.checked)}
                  className="rounded border-gray-300"
                />
                <Label htmlFor="isPrimary" className="text-sm font-normal">
                  Set as primary domain
                </Label>
              </div>

              {getFinalDomain() && (
                <p className="text-xs text-muted-foreground">
                  Domain to be registered:{' '}
                  <span className="font-mono text-foreground">{getFinalDomain()}</span>
                </p>
              )}

              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={!getFinalDomain() || createMutation.isPending}>
                  {createMutation.isPending ? 'Adding...' : 'Add Domain'}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>

        <ConfirmationComponent />
      </AppLayout>
    </TooltipProvider>
  );
};

export default DomainManagement;
