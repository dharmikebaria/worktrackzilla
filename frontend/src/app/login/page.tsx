"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Box, Button, Container, TextField, Typography } from "@mui/material";
import { login } from "@/lib/auth";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("admin@tenant.com");
  const [password, setPassword] = useState("Passw0rd!");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit() {
    setLoading(true);
    setError(null);
    try {
      const { user } = await login(email, password);
      if (user.is_super_admin) {
        router.replace("/admin");
        return;
      }
      if (user.role === "TENANT_ADMIN" || user.role === "HR") {
        router.replace("/admin");
        return;
      }
      if (user.role === "MANAGER") {
        router.replace("/manager");
        return;
      }
      router.replace("/app");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Login failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Container maxWidth="sm" sx={{ py: 8 }}>
      <Typography variant="h4" sx={{ mb: 3 }}>
        Sign in
      </Typography>
      <Box sx={{ display: "grid", gap: 2 }}>
        <TextField label="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <TextField
          label="Password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {error ? (
          <Typography color="error" variant="body2">
            {error}
          </Typography>
        ) : null}
        <Button variant="contained" disabled={loading} onClick={onSubmit}>
          {loading ? "Signing in..." : "Sign in"}
        </Button>
      </Box>
    </Container>
  );
}
