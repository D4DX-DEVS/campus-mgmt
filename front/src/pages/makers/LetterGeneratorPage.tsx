import { AppLayout } from '@/components/layout/AppLayout';
import MakerThemeSync from '@/components/makers/MakerThemeSync';
import LetterGenerator from '@/components/makers/LetterGenerator';

export default function LetterGeneratorPage() {
  return (
    <AppLayout>
      <MakerThemeSync />
      <div className="font-inter">
        <LetterGenerator />
      </div>
    </AppLayout>
  );
}
