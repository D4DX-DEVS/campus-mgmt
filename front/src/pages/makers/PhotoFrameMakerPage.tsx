import { AppLayout } from '@/components/layout/AppLayout';
import MakerThemeSync from '@/components/makers/MakerThemeSync';
import PhotoFrameMaker from '@/components/makers/PhotoFrameMaker';

export default function PhotoFrameMakerPage() {
  return (
    <AppLayout>
      <MakerThemeSync />
      <div className="font-inter">
        <PhotoFrameMaker />
      </div>
    </AppLayout>
  );
}
