import { AppLayout } from '@/components/layout/AppLayout';
import MakerThemeSync from '@/components/makers/MakerThemeSync';
import CertificateMaker from '@/components/makers/CertificateMaker';

export default function CertificateMakerPage() {
  return (
    <AppLayout fullBleed>
      <MakerThemeSync />
      <CertificateMaker />
    </AppLayout>
  );
}
