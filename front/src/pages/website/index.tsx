import { useParams, useNavigate } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import { useConfirmation } from '@/hooks/useConfirmation';
import { Layers } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { PreviewWebsiteButton } from './shared';
import { ContentTab } from './ContentTab';
import { MenuTab } from './MenuTab';
import { PagesTab } from './PagesTab';
import { BannersTab } from './BannersTab';
import { LayoutTab } from './LayoutTab';
import { MessagesTab } from './MessagesTab';
import { SectionTab } from './SectionTab';
import { SetupTab } from './SetupTab';
import {
  facilitiesConfig,
  featuresConfig,
  programsConfig,
  galleryConfig,
  testimonialsConfig,
} from './sectionConfigs';

const WEBSITE_SECTIONS: Record<string, { title: string; desc: string }> = {
  content: { title: 'Content', desc: 'Identity, hero, about, vision/mission and contact details.' },
  theme: { title: 'Settings', desc: 'Colours, logo, favicon and public-site visibility.' },
  menu: { title: 'Menu', desc: 'Navigation links shown in the website header.' },
  pages: { title: 'Pages', desc: 'Every page of your website (Home, About, Facilities, Programs, Gallery, Contact + your own). Open the Home page to manage its menu, section layout & design; open any other page to add sections, forms or custom HTML.' },
  banners: { title: 'Banners', desc: 'Hero slideshow images on the homepage.' },
  layout: { title: 'Layout', desc: 'Drag to reorder homepage sections, toggle visibility, and pick each section’s design.' },
  facilities: { title: 'Facilities', desc: 'Campus facilities shown on the website.' },
  features: { title: 'Features', desc: 'Why-choose-us highlights.' },
  programs: { title: 'Programs & Events', desc: 'Programs and events listed on the website.' },
  gallery: { title: 'Gallery', desc: 'Photo gallery images.' },
  testimonials: { title: 'Testimonials', desc: 'Reviews and quotes from your community.' },
  messages: { title: 'Messages', desc: 'Contact form submissions (leads).' },
};

// Website Setup is just two simple tabs: Pages (everything about page content &
// layout) and Settings (theme/branding). Menu & section layout are managed from
// inside the Home page, so they aren't separate tabs.
const SETUP_SECTIONS = ['pages', 'theme'];

const Website = () => {
  const { toast } = useToast();
  const { confirm, ConfirmationComponent } = useConfirmation();
  const params = useParams<{ section?: string }>();
  const navigate = useNavigate();
  const section =
    params.section && WEBSITE_SECTIONS[params.section] ? params.section : 'content';
  const meta = WEBSITE_SECTIONS[section];

  const renderPanel = (key: string) => {
    switch (key) {
      case 'theme':
        return <SetupTab />;
      case 'menu':
        return <MenuTab toast={toast} />;
      case 'pages':
        return <PagesTab toast={toast} confirm={confirm} />;
      case 'banners':
        return <BannersTab toast={toast} />;
      case 'layout':
        return <LayoutTab toast={toast} />;
      case 'facilities':
        return <SectionTab config={facilitiesConfig} toast={toast} confirm={confirm} />;
      case 'features':
        return <SectionTab config={featuresConfig} toast={toast} confirm={confirm} />;
      case 'programs':
        return <SectionTab config={programsConfig} toast={toast} confirm={confirm} />;
      case 'gallery':
        return <SectionTab config={galleryConfig} toast={toast} confirm={confirm} />;
      case 'testimonials':
        return <SectionTab config={testimonialsConfig} toast={toast} confirm={confirm} />;
      case 'messages':
        return <MessagesTab toast={toast} confirm={confirm} />;
      case 'content':
      default:
        return <ContentTab toast={toast} />;
    }
  };

  return (
    <AppLayout>
      <Tabs
        value={section}
        onValueChange={(value) => navigate(`/website/${value}`)}
        className="space-y-6"
      >
        <PageHeader title="Website" subtitle={meta.desc} icon={Layers}>
          <PreviewWebsiteButton />
        </PageHeader>

        {/* Setup sections show inline tabs; Content/Engage panels render directly */}
        {SETUP_SECTIONS.includes(section) && (
          <div className="flex flex-col gap-1.5 rounded-xl border bg-card p-3">
            <span className="px-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
              Setup Settings
            </span>
            <TabsList className="h-auto flex-wrap justify-start gap-1 bg-muted/60 p-1">
              {SETUP_SECTIONS.map((key) => (
                <TabsTrigger key={key} value={key} className="px-3 py-1.5 text-xs">
                  {WEBSITE_SECTIONS[key].title}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
        )}

        {Object.keys(WEBSITE_SECTIONS).map((key) => (
          <TabsContent key={key} value={key} className="space-y-6">
            {section === key && renderPanel(key)}
          </TabsContent>
        ))}
      </Tabs>
      <ConfirmationComponent />
    </AppLayout>
  );
};

export default Website;
