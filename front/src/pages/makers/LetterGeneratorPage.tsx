import { AppLayout } from '@/components/layout/AppLayout';
import MakerThemeSync from '@/components/makers/MakerThemeSync';
import LetterGenerator from '@/components/makers/LetterGenerator';

export default function LetterGeneratorPage() {
  return (
    <AppLayout fullBleed>
      <MakerThemeSync />
      <LetterGenerator />
    </AppLayout>
  );
}
