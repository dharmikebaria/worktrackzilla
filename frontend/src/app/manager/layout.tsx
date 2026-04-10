"use client";

import type { ReactNode } from "react";
import ManagerShell from "@/components/manager/ManagerShell";
import RequireRole from "@/components/auth/RequireRole";

export default function ManagerLayout({ children }: { children: ReactNode }) {
  return (
    <RequireRole allowed={["SUPER_ADMIN", "TENANT_ADMIN", "MANAGER"]}>
      <ManagerShell title="Manager Dashboard">{children}</ManagerShell>
    </RequireRole>
  );
}
