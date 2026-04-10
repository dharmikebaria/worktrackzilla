import type { ReactNode } from "react";
import AdminShell from "@/components/admin/AdminShell";
import RequireRole from "@/components/auth/RequireRole";

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <RequireRole allowed={["SUPER_ADMIN", "TENANT_ADMIN"]}>
      <AdminShell>{children}</AdminShell>
    </RequireRole>
  );
}

