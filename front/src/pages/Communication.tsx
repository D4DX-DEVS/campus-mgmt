import { useState } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Loader2, Mail, MessageCircle, Send, AlertTriangle } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { communicationService, MessageLog } from '@/services/operationsService';
import { useBranchContext } from '@/contexts/BranchContext';

const statusColors: Record<string, string> = {
  sent: 'bg-green-50 text-green-700',
  failed: 'bg-red-50 text-red-700',
  queued: 'bg-amber-50 text-amber-700',
};

export default function Communication() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { selectedBranchId } = useBranchContext();

  const [emailForm, setEmailForm] = useState({ to: '', recipientName: '', subject: '', body: '' });
  const [waForm, setWaForm] = useState({ to: '', recipientName: '', body: '' });

  const configQ = useQuery({ queryKey: ['comm-config'], queryFn: () => communicationService.getConfig() });
  const config = configQ.data?.data || { email: false, whatsapp: false };

  const logQ = useQuery({ queryKey: ['comm-log', selectedBranchId], queryFn: () => communicationService.getLog({ limit: 50 }) });
  const log: MessageLog[] = logQ.data?.data || [];

  const sendEmail = useMutation({
    mutationFn: () => communicationService.sendEmail(emailForm),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['comm-log'] }); toast({ title: 'Email sent' }); setEmailForm({ to: '', recipientName: '', subject: '', body: '' }); },
    onError: (e: any) => toast({ title: 'Error', description: e?.response?.data?.message || 'Failed to send', variant: 'destructive' }),
  });
  const sendWa = useMutation({
    mutationFn: () => communicationService.sendWhatsApp(waForm),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['comm-log'] }); toast({ title: 'WhatsApp sent' }); setWaForm({ to: '', recipientName: '', body: '' }); },
    onError: (e: any) => toast({ title: 'Error', description: e?.response?.data?.message || 'Failed to send', variant: 'destructive' }),
  });

  return (
    <AppLayout>
      <div className="font-inter space-y-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Communication</h1>
          <p className="text-sm text-muted-foreground">Send emails and WhatsApp messages to parents and staff.</p>
        </div>

        <Tabs defaultValue="compose">
          <TabsList>
            <TabsTrigger value="compose">Compose</TabsTrigger>
            <TabsTrigger value="log">History</TabsTrigger>
          </TabsList>

          <TabsContent value="compose" className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Email */}
              <Card>
                <CardHeader><CardTitle className="flex items-center gap-2 text-base"><Mail className="h-4 w-4" /> Email{!config.email && <Badge variant="outline" className="ml-1 text-amber-600"><AlertTriangle className="h-3 w-3 mr-1" /> Not configured</Badge>}</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  {!config.email && <p className="text-xs text-muted-foreground">Add SMTP settings (SMTP_HOST, SMTP_USER, SMTP_PASS) on the server to enable email.</p>}
                  <div className="space-y-1"><Label>To (email)</Label><Input value={emailForm.to} onChange={(e) => setEmailForm({ ...emailForm, to: e.target.value })} placeholder="parent@example.com" /></div>
                  <div className="space-y-1"><Label>Recipient Name</Label><Input value={emailForm.recipientName} onChange={(e) => setEmailForm({ ...emailForm, recipientName: e.target.value })} /></div>
                  <div className="space-y-1"><Label>Subject</Label><Input value={emailForm.subject} onChange={(e) => setEmailForm({ ...emailForm, subject: e.target.value })} /></div>
                  <div className="space-y-1"><Label>Message</Label><Textarea rows={5} value={emailForm.body} onChange={(e) => setEmailForm({ ...emailForm, body: e.target.value })} /></div>
                  <Button className="w-full" disabled={!config.email || sendEmail.isPending || !emailForm.to || !emailForm.subject || !emailForm.body} onClick={() => sendEmail.mutate()}>
                    {sendEmail.isPending ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Send className="h-4 w-4 mr-1" />} Send Email
                  </Button>
                </CardContent>
              </Card>

              {/* WhatsApp */}
              <Card>
                <CardHeader><CardTitle className="flex items-center gap-2 text-base"><MessageCircle className="h-4 w-4" /> WhatsApp{!config.whatsapp && <Badge variant="outline" className="ml-1 text-amber-600"><AlertTriangle className="h-3 w-3 mr-1" /> Not configured</Badge>}</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  {!config.whatsapp && <p className="text-xs text-muted-foreground">Add WhatsApp Cloud API settings (WHATSAPP_TOKEN, WHATSAPP_PHONE_ID) on the server to enable WhatsApp.</p>}
                  <div className="space-y-1"><Label>To (phone with country code)</Label><Input value={waForm.to} onChange={(e) => setWaForm({ ...waForm, to: e.target.value })} placeholder="91XXXXXXXXXX" /></div>
                  <div className="space-y-1"><Label>Recipient Name</Label><Input value={waForm.recipientName} onChange={(e) => setWaForm({ ...waForm, recipientName: e.target.value })} /></div>
                  <div className="space-y-1"><Label>Message</Label><Textarea rows={7} value={waForm.body} onChange={(e) => setWaForm({ ...waForm, body: e.target.value })} /></div>
                  <Button className="w-full" disabled={!config.whatsapp || sendWa.isPending || !waForm.to || !waForm.body} onClick={() => sendWa.mutate()}>
                    {sendWa.isPending ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Send className="h-4 w-4 mr-1" />} Send WhatsApp
                  </Button>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="log">
            <Card><CardContent className="p-0">
              {logQ.isLoading ? <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin" /></div>
                : log.length === 0 ? <div className="text-center py-10 text-muted-foreground text-sm">No messages sent yet.</div>
                : (
                  <Table>
                    <TableHeader><TableRow><TableHead>When</TableHead><TableHead>Channel</TableHead><TableHead>To</TableHead><TableHead>Subject / Body</TableHead><TableHead>Status</TableHead><TableHead>By</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {log.map((m) => (
                        <TableRow key={m._id}>
                          <TableCell className="text-xs">{m.createdAt ? new Date(m.createdAt).toLocaleString() : '—'}</TableCell>
                          <TableCell><Badge variant="outline">{m.channel}</Badge></TableCell>
                          <TableCell className="text-sm">{m.recipientName || m.to}</TableCell>
                          <TableCell className="text-sm max-w-[320px] truncate">{m.subject ? `${m.subject} — ` : ''}{m.body}</TableCell>
                          <TableCell><Badge className={statusColors[m.status]}>{m.status}</Badge>{m.error ? <span className="block text-[10px] text-destructive">{m.error}</span> : null}</TableCell>
                          <TableCell className="text-xs">{m.sentByName || '—'}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
            </CardContent></Card>
          </TabsContent>
        </Tabs>
      </div>
    </AppLayout>
  );
}
