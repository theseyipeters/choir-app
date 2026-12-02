import type { Metadata } from "next";
import localFont from "next/font/local";
import { Toaster } from "sonner";
import { AppStateProvider } from "@/components/app-state";
import { Shell } from "@/components/shell";
import { themeScript } from "@/components/theme";
import "./globals.css";

const display = localFont({
  src: "./fonts/MisceDisplaySSi-Regular.ttf",
  variable: "--font-display-face",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Choir Care", template: "%s · Choir Care" },
  description: "Manage choir members, care calls and event attendance lists.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={display.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="font-sans">
        <AppStateProvider>
          <Shell>{children}</Shell>
        </AppStateProvider>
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
