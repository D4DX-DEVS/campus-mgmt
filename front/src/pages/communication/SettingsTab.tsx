import { useEffect, useRef, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { QRCodeSVG } from 'qrcode.react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2, Mail, MessageCircle, CheckCircle2, Unplug, Send } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import { useBranchContext } from '@/contexts/BranchContext';
import { communicationService, CommunicationSettings } from '@/services/operationsService';

/**
 * Communication → Settings: per-organization (or per-branch override) channel
 * configuration. WhatsApp connects a MsgHex device via in-app QR pairing; the
 * MsgHex API secret is write-only — it is sent once and never returned.
 */
export function SettingsTab() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { branches } = useBranchContext();

  const isBranchAdmin = user?.role === 'branch_admin';
  // 'org' or a branchId — branch admins are locked to their own branch.
  const [scopeSel, setScopeSel] = useState<string>(isBranchAdmin ? 'branch' : 'org');
  const scope: 'org' | 'branch' = scopeSel === 'org' ? 'org' : 'branch';
  const branchId = scope === 'branch' && !isBranchAdmin ? scopeSel : undefined;
  const scopeParams = { scope, ...(branchId ? { branchId } : {}) };

  const settingsQ = useQuery({
    queryKey: ['comm-settings', scopeSel],
    queryFn: () => communicationService.getSettings(scopeParams),
  });
  const settings: CommunicationSettings | undefined = settingsQ.data?.data;

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['comm-settings'] });
  const onError = (e: any) =>
    toast({ title: 'Error', description: e?.response?.data?.message || 'Something went wrong', variant: 'destructive' });

  // ── WhatsApp connect / pairing state ──────────────────────────────────────
  const [apiSecret, setApiSecret] = useState('');
  const [deviceName, setDeviceName] = useState('');
  const [pairing, setPairing] = useState(false);
  const [qr, setQr] = useState('');
  const pollRef = useRef<ReturnType<typeof setInterval>>();

  const stopPolling = () => {
    if (pollRef.current) clearInterval(pollRef.current);
    pollRef.current = undefined;
  };
  useEffect(() => () => stopPolling(), []);
  // Reset pairing UI when switching scope
  useEffect(() => {
    stopPolling();
    setPairing(false);
    setQr('');
    setApiSecret('');
  }, [scopeSel]);

  const startPolling = () => {
    stopPolling();
    pollRef.current = setInterval(async () => {
      try {
        const res = await communicationService.getDeviceStatus(scopeParams);
        const d = res?.data || {};
        if (d.qr) setQr(d.qr);
        if (d.connectionStatus === 'connected') {
          stopPolling();
          setPairing(false);
          setQr('');
          invalidate();
          toast({ title: 'WhatsApp connected', description: d.phone ? `Connected as ${d.phone}` : 'Device paired successfully.' });
        }
      } catch {
        /* keep polling — transient errors are fine */
      }
    }, 3000);
  };

  const connectDevice = useMutation({
    mutationFn: () =>
      communicationService.createWhatsAppDevice({
        ...scopeParams,
        deviceName: deviceName.trim() || undefined,
        apiSecret: apiSecret.trim() || undefined,
      }),
    onSuccess: () => {
      setApiSecret('');
      setPairing(true);
      setQr('');
      invalidate();
      startPolling();
    },
    onError,
  });

  const disconnectDevice = useMutation({
    mutationFn: () => communicationService.disconnectDevice(scopeParams),
    onSuccess: () => {
      stopPolling();
      setPairing(false);
      setQr('');
      invalidate();
      toast({ title: 'Device disconnected' });
    },
    onError,
  });

  // ── Email (SMTP) form ─────────────────────────────────────────────────────
  const [emailForm, setEmailForm] = useState({
    enabled: false,
    smtpHost: '',
    smtpPort: 587,
    smtpSecure: false,
    smtpUser: '',
    smtpPass: '',
    fromName: '',
    fromAddress: '',
  });
  const [testTo, setTestTo] = useState('');
  const [testPhone, setTestPhone] = useState('');
  const hydratedFor = useRef<string | null>(null);

  useEffect(() => {
    if (!settings || hydratedFor.current === scopeSel) return;
    hydratedFor.current = scopeSel;
    setEmailForm({
      enabled: settings.email.enabled,
      smtpHost: settings.email.smtpHost,
      smtpPort: settings.email.smtpPort,
      smtpSecure: settings.email.smtpSecure,
      smtpUser: settings.email.smtpUser,
      smtpPass: '',
      fromName: settings.email.fromName,
      fromAddress: settings.email.fromAddress,
    });
  }, [settings, scopeSel]);
  // Allow re-hydration after a scope switch
  useEffect(() => {
    if (hydratedFor.current !== scopeSel) hydratedFor.current = null;
  }, [scopeSel]);

  const saveEmail = useMutation({
    mutationFn: () =>
      communicationService.updateSettings({
        ...scopeParams,
        email: {
          enabled: emailForm.enabled,
          smtpHost: emailForm.smtpHost,
          smtpPort: Number(emailForm.smtpPort) || 587,
          smtpSecure: emailForm.smtpSecure,
          smtpUser: emailForm.smtpUser,
          // Only send the password when the admin typed a new one.
          ...(emailForm.smtpPass ? { smtpPass: emailForm.smtpPass } : {}),
          fromName: emailForm.fromName,
          fromAddress: emailForm.fromAddress,
        },
      }),
    onSuccess: () => {
      invalidate();
      setEmailForm((f) => ({ ...f, smtpPass: '' }));
      toast({ title: 'Email settings saved' });
    },
    onError,
  });

  const testEmail = useMutation({
    mutationFn: () => communicationService.testEmail({ to: testTo.trim() }),
    onSuccess: (r) => toast({ title: 'Test email sent', description: r?.message }),
    onError,
  });
  const testWhatsApp = useMutation({
    mutationFn: () => communicationService.testWhatsApp({ to: testPhone.trim() }),
    onSuccess: (r) => toast({ title: 'Test message sent', description: r?.message }),
    onError,
  });

  if (settingsQ.isLoading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const wa = settings?.whatsapp;
  const connected = wa?.connectionStatus === 'connected';
  const showPairing = pairing || (wa?.connectionStatus === 'pending' && Boolean(wa?.deviceSessionId));

  return (
    <div className="space-y-4">
      {/* Scope selector */}
      {!isBranchAdmin && (
        <div className="flex items-center gap-3">
          <Label className="text-sm text-muted-foreground">Configure for</Label>
          <Select value={scopeSel} onValueChange={setScopeSel}>
            <SelectTrigger className="w-64">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="org">Organization defaults</SelectItem>
              {branches.map((b) => (
                <SelectItem key={b._id} value={b._id}>
                  Branch: {b.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {scope === 'branch' && (
            <p className="text-xs text-muted-foreground">Branch settings override the organization defaults.</p>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {/* WhatsApp (MsgHex) */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <MessageCircle className="h-4 w-4" /> WhatsApp (MsgHex)
              {connected ? (
                <Badge className="bg-green-50 text-green-700">
                  <CheckCircle2 className="mr-1 h-3 w-3" /> Connected
                </Badge>
              ) : (
                <Badge variant="outline" className="text-muted-foreground">Not connected</Badge>
              )}
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              Connect a WhatsApp device through your MsgHex account. Messages to parents are sent from the
              connected number.
            </p>
          </CardHeader>
          <CardContent className="space-y-3">
            {connected ? (
              <div className="space-y-3">
                <div className="rounded-md border bg-green-50/50 p-3 text-sm">
                  <p className="font-medium">Device connected{wa?.connectedPhone ? ` — ${wa.connectedPhone}` : ''}</p>
                  {wa?.deviceName && <p className="text-xs text-muted-foreground">Device: {wa.deviceName}</p>}
                </div>
                <div className="flex items-end gap-2">
                  <div className="flex-1 space-y-1">
                    <Label className="text-xs">Send a test message (phone with country code)</Label>
                    <Input value={testPhone} onChange={(e) => setTestPhone(e.target.value)} placeholder="91XXXXXXXXXX" />
                  </div>
                  <Button variant="outline" disabled={!testPhone.trim() || testWhatsApp.isPending} onClick={() => testWhatsApp.mutate()}>
                    {testWhatsApp.isPending ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Send className="mr-1 h-4 w-4" />} Test
                  </Button>
                </div>
                <Button
                  variant="outline"
                  className="text-destructive"
                  disabled={disconnectDevice.isPending}
                  onClick={() => disconnectDevice.mutate()}
                >
                  <Unplug className="mr-1.5 h-4 w-4" /> Disconnect device
                </Button>
              </div>
            ) : showPairing ? (
              <div className="flex flex-col items-center gap-3 py-2 text-center">
                {qr ? (
                  qr.startsWith('data:image') ? (
                    <img src={qr} alt="WhatsApp pairing QR" className="h-52 w-52 rounded-md border" />
                  ) : (
                    <div className="rounded-md border bg-white p-3">
                      <QRCodeSVG value={qr} size={200} />
                    </div>
                  )
                ) : (
                  <div className="flex h-52 w-52 items-center justify-center rounded-md border bg-muted/30">
                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                  </div>
                )}
                <p className="text-sm">
                  Open WhatsApp on your phone → <span className="font-medium">Linked devices</span> →{' '}
                  <span className="font-medium">Link a device</span>, then scan this code.
                </p>
                <p className="text-xs text-muted-foreground">Waiting for the device to connect…</p>
                {!pollRef.current && (
                  <Button variant="outline" size="sm" onClick={() => { setPairing(true); startPolling(); }}>
                    Resume pairing
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-destructive"
                  onClick={() => disconnectDevice.mutate()}
                >
                  Cancel pairing
                </Button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="space-y-1">
                  <Label>MsgHex API secret</Label>
                  <Input
                    type="password"
                    value={apiSecret}
                    onChange={(e) => setApiSecret(e.target.value)}
                    placeholder={wa?.hasApiSecret ? '•••••••• saved — type to replace' : 'dh_live_…'}
                  />
                  <p className="text-xs text-muted-foreground">
                    From msghex.com → Settings → Developer Keys. Stored encrypted; never shown again.
                  </p>
                </div>
                <div className="space-y-1">
                  <Label>Device name (optional)</Label>
                  <Input value={deviceName} onChange={(e) => setDeviceName(e.target.value)} placeholder="e.g. Office WhatsApp" />
                </div>
                <Button
                  className="w-full"
                  disabled={connectDevice.isPending || (!apiSecret.trim() && !wa?.hasApiSecret)}
                  onClick={() => connectDevice.mutate()}
                >
                  {connectDevice.isPending ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <MessageCircle className="mr-1 h-4 w-4" />}
                  Connect WhatsApp device
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Email (SMTP) */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Mail className="h-4 w-4" /> Email (SMTP)
              {settings?.email.enabled && (settings.email.smtpHost || settings.platformEmailAvailable) ? (
                <Badge className="bg-green-50 text-green-700">
                  <CheckCircle2 className="mr-1 h-3 w-3" /> Enabled
                </Badge>
              ) : (
                <Badge variant="outline" className="text-muted-foreground">Not configured</Badge>
              )}
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              Generated letters and notices are emailed through this SMTP account.
              {settings?.platformEmailAvailable ? ' Leave empty to use the platform default sender.' : ''}
            </p>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center justify-between rounded-md border p-3">
              <Label>Email sending enabled</Label>
              <Switch checked={emailForm.enabled} onCheckedChange={(v) => setEmailForm({ ...emailForm, enabled: v })} />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>SMTP host</Label>
                <Input value={emailForm.smtpHost} onChange={(e) => setEmailForm({ ...emailForm, smtpHost: e.target.value })} placeholder="smtp.gmail.com" />
              </div>
              <div className="space-y-1">
                <Label>Port</Label>
                <Input type="number" value={emailForm.smtpPort} onChange={(e) => setEmailForm({ ...emailForm, smtpPort: Number(e.target.value) || 587 })} />
              </div>
              <div className="space-y-1">
                <Label>Username</Label>
                <Input value={emailForm.smtpUser} onChange={(e) => setEmailForm({ ...emailForm, smtpUser: e.target.value })} placeholder="notifications@school.com" />
              </div>
              <div className="space-y-1">
                <Label>Password</Label>
                <Input
                  type="password"
                  value={emailForm.smtpPass}
                  onChange={(e) => setEmailForm({ ...emailForm, smtpPass: e.target.value })}
                  placeholder={settings?.email.hasSmtpPass ? '•••••••• saved — type to replace' : ''}
                />
              </div>
              <div className="space-y-1">
                <Label>From name</Label>
                <Input value={emailForm.fromName} onChange={(e) => setEmailForm({ ...emailForm, fromName: e.target.value })} placeholder="Greenfield School" />
              </div>
              <div className="space-y-1">
                <Label>From address</Label>
                <Input value={emailForm.fromAddress} onChange={(e) => setEmailForm({ ...emailForm, fromAddress: e.target.value })} placeholder="no-reply@school.com" />
              </div>
            </div>
            <div className="flex items-center justify-between rounded-md border p-3">
              <div>
                <Label>Use TLS/SSL (secure)</Label>
                <p className="text-xs text-muted-foreground">Enable for port 465; leave off for 587 (STARTTLS).</p>
              </div>
              <Switch checked={emailForm.smtpSecure} onCheckedChange={(v) => setEmailForm({ ...emailForm, smtpSecure: v })} />
            </div>
            <Button className="w-full" disabled={saveEmail.isPending} onClick={() => saveEmail.mutate()}>
              {saveEmail.isPending && <Loader2 className="mr-1 h-4 w-4 animate-spin" />} Save email settings
            </Button>
            <div className="flex items-end gap-2 border-t pt-3">
              <div className="flex-1 space-y-1">
                <Label className="text-xs">Send a test email to</Label>
                <Input value={testTo} onChange={(e) => setTestTo(e.target.value)} placeholder="you@example.com" />
              </div>
              <Button variant="outline" disabled={!testTo.trim() || testEmail.isPending} onClick={() => testEmail.mutate()}>
                {testEmail.isPending ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Send className="mr-1 h-4 w-4" />} Test
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
