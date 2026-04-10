"use client";

import { useState, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { Box, Button, Container, TextField, Typography, Alert } from "@mui/material";
import { apiFetch } from "@/lib/api";

function AcceptInviteContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token");

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit() {
    if (!token) {
      setError("Invalid invitation link (missing token).");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      await apiFetch("/auth/accept-invite/", {
        method: "POST",
        body: JSON.stringify({ token, password })
      });
      // On success, redirect to app (backend logs them in)
      router.replace("/app");
    } catch (e: any) {
      setError(e.message || "Failed to accept invitation.");
    } finally {
      setLoading(false);
    }
  }

  if (!token) {
    return (
      <Container maxWidth="sm" sx={{ py: 8 }}>
        <Alert severity="error">Invalid invitation link.</Alert>
      </Container>
    );
  }

  return (
    <Container maxWidth="sm" sx={{ py: 8 }}>
      <Typography variant="h4" sx={{ mb: 3 }}>
        Set your password
      </Typography>
      <Typography variant="body1" sx={{ mb: 3 }}>
        Welcome! Please set a password to activate your account.
      </Typography>

      <Box sx={{ display: "grid", gap: 2 }}>
        <TextField
          label="New Password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={!!error && error.includes("Password")}
        />
        <TextField
          label="Confirm Password"
          type="password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
        />
        
        {error ? (
          <Typography color="error" variant="body2">
            {error}
          </Typography>
        ) : null}

        <Button variant="contained" disabled={loading} onClick={onSubmit}>
          {loading ? "Activating..." : "Activate Account"}
        </Button>
      </Box>
    </Container>
  );
}

export default function AcceptInvitePage() {
  return (
    <Suspense fallback={<div>Loading...</div>}>
      <AcceptInviteContent />
    </Suspense>
  );
}
