"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { AppBar, Box, Button, Toolbar, Typography } from "@mui/material";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { logout, me } from "@/lib/auth";

export default function AppShell({ children, title }: { children: ReactNode; title: string }) {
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
    <Box sx={{ minHeight: "100vh", bgcolor: "#F5F6FA" }}>
      <AppBar position="static">
        <Toolbar>
          <Typography variant="h6" sx={{ flexGrow: 1 }}>
            {title}
          </Typography>
          {data?.email ? (
            <Typography sx={{ mr: 2 }} variant="body2">
              {data.email}
            </Typography>
          ) : null}
          <Button color="inherit" component={Link} href="/app/my-day">
            My Day
          </Button>
          <Button color="inherit" component={Link} href="/app/my-timesheets">
            My Timesheets
          </Button>
          <Button color="inherit" component={Link} href="/app/my-screenshots">
            My Screenshots
          </Button>
          <Button color="inherit" onClick={() => logoutMutation.mutate()}>
            Logout
          </Button>
        </Toolbar>
      </AppBar>
      <Box sx={{ p: 3 }}>{children}</Box>
    </Box>
  );
}

