import { AppLayout } from '@/components/layout/AppLayout';
import MakerThemeSync from '@/components/makers/MakerThemeSync';
import PosterGenerator from '@/components/makers/PosterGenerator';

export default function PosterGeneratorPage() {
  return (
    <AppLayout>
      <MakerThemeSync />
      <div className="font-inter">
        <PosterGenerator />
      </div>
    </AppLayout>
  );
}
