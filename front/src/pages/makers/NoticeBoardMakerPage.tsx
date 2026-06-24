import { AppLayout } from '@/components/layout/AppLayout';
import MakerThemeSync from '@/components/makers/MakerThemeSync';
import NoticeBoardMaker from '@/components/makers/NoticeBoardMaker';

export default function NoticeBoardMakerPage() {
  return (
    <AppLayout>
      <MakerThemeSync />
      <div className="font-inter">
        <NoticeBoardMaker />
      </div>
    </AppLayout>
  );
}
