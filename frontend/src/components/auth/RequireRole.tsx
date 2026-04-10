"use client";

import type { ReactNode } from "react";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Box, Typography } from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import { me } from "@/lib/auth";

type AllowedRole = "SUPER_ADMIN" | "TENANT_ADMIN" | "MANAGER" | "HR" | "EMPLOYEE";

export default function RequireRole({
  allowed,
  children
}: {
  allowed: AllowedRole[];
  children: ReactNode;
}) {
  const router = useRouter();
  const { data, isLoading, isError } = useQuery({ queryKey: ["me"], queryFn: me });

  useEffect(() => {
    if (isLoading) return;
    if (isError || !data) {
      router.replace("/login");
      return;
    }
    if (data.is_super_admin && allowed.includes("SUPER_ADMIN")) return;
    if (data.role && allowed.includes(data.role)) return;
    router.replace("/login");
  }, [allowed, data, isError, isLoading, router]);

  if (isLoading) {
    return (
      <Box sx={{ p: 3 }}>
        <Typography>Loading...</Typography>
      </Box>
    );
  }

  if (!data) return null;

  if (data.is_super_admin && allowed.includes("SUPER_ADMIN")) return <>{children}</>;
  if (data.role && allowed.includes(data.role)) return <>{children}</>;

  return null;
}

