import { Smartphone, Lock } from 'lucide-react';

interface LoginPagePreviewProps {
  logo: string | null;
  orgName: string;
  tagline: string;
  primaryColor: string;
}

export const LoginPagePreview = ({ logo, orgName, tagline, primaryColor }: LoginPagePreviewProps) => {
  const gradientStyle = primaryColor
    ? { background: `linear-gradient(135deg, ${primaryColor}10 0%, transparent 50%, ${primaryColor}08 100%)` }
    : {};

  return (
    <div className="border rounded-lg overflow-hidden bg-white shadow-sm">
      <div className="text-xs font-medium px-3 py-1.5 bg-muted/50 border-b text-muted-foreground">
        Login Page Preview
      </div>
      <div className="p-4 min-h-[280px] flex items-center justify-center" style={gradientStyle}>
        <div className="w-full max-w-[220px] border rounded-lg shadow-sm bg-white p-4">
          <div className="flex flex-col items-center space-y-2 mb-3">
            {logo ? (
              <img src={logo} alt={orgName} className="h-10 w-auto object-contain" />
            ) : (
              <div className="h-10 w-16 bg-muted rounded flex items-center justify-center">
                <span className="text-[10px] text-muted-foreground">Logo</span>
              </div>
            )}
            <div className="text-center">
              <p className="text-sm font-bold leading-tight">{orgName || 'Organization Name'}</p>
              <p className="text-[10px] text-muted-foreground mt-0.5">{tagline || 'Tagline text here'}</p>
            </div>
          </div>
          <div className="space-y-2">
            <div className="flex items-center border rounded px-2 py-1.5">
              <Smartphone className="w-3 h-3 text-muted-foreground mr-1.5" />
              <span className="text-[10px] text-muted-foreground">Mobile number</span>
            </div>
            <div className="flex items-center border rounded px-2 py-1.5">
              <Lock className="w-3 h-3 text-muted-foreground mr-1.5" />
              <span className="text-[10px] text-muted-foreground">PIN</span>
            </div>
            <div
              className="w-full text-center py-1.5 rounded text-[10px] font-medium text-white"
              style={{ backgroundColor: primaryColor || '#0f172a' }}
            >
              Sign In
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
