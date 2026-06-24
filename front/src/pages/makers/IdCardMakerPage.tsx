import { AppLayout } from '@/components/layout/AppLayout';
import MakerThemeSync from '@/components/makers/MakerThemeSync';
import IdCardMaker from '@/components/makers/IdCardMaker';

export default function IdCardMakerPage() {
  return (
    <AppLayout>
      <MakerThemeSync />
      <div className="font-inter">
        <IdCardMaker />
      </div>
    </AppLayout>
  );
}
