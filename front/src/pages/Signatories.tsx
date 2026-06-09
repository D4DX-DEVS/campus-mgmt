import { AppLayout } from '@/components/layout/AppLayout';
import MakerThemeSync from '@/components/makers/MakerThemeSync';
import SignatoriesManager from '@/components/admin/SignatoriesManager';

export default function Signatories() {
  return (
    <AppLayout>
      <MakerThemeSync />
      <div className="font-inter space-y-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Signatories</h1>
          <p className="text-sm text-muted-foreground">
            Manage the principal, class teachers, admin and manager signatures. They are reused
            across every maker tool (certificates, ID cards, letters, progress reports).
          </p>
        </div>
        <SignatoriesManager />
      </div>
    </AppLayout>
  );
}
