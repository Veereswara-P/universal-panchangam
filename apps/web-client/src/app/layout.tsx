import type { Metadata } from "next";
import Script from "next/script";
import { Inter, Space_Grotesk, Spectral, Noto_Serif_Telugu } from "next/font/google";
import { I18nProvider } from "@/lib/i18n";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin", "latin-ext"],
});

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin", "latin-ext"],
});

const spectral = Spectral({
  variable: "--font-spectral",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const notoSerifTelugu = Noto_Serif_Telugu({
  variable: "--font-noto-telugu",
  subsets: ["telugu"],
  weight: ["400", "500", "600", "700"],
});

// Apply the saved colour theme and font scaling before first paint to avoid a flash.
const THEME_INIT = `(function(){try{var d=document.documentElement;var t=localStorage.getItem('pg-theme');d.setAttribute('data-theme',t==='dark'?'dark':'paper');var f=localStorage.getItem('pg-font');if(f&&f!=='default'){d.setAttribute('data-font',f);}var s=localStorage.getItem('pg-font-size');if(s&&['normal','large','xlarge'].indexOf(s)!==-1){d.setAttribute('data-font-size',s);}else{d.setAttribute('data-font-size','normal');}}catch(e){document.documentElement.setAttribute('data-theme','paper');document.documentElement.setAttribute('data-font-size','normal');}})();`;

export const metadata: Metadata = {
  title: "Universal Almanac Dashboard",
  description: "Dynamic, premium dashboard for ephemeris and astrological data calculations.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="te"
      data-theme="paper"
      data-font-size="normal"
      className={`${inter.variable} ${spaceGrotesk.variable} ${spectral.variable} ${notoSerifTelugu.variable}`}
      suppressHydrationWarning
    >
      <body>
        <Script id="theme-init" strategy="beforeInteractive" dangerouslySetInnerHTML={{ __html: THEME_INIT }} />
        <I18nProvider>
          {children}
        </I18nProvider>
      </body>
    </html>
  );
}
