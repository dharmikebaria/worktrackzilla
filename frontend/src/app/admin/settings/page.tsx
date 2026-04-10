"use client";

import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Typography,
  Paper,
  Box,
  TextField,
  FormControl,
  FormControlLabel,
  Switch,
  InputLabel,
  Select,
  MenuItem,
  Button,
  CircularProgress,
  Alert,
  Snackbar,
  Grid,
  Divider,
} from "@mui/material";
import { apiFetch } from "@/lib/api";

type Settings = {
  allowEmployeeScreenshots: boolean;
  screenshotIntervalSeconds: number;
  idleTimeoutSeconds: number;
  screenshotVisibility: string;
  dataRetentionDays: number;
};

export default function AdminSettingsPage() {
  const queryClient = useQueryClient();
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: "success" | "error" }>({
    open: false,
    message: "",
    severity: "success",
  });

  const { data: settings, isLoading, error } = useQuery({
    queryKey: ["settings"],
    queryFn: () => apiFetch<Settings>("/app/settings/"),
  });

  const [formData, setFormData] = useState<Settings>({
    allowEmployeeScreenshots: true,
    screenshotIntervalSeconds: 300,
    idleTimeoutSeconds: 300,
    screenshotVisibility: "all",
    dataRetentionDays: 30,
  });

  useEffect(() => {
    if (settings) {
      setFormData(settings);
    }
  }, [settings]);

  const mutation = useMutation({
    mutationFn: (data: Settings) =>
      apiFetch("/app/settings/", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["settings"] });
      setToast({ open: true, message: "Settings updated successfully", severity: "success" });
    },
    onError: (err: any) => {
      setToast({ open: true, message: err.message || "Failed to update settings", severity: "error" });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    mutation.mutate(formData);
  };

  if (isLoading) return <CircularProgress />;
  if (error) return <Alert severity="error">Failed to load settings</Alert>;

  return (
    <Box>
      <Typography variant="h5" sx={{ fontWeight: 700, mb: 3 }}>
        Settings
      </Typography>

      <Paper sx={{ p: 3, maxWidth: 800 }}>
        <form onSubmit={handleSubmit}>
          <Grid container spacing={3}>
            <Grid item xs={12}>
              <Typography variant="h6" gutterBottom>
                Screenshot Settings
              </Typography>
              <Divider />
            </Grid>

            <Grid item xs={12}>
              <FormControlLabel
                control={
                  <Switch
                    checked={formData.allowEmployeeScreenshots}
                    onChange={(e) =>
                      setFormData({ ...formData, allowEmployeeScreenshots: e.target.checked })
                    }
                  />
                }
                label="Allow Employee Screenshots"
              />
            </Grid>

            <Grid item xs={12} md={6}>
              <TextField
                fullWidth
                label="Screenshot Interval (seconds)"
                type="number"
                value={formData.screenshotIntervalSeconds}
                onChange={(e) =>
                  setFormData({ ...formData, screenshotIntervalSeconds: parseInt(e.target.value) || 0 })
                }
                helperText="How often to capture screenshots (default: 300)"
              />
            </Grid>

            <Grid item xs={12} md={6}>
              <TextField
                fullWidth
                label="Idle Timeout (seconds)"
                type="number"
                value={formData.idleTimeoutSeconds}
                onChange={(e) =>
                  setFormData({ ...formData, idleTimeoutSeconds: parseInt(e.target.value) || 0 })
                }
                helperText="Time before marking user as idle (default: 300)"
              />
            </Grid>

            <Grid item xs={12} md={6}>
              <FormControl fullWidth>
                <InputLabel>Screenshot Visibility</InputLabel>
                <Select
                  value={formData.screenshotVisibility}
                  label="Screenshot Visibility"
                  onChange={(e) => setFormData({ ...formData, screenshotVisibility: e.target.value })}
                >
                  <MenuItem value="all">All Managers</MenuItem>
                  <MenuItem value="admin_only">Admins Only</MenuItem>
                  <MenuItem value="metrics_only">Metrics Only (No Images)</MenuItem>
                </Select>
              </FormControl>
            </Grid>

            <Grid item xs={12}>
              <Typography variant="h6" gutterBottom sx={{ mt: 2 }}>
                Data Retention
              </Typography>
              <Divider />
            </Grid>

            <Grid item xs={12} md={6}>
              <TextField
                fullWidth
                label="Data Retention (days)"
                type="number"
                value={formData.dataRetentionDays}
                onChange={(e) =>
                  setFormData({ ...formData, dataRetentionDays: parseInt(e.target.value) || 0 })
                }
                helperText="How long to keep logs and screenshots"
              />
            </Grid>

            <Grid item xs={12}>
              <Button
                type="submit"
                variant="contained"
                size="large"
                disabled={mutation.isPending}
              >
                {mutation.isPending ? "Saving..." : "Save Settings"}
              </Button>
            </Grid>
          </Grid>
        </form>
      </Paper>

      <Snackbar
        open={toast.open}
        autoHideDuration={6000}
        onClose={() => setToast({ ...toast, open: false })}
      >
        <Alert severity={toast.severity} onClose={() => setToast({ ...toast, open: false })}>
          {toast.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}
