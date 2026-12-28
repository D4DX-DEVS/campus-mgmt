import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAuth } from '@/contexts/AuthContext';
import { apiClient } from '@/lib/api';
import { getWebsiteOrgId, setWebsiteOrgId } from '@/services/websiteService';
import { AppLayout } from '@/components/layout/AppLayout';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import { useConfirmation } from '@/hooks/useConfirmation';
import {
  Layers,
  FileText,
  Settings,
  Menu as MenuIcon,
  Files,
  Image as ImageIcon,
  LayoutList,
  Building2,
  Sparkles,
  CalendarDays,
  Images,
  Quote,
  Inbox,
  type LucideIcon,
} from 'lucide-react';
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

const WEBSITE_SECTIONS: Record<string, { title: string; desc: string; icon: LucideIcon; group: 'Setup' | 'Content' | 'Engage' }> = {
  pages: { title: 'Pages', desc: 'Every page of your website (Home, About, Facilities, Programs, Gallery, Contact + your own). Open the Home page to manage its menu, section layout & design; open any other page to add sections, forms or custom HTML.', icon: Files, group: 'Setup' },
  theme: { title: 'Settings', desc: 'Colours, logo, favicon and public-site visibility.', icon: Settings, group: 'Setup' },
  content: { title: 'Content', desc: 'Identity, hero, about, vision/mission and contact details.', icon: FileText, group: 'Content' },
  menu: { title: 'Menu', desc: 'Navigation links shown in the website header.', icon: MenuIcon, group: 'Setup' },
  banners: { title: 'Banners', desc: 'Hero slideshow images on the homepage.', icon: ImageIcon, group: 'Content' },
  layout: { title: 'Layout', desc: 'Drag to reorder homepage sections, toggle visibility, and pick each section’s design.', icon: LayoutList, group: 'Setup' },
  facilities: { title: 'Facilities', desc: 'Campus facilities shown on the website.', icon: Building2, group: 'Content' },
  features: { title: 'Features', desc: 'Why-choose-us highlights.', icon: Sparkles, group: 'Content' },
  programs: { title: 'Programs', desc: 'Programs and events listed on the website.', icon: CalendarDays, group: 'Content' },
  gallery: { title: 'Gallery', desc: 'Photo gallery images.', icon: Images, group: 'Content' },
  testimonials: { title: 'Testimonials', desc: 'Reviews and quotes from your community.', icon: Quote, group: 'Engage' },
  messages: { title: 'Messages', desc: 'Contact form submissions (leads).', icon: Inbox, group: 'Engage' },
};

// Order shown in the section navigator. Menu & homepage layout are managed
// from inside the Home page too, but stay reachable here in one click.
const NAV_ORDER = [
  'pages', 'theme', 'content', 'banners', 'layout', 'menu',
  'facilities', 'features', 'programs', 'gallery', 'testimonials', 'messages',
];

const Website = () => {
  const { toast } = useToast();
  const { confirm, ConfirmationComponent } = useConfirmation();
  const params = useParams<{ section?: string }>();
  const navigate = useNavigate();
  const section =
    params.section && WEBSITE_SECTIONS[params.section] ? params.section : 'content';
  const meta = WEBSITE_SECTIONS[section];

  const queryClient = useQueryClient();
  const isPlatformAdmin = useAuth().user?.role === 'platform_admin';
  const [orgId, setOrgId] = useState(() => {
    // Logout doesn't reload the page, so drop a school picked by a previous user.
    if (!isPlatformAdmin) setWebsiteOrgId(null);
    return getWebsiteOrgId();
  });
  const { data: orgs = [] } = useQuery({
    queryKey: ['website-orgs'],
    queryFn: async () => {
      const res = await apiClient.get('/organizations', { limit: 1000 });
      return (res.data.data ?? []) as Array<{ _id: string; name: string; code: string }>;
    },
    enabled: isPlatformAdmin,
  });
  const needsOrg = isPlatformAdmin && !orgId;

  const selectOrg = (id: string) => {
    setWebsiteOrgId(id);
    // Cached website data belongs to the previous school.
    for (const key of ['website-content', 'website-section', 'website-messages', 'org-settings']) {
      queryClient.removeQueries({ queryKey: [key] });
    }
    setOrgId(id);
  };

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
          {!needsOrg && (
            <PreviewWebsiteButton code={orgs.find((o) => o._id === orgId)?.code} />
          )}
        </PageHeader>

        {isPlatformAdmin && (
          <Select value={orgId ?? ''} onValueChange={selectOrg}>
            <SelectTrigger className="w-full sm:w-80" aria-label="School">
              <SelectValue placeholder="Select a school" />
            </SelectTrigger>
            <SelectContent>
              {orgs.map((o) => (
                <SelectItem key={o._id} value={o._id}>{o.name} ({o.code})</SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}

        {/* Section navigator — every website page one click away */}
        <nav
          aria-label="Website sections"
          className="flex gap-1.5 overflow-x-auto rounded-xl border bg-card p-1.5 [scrollbar-width:thin]"
        >
          {NAV_ORDER.map((key) => {
            const s = WEBSITE_SECTIONS[key];
            const Icon = s.icon;
            const active = key === section;
            return (
              <button
                key={key}
                type="button"
                onClick={() => navigate(`/website/${key}`)}
                className={`flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {s.title}
              </button>
            );
          })}
        </nav>

        {Object.keys(WEBSITE_SECTIONS).map((key) => (
          <TabsContent key={`${key}-${orgId}`} value={key} className="space-y-6">
            {section === key && !needsOrg && renderPanel(key)}
          </TabsContent>
        ))}
      </Tabs>
      <ConfirmationComponent />
    </AppLayout>
  );
};

export default Website;
