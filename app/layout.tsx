import type { Metadata } from "next";
import localFont from "next/font/local";
import { Toaster } from "sonner";
import { themeScript } from "@/components/theme";
import "./globals.css";

// Charis SIL for headings (SIL Open Font License, see fonts/charis/OFL.txt).
// Subset to Latin incl. Yoruba diacritics; regenerate from the TTFs with pyftsubset if more glyphs are needed.
const display = localFont({
  src: [
    { path: "./fonts/charis/CharisSIL-Regular.woff2", weight: "400", style: "normal" },
    { path: "./fonts/charis/CharisSIL-Bold.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-display-face",
  display: "swap",
  fallback: ["Georgia", "serif"],
});

export const metadata: Metadata = {
  title: { default: "GPC Opic Choir", template: "%s · GPC Opic Choir" },
  description: "Manage choir members, care calls and event attendance lists.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={display.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="font-sans">
        {children}
        <Toaster
          position="bottom-center"
          mobileOffset={{ bottom: 84 }}
          toastOptions={{
            classNames: {
              toast: "!rounded-xl !border-0 !bg-foreground !text-background !font-sans !shadow-lift !gap-3",
              description: "!text-background/70",
              success: "[&_[data-icon]]:!text-amber",
              error: "[&_[data-icon]]:!text-[oklch(0.72_0.15_25)]",
            },
          }}
        />
      </body>
    </html>
  );
}
