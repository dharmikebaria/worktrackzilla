"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { AppBar, Box, Button, Container, Toolbar, Typography } from "@mui/material";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { logout, me } from "@/lib/auth";

export default function Shell({ title, children }: { title: string; children: ReactNode }) {
  const queryClient = useQueryClient();
  const { data } = useQuery({ queryKey: ["me"], queryFn: me });
  const logoutMutation = useMutation({
    mutationFn: logout,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["me"] });
      window.location.href = "/login";
    }
  });

  return (
    <Box>
      <AppBar position="static">
        <Toolbar>
          <Typography variant="h6" sx={{ flexGrow: 1 }}>
            {title}
          </Typography>
          {data?.role ? (
            <Typography sx={{ mr: 2 }} variant="body2">
              {data.email} ({data.role})
            </Typography>
          ) : null}
          {(data?.is_super_admin || data?.role === "SUPER_ADMIN" || data?.role === "TENANT_ADMIN") && (
            <Button color="inherit" component={Link} href="/admin">
              Admin
            </Button>
          )}
          {(data?.is_super_admin || data?.role === "SUPER_ADMIN" || data?.role === "TENANT_ADMIN" || data?.role === "MANAGER") && (
            <Button color="inherit" component={Link} href="/manager">
              Manager
            </Button>
          )}
          <Button color="inherit" component={Link} href="/app">
            Employee
          </Button>
          <Button color="inherit" onClick={() => logoutMutation.mutate()}>
            Logout
          </Button>
        </Toolbar>
      </AppBar>
      <Container sx={{ py: 4 }}>{children}</Container>
    </Box>
  );
}

