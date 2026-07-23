import { AppLayout } from '@/components/layout/AppLayout';
import MakerThemeSync from '@/components/makers/MakerThemeSync';
import ProgressReportMaker from '@/components/makers/ProgressReportMaker';

export default function ProgressReportMakerPage() {
  return (
    <AppLayout fullBleed>
      <MakerThemeSync />
      <ProgressReportMaker />
    </AppLayout>
  );
}
