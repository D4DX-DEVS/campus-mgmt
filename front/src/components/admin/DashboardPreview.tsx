import { LayoutDashboard, Users, DollarSign, BookOpen, Settings, ChevronRight } from 'lucide-react';

interface DashboardPreviewProps {
  sidebarLogo: string | null;
  mainLogo: string | null;
  orgName: string;
  favicon: string | null;
  pageTitle: string;
  primaryColor: string;
}

export const DashboardPreview = ({ sidebarLogo, mainLogo, orgName, favicon, pageTitle, primaryColor }: DashboardPreviewProps) => {
  const displayLogo = sidebarLogo || mainLogo;
  const accentColor = primaryColor || '#0f172a';

  return (
    <div className="border rounded-lg overflow-hidden bg-white shadow-sm">
      <div className="text-xs font-medium px-3 py-1.5 bg-muted/50 border-b text-muted-foreground">
        Dashboard Preview
      </div>

      {/* Browser tab mockup */}
      <div className="bg-gray-100 border-b px-3 py-1.5 flex items-center gap-2">
        <div className="flex gap-1">
          <div className="w-2 h-2 rounded-full bg-red-400" />
          <div className="w-2 h-2 rounded-full bg-yellow-400" />
          <div className="w-2 h-2 rounded-full bg-green-400" />
        </div>
        <div className="flex items-center gap-1.5 bg-white rounded px-2 py-0.5 border text-[10px] max-w-[180px]">
          {favicon ? (
            <img src={favicon} alt="favicon" className="w-3 h-3 object-contain" />
          ) : (
            <div className="w-3 h-3 bg-muted rounded-sm" />
          )}
          <span className="truncate text-muted-foreground">{pageTitle || orgName || 'Page Title'}</span>
        </div>
      </div>

      {/* Sidebar + content mockup */}
      <div className="flex min-h-[200px]">
        {/* Sidebar */}
        <div className="w-[120px] border-r bg-slate-50 p-2 flex flex-col">
          <div className="flex items-center gap-1.5 mb-3 px-1">
            {displayLogo ? (
              <img src={displayLogo} alt={orgName} className="h-5 w-auto object-contain" />
            ) : (
              <div className="h-5 w-8 bg-muted rounded" />
            )}
            <span className="text-[9px] font-semibold truncate">{orgName || 'Org'}</span>
          </div>
          <nav className="space-y-0.5">
            <SidebarItem icon={LayoutDashboard} label="Dashboard" active accentColor={accentColor} />
            <SidebarItem icon={Users} label="Students" accentColor={accentColor} />
            <SidebarItem icon={BookOpen} label="Academics" accentColor={accentColor} />
            <SidebarItem icon={DollarSign} label="Finance" accentColor={accentColor} />
            <SidebarItem icon={Settings} label="Settings" accentColor={accentColor} />
          </nav>
        </div>

        {/* Content area */}
        <div className="flex-1 p-3">
          <div className="text-[10px] font-semibold mb-2">Dashboard</div>
          <div className="grid grid-cols-2 gap-1.5">
            <div className="border rounded p-1.5">
              <div className="text-[8px] text-muted-foreground">Students</div>
              <div className="text-xs font-bold">245</div>
            </div>
            <div className="border rounded p-1.5">
              <div className="text-[8px] text-muted-foreground">Staff</div>
              <div className="text-xs font-bold">32</div>
            </div>
            <div className="border rounded p-1.5">
              <div className="text-[8px] text-muted-foreground">Classes</div>
              <div className="text-xs font-bold">12</div>
            </div>
            <div className="border rounded p-1.5">
              <div className="text-[8px] text-muted-foreground">Revenue</div>
              <div className="text-xs font-bold">₹2.4L</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

function SidebarItem({ icon: Icon, label, active, accentColor }: { icon: any; label: string; active?: boolean; accentColor: string }) {
  return (
    <div
      className="flex items-center gap-1.5 px-1.5 py-1 rounded text-[9px]"
      style={active ? { backgroundColor: `${accentColor}15`, color: accentColor } : {}}
    >
      <Icon className="w-3 h-3" />
      <span>{label}</span>
      {active && <ChevronRight className="w-2.5 h-2.5 ml-auto" />}
    </div>
  );
}
