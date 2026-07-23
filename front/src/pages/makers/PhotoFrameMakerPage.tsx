import { AppLayout } from '@/components/layout/AppLayout';
import MakerThemeSync from '@/components/makers/MakerThemeSync';
import PhotoFrameMaker from '@/components/makers/PhotoFrameMaker';

export default function PhotoFrameMakerPage() {
  return (
    <AppLayout fullBleed>
      <MakerThemeSync />
      <PhotoFrameMaker />
    </AppLayout>
  );
}
