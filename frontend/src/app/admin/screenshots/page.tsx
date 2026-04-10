"use client";

import { useMemo, useState, useEffect } from "react";
import {
  Box,
  Button,
  Card,
  CardActionArea,
  CardContent,
  CardMedia,
  Checkbox,
  Dialog,
  DialogContent,
  DialogTitle,
  FormControl,
  InputLabel,
  MenuItem,
  Pagination,
  Select,
  Stack,
  TextField,
  Typography,
  Alert
} from "@mui/material";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, API_BASE_URL } from "@/lib/api";

type UserType = "ALL" | "EMPLOYEE" | "MANAGER" | "HR";

type ScreenshotRow = {
  id: number;
  employee_id: number;
  s3_key: string;
  captured_at: string;
  is_idle: boolean;
  app_name: string;
  window_title: string;
};

type Settings = {
  allowEmployeeScreenshots: boolean;
  screenshotVisibility: string;
};

export default function AdminScreenshotsPage() {
  const [userType, setUserType] = useState<UserType>("ALL");
  const [date, setDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [submittedDate, setSubmittedDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [submittedUserType, setSubmittedUserType] = useState<UserType>("ALL");
  const [selectedIds, setSelectedIds] = useState<Record<string, true>>({});
  const [deletedIds, setDeletedIds] = useState<Record<string, true>>({});
  const [page, setPage] = useState(1);
  const pageSize = 24;

  const queryClient = useQueryClient();

  const { data: settings } = useQuery<Settings>({
    queryKey: ["settings"],
    queryFn: () => apiFetch<Settings>("/app/settings/")
  });

  useEffect(() => {
    const es = new EventSource(`${API_BASE_URL}/app/events/`);
    es.onmessage = () => {
      queryClient.invalidateQueries({ queryKey: ["adminScreenshotsList", submittedDate] });
    };
    return () => es.close();
  }, [queryClient, submittedDate]);

  const { data: shotsData } = useQuery<any>({
    queryKey: ["adminScreenshotsList", submittedDate],
    queryFn: () => apiFetch<any>(`/screenshots/?start=${encodeURIComponent(submittedDate)}&end=${encodeURIComponent(submittedDate)}`)
  });

  const [shots, setShots] = useState<any[]>([]);

  useEffect(() => {
    if (shotsData) {
      // Normalize response to array
      let normalized = Array.isArray(shotsData) ? shotsData : (shotsData?.results || shotsData?.data || shotsData?.items || []);
      setShots(normalized);
    } else {
      setShots([]);
    }
  }, [shotsData]);

  const [urls, setUrls] = useState<Record<number, string>>({});
  useEffect(() => {
    const items = Array.isArray(shots) ? shots : [];
    const pageItems = items.slice((page - 1) * pageSize, (page - 1) * pageSize + pageSize);
    let cancelled = false;

    async function load() {
      // Create an array of promises for fetching URLs
      const promises = pageItems.map(async (s) => {
        try {
          // Check if we already have the URL to avoid refetching
          if (urls[s.id]) return { id: s.id, url: urls[s.id] };
          
          const res = await apiFetch<{ url: string }>(`/screenshots/${s.id}/presign_view/`);
          if (res && typeof res === "object" && "url" in res) {
            return { id: s.id, url: (res as any).url };
          }
        } catch (err) {
          console.error(`Failed to load screenshot for ${s.id}`, err);
        }
        return null;
      });

      const results = await Promise.all(promises);
      
      if (!cancelled) {
        const entries: Record<number, string> = {};
        results.forEach(result => {
          if (result) {
            entries[result.id] = result.url;
          }
        });
        
        if (Object.keys(entries).length > 0) {
          setUrls((prev) => ({ ...prev, ...entries }));
        }
      }
    }

    if (pageItems.length > 0) {
      void load();
    }

    return () => {
      cancelled = true;
    };
  }, [shots, page, pageSize]); // Removed urls from dependency to avoid loops

  const filtered = useMemo(() => {
    try {
      let shotsList = shots;
      
      // Handle nested response formats
      if (!Array.isArray(shotsList)) {
        if (shotsList && typeof shotsList === 'object') {
             // @ts-ignore
             if (shotsList.data && Array.isArray(shotsList.data)) {
               // @ts-ignore
               shotsList = shotsList.data;
             // @ts-ignore
             } else if (shotsList.items && Array.isArray(shotsList.items)) {
               // @ts-ignore
               shotsList = shotsList.items;
             // @ts-ignore
             } else if (shotsList.screenshots && Array.isArray(shotsList.screenshots)) {
               // @ts-ignore
               shotsList = shotsList.screenshots;
             } else {
               console.warn('shots is not an array:', shotsList);
               return [];
             }
        } else {
             console.warn('shots is not an array:', shotsList);
             return [];
        }
      }
      
      return shotsList.filter((s) => s && s.id && !deletedIds[String(s.id)]);
    } catch (error) {
      console.error('Error filtering screenshots:', error);
      return [];
    }
  }, [shots, deletedIds]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const pageItems = filtered.slice((page - 1) * pageSize, (page - 1) * pageSize + pageSize);

  const [openId, setOpenId] = useState<string | null>(null);
  const openItem = openId ? filtered.find((s) => String(s.id) === openId) : null;

  const selectedCount = useMemo(() => Object.keys(selectedIds).length, [selectedIds]);

  function toggleSelected(id: string) {
    setSelectedIds((prev) => {
      const next = { ...prev };
      if (next[id]) delete next[id];
      else next[id] = true;
      return next;
    });
  }

  function bulkDelete() {
    const ids = Object.keys(selectedIds);
    if (ids.length === 0) return;
    setDeletedIds((prev) => {
      const next = { ...prev };
      for (const id of ids) next[id] = true;
      return next;
    });
    setSelectedIds({});
  }

  function onSubmit() {
    setSubmittedDate(date);
    setSubmittedUserType(userType);
    setSelectedIds({});
    setPage(1);
  }

  return (
    <Box>
      {settings && !settings.allowEmployeeScreenshots && (
        <Alert severity="info" sx={{ mb: 2 }}>
          Screenshots are disabled by your current admin settings. No new screenshots will be captured.
        </Alert>
      )}
      {settings && settings.screenshotVisibility === "metrics_only" && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          Screenshot visibility is set to Metrics Only (no raw images). You can still use time and activity reports.
        </Alert>
      )}
      <Typography variant="h5" sx={{ fontWeight: 700, mb: 2 }}>
        Time Records for Current Users
      </Typography>

      <Stack direction={{ xs: "column", md: "row" }} spacing={2} sx={{ mb: 2, alignItems: { md: "center" } }}>
        <FormControl sx={{ minWidth: 220 }}>
          <InputLabel id="userTypeLabel">User Type</InputLabel>
          <Select
            labelId="userTypeLabel"
            label="User Type"
            value={userType}
            onChange={(e) => setUserType(e.target.value as UserType)}
          >
            <MenuItem value="ALL">All Users</MenuItem>
            <MenuItem value="EMPLOYEE">Employee</MenuItem>
            <MenuItem value="MANAGER">Manager</MenuItem>
            <MenuItem value="HR">HR</MenuItem>
          </Select>
        </FormControl>

        <TextField
          label="Date"
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          InputLabelProps={{ shrink: true }}
          sx={{ width: 200 }}
        />

        <Button
          variant="contained"
          onClick={onSubmit}
          sx={{ bgcolor: "#000", color: "#fff", "&:hover": { bgcolor: "#000" } }}
        >
          Submit
        </Button>

        <Button
          variant="contained"
          onClick={bulkDelete}
          disabled={selectedCount === 0}
          sx={{ bgcolor: "#E74C3C", color: "#fff", "&:hover": { bgcolor: "#E74C3C" } }}
        >
          Delete{selectedCount ? ` (${selectedCount})` : ""}
        </Button>
      </Stack>

      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: {
            xs: "repeat(2, minmax(0, 1fr))",
            sm: "repeat(3, minmax(0, 1fr))",
            md: "repeat(6, minmax(0, 1fr))"
          },
          gap: 1.5
        }}
      >
        {pageItems.map((s) => {
          const checked = Boolean(selectedIds[String(s.id)]);
          return (
            <Card key={s.id} sx={{ position: "relative" }}>
              <Box sx={{ position: "absolute", top: 6, right: 6, zIndex: 2, bgcolor: "rgba(255,255,255,0.85)", borderRadius: 1 }}>
                <Checkbox
                  checked={checked}
                  onClick={(e) => e.stopPropagation()}
                  onChange={() => toggleSelected(String(s.id))}
                  size="small"
                />
              </Box>
              <CardActionArea onClick={() => setOpenId(String(s.id))}>
                <CardContent sx={{ pb: 1 }}>
                  <Typography sx={{ fontWeight: 700, fontSize: 14 }}>{`User ${s.employee_id}`}</Typography>
                </CardContent>
                <CardMedia component="img" height="120" image={urls[s.id] ?? ""} alt="Screenshot" />
                <CardContent sx={{ pt: 1 }}>
                  <Typography sx={{ fontSize: 12, color: "text.secondary" }}>{new Date(s.captured_at).toLocaleTimeString()}</Typography>
                </CardContent>
              </CardActionArea>
            </Card>
          );
        })}
      </Box>

      <Stack direction="row" justifyContent="center" sx={{ mt: 3 }}>
        <Pagination count={totalPages} page={page} onChange={(_, p) => setPage(p)} />
      </Stack>

      <Dialog open={Boolean(openItem)} onClose={() => setOpenId(null)} maxWidth="sm" fullWidth>
        <DialogTitle>Timeline</DialogTitle>
        <DialogContent>
          {openItem ? (
            <Box sx={{ display: "grid", gap: 2 }}>
              <Box sx={{ display: "grid", gap: 1 }}>
                <Typography sx={{ fontWeight: 700 }}>{`User ${openItem.employee_id}`}</Typography>
                <Typography sx={{ fontSize: 12, color: "text.secondary" }}>{new Date(openItem.captured_at).toLocaleDateString()}</Typography>
              </Box>

              <Box sx={{ border: "1px solid #E0E6ED", borderRadius: 1, overflow: "hidden" }}>
                <Box component="img" src={urls[openItem.id] ?? ""} alt="Screenshot" sx={{ width: "100%", display: "block" }} />
              </Box>

              <Box sx={{ display: "grid", gap: 0.75 }}>
                <Box sx={{ display: "flex", justifyContent: "space-between", p: 1, bgcolor: "#fff", borderRadius: 1, border: "1px solid #E0E6ED" }}>
                  <Typography sx={{ fontSize: 13 }}>{new Date(openItem.captured_at).toLocaleTimeString()}</Typography>
                  <Button
                    variant="outlined"
                    component="a"
                    href={urls[openItem.id] ?? ""}
                    download={`screenshot-${openItem.employee_id}-${new Date(openItem.captured_at).toISOString()}.png`}
                    sx={{ textTransform: "none" }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    Download
                  </Button>
                </Box>
              </Box>
            </Box>
          ) : null}
        </DialogContent>
      </Dialog>
    </Box>
  );
}
