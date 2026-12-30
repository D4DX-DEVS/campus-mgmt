import type { Metadata } from "next";
import { usesBundledArtwork } from "@/lib/brand";
import type { CSSProperties } from "react";
import { Inter, Playfair_Display } from "next/font/google";
import "./globals.css";
// Self-hosted catalog fonts (FONT_CATALOG) — @font-face is lazy, so browsers
// only download the families the resolved org theme actually uses.
import "@fontsource/poppins/400.css";
import "@fontsource/poppins/600.css";
import "@fontsource/poppins/700.css";
import "@fontsource/montserrat/400.css";
import "@fontsource/montserrat/600.css";
import "@fontsource/montserrat/700.css";
import "@fontsource/nunito/400.css";
import "@fontsource/nunito/600.css";
import "@fontsource/nunito/700.css";
import "@fontsource/cinzel/500.css";
import "@fontsource/cinzel/700.css";
import "@fontsource/merriweather/400.css";
import "@fontsource/merriweather/700.css";
import "@fontsource/lora/400.css";
import "@fontsource/lora/600.css";
import "@fontsource/great-vibes/400.css";
import { getSiteUrl, DEFAULT_DESCRIPTION, DEFAULT_KEYWORDS } from "@/lib/seo";
import { getOrgContext, themeVarsToCss } from "@/lib/org";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const playfair = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});

/** Tab icon for a school without a logo: its first letter. */
const letterIcon = (name: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#334155"/><text x="16" y="23" font-family="Georgia,serif" font-size="20" fill="#fff" text-anchor="middle">${/^[\p{L}\p{N}]/u.exec(name.trim())?.[0] ?? "S"}</text></svg>`,
  )}`;

export async function generateMetadata(): Promise<Metadata> {
  const { branding } = await getOrgContext();
  const title = branding.pageTitle || `${branding.name}`;
  const description =
    branding.metaDescription || `${branding.name} — ${DEFAULT_DESCRIPTION}`;
  const siteUrl = getSiteUrl();
  const ogImage =
    branding.ogImage || (usesBundledArtwork(branding.name) ? "/brand/banner-1.png" : branding.logo);
  const favicon =
    branding.favicon ||
    branding.logo ||
    (usesBundledArtwork(branding.name) ? "/icon.png" : letterIcon(branding.name));

  return {
    metadataBase: new URL(siteUrl),
    title: {
      default: title,
      template: `%s | ${branding.name}`,
    },
    description,
    keywords: [branding.name, ...DEFAULT_KEYWORDS],
    applicationName: branding.name,
    authors: [{ name: branding.name }],
    creator: branding.name,
    publisher: branding.name,
    alternates: { canonical: "/" },
    openGraph: {
      type: "website",
      siteName: branding.name,
      title,
      description,
      url: siteUrl,
      locale: "en_IN",
      ...(ogImage ? { images: [{ url: ogImage, alt: branding.name }] } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      ...(ogImage ? { images: [ogImage] } : {}),
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-image-preview": "large",
        "max-snippet": -1,
        "max-video-preview": -1,
      },
    },
    icons: {
      icon: favicon,
      shortcut: favicon,
      apple: favicon,
    },
    category: "education",
  };
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { themeVars, branding } = await getOrgContext();

  // Font overrides go inline on <body> so they beat the next/font variable
  // classes on <html> regardless of stylesheet order.
  const bodyStyle: Record<string, string> = {};
  if (themeVars["--font-display"]) bodyStyle["--font-display"] = themeVars["--font-display"];
  if (themeVars["--font-sans"]) bodyStyle["--font-sans"] = themeVars["--font-sans"];

  return (
    <html lang="en" className={`${inter.variable} ${playfair.variable}`}>
      <head>
        {/* Per-organization theme tokens (override the globals.css defaults). */}
        <style dangerouslySetInnerHTML={{ __html: themeVarsToCss(themeVars) }} />
      </head>
      <body data-template={branding.siteTemplate || "classic"} style={bodyStyle as CSSProperties}>
        {children}
      </body>
    </html>
  );
}
