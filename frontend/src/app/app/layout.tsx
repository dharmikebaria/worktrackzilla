import type { ReactNode } from "react";
import AppShell from "@/components/app/AppShell";
import RequireRole from "@/components/auth/RequireRole";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <RequireRole allowed={["SUPER_ADMIN", "TENANT_ADMIN", "MANAGER", "EMPLOYEE"]}>
      <AppShell title="My Work">{children}</AppShell>
    </RequireRole>
  );
}

