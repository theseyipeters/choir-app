import { AppStateProvider } from "@/components/app-state";
import { Shell } from "@/components/shell";

/** The admin app: sidebar, data loading, everything behind the passcode. */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppStateProvider>
      <Shell>{children}</Shell>
    </AppStateProvider>
  );
}
