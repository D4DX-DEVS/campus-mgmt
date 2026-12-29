import type { Metadata } from "next";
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
import {
  SITE_URL,
  SITE_NAME,
  SITE_DESCRIPTION,
  SITE_KEYWORDS,
} from "@/lib/seo";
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

export async function generateMetadata(): Promise<Metadata> {
  const { branding } = await getOrgContext();
  const title = branding.pageTitle || `${branding.name}`;
  const description =
    branding.metaDescription || SITE_DESCRIPTION.replace(SITE_NAME, branding.name);
  const ogImage = branding.ogImage || "/brand/banner-1.png";
  const favicon = branding.favicon || "/icon.png";

  return {
    metadataBase: new URL(SITE_URL),
    title: {
      default: title,
      template: `%s | ${branding.name}`,
    },
    description,
    keywords: SITE_KEYWORDS.map((k) => k.replace(SITE_NAME, branding.name)),
    applicationName: branding.name || SITE_NAME,
    authors: [{ name: branding.name || SITE_NAME }],
    creator: branding.name || SITE_NAME,
    publisher: branding.name || SITE_NAME,
    alternates: { canonical: "/" },
    openGraph: {
      type: "website",
      siteName: branding.name || SITE_NAME,
      title,
      description,
      url: SITE_URL,
      locale: "en_IN",
      images: [{ url: ogImage, width: 1200, height: 630, alt: branding.name }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogImage],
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
