import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Loader2, Send } from 'lucide-react';
import { AppLayout } from '@/components/layout/AppLayout';
import { PageHeader } from '@/components/layout/PageHeader';
import { useQuery } from '@tanstack/react-query';
import { communicationService, MessageLog } from '@/services/operationsService';
import { useAuth } from '@/contexts/AuthContext';
import { useBranchContext } from '@/contexts/BranchContext';
import { ComposeTab } from './communication/ComposeTab';
import { TemplatesTab } from './communication/TemplatesTab';
import { SettingsTab } from './communication/SettingsTab';

const statusColors: Record<string, string> = {
  sent: 'bg-green-50 text-green-700',
  failed: 'bg-red-50 text-red-700',
  queued: 'bg-amber-50 text-amber-700',
};

export default function Communication() {
  const { user } = useAuth();
  const { selectedBranchId } = useBranchContext();
  const isAdmin = ['platform_admin', 'org_admin', 'branch_admin'].includes(user?.role || '');

  const configQ = useQuery({ queryKey: ['comm-config', selectedBranchId], queryFn: () => communicationService.getConfig() });
  const config = configQ.data?.data || { email: false, whatsapp: false };

  const logQ = useQuery({ queryKey: ['comm-log', selectedBranchId], queryFn: () => communicationService.getLog({ limit: 50 }) });
  const log: MessageLog[] = logQ.data?.data || [];

  return (
    <AppLayout>
      <div className="font-inter space-y-6">
        <PageHeader
          title="Communication"
          subtitle="Send emails and WhatsApp messages to parents — templates, bulk sends and channel setup."
          icon={Send}
        />

        <Tabs defaultValue="compose">
          <TabsList>
            <TabsTrigger value="compose">Compose</TabsTrigger>
            <TabsTrigger value="templates">Templates</TabsTrigger>
            <TabsTrigger value="log">History</TabsTrigger>
            {isAdmin && <TabsTrigger value="settings">Settings</TabsTrigger>}
          </TabsList>

          <TabsContent value="compose" className="space-y-4">
            <ComposeTab config={config} />
          </TabsContent>

          <TabsContent value="templates">
            <TemplatesTab />
          </TabsContent>

          <TabsContent value="log">
            <Card>
              <CardContent className="p-0">
                {logQ.isLoading ? (
                  <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin" /></div>
                ) : log.length === 0 ? (
                  <div className="py-10 text-center text-sm text-muted-foreground">No messages sent yet.</div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>When</TableHead>
                        <TableHead>Channel</TableHead>
                        <TableHead>To</TableHead>
                        <TableHead>Template</TableHead>
                        <TableHead>Subject / Body</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>By</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {log.map((m) => (
                        <TableRow key={m._id}>
                          <TableCell className="text-xs">{m.createdAt ? new Date(m.createdAt).toLocaleString() : '—'}</TableCell>
                          <TableCell><Badge variant="outline">{m.channel}</Badge></TableCell>
                          <TableCell className="text-sm">{m.recipientName || m.to}</TableCell>
                          <TableCell className="text-xs">{m.templateKey || '—'}</TableCell>
                          <TableCell className="max-w-[320px] truncate text-sm">{m.subject ? `${m.subject} — ` : ''}{m.body}</TableCell>
                          <TableCell>
                            <Badge className={statusColors[m.status]}>{m.status}</Badge>
                            {m.error ? <span className="block text-[10px] text-destructive">{m.error}</span> : null}
                          </TableCell>
                          <TableCell className="text-xs">{m.sentByName || '—'}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {isAdmin && (
            <TabsContent value="settings">
              <SettingsTab />
            </TabsContent>
          )}
        </Tabs>
      </div>
    </AppLayout>
  );
}
