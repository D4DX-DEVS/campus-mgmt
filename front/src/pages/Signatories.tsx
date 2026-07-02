import { AppLayout } from '@/components/layout/AppLayout';
import MakerThemeSync from '@/components/makers/MakerThemeSync';
import SignatoriesManager from '@/components/admin/SignatoriesManager';
import { PageHeader } from '@/components/layout/PageHeader';
import { PenTool } from 'lucide-react';

export default function Signatories() {
  return (
    <AppLayout>
      <MakerThemeSync />
      <div className="font-inter space-y-6">
        <PageHeader
          title="Signatories"
          subtitle="Manage the principal, class teachers, admin and manager signatures. They are reused across every maker tool (certificates, ID cards, letters, progress reports)."
          icon={PenTool}
        />
        <SignatoriesManager />
      </div>
    </AppLayout>
  );
}
