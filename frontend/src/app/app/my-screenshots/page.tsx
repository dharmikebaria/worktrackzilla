"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Box,
  Card,
  CardActionArea,
  CardContent,
  CardMedia,
  Dialog,
  DialogContent,
  DialogTitle,
  Pagination,
  Typography
} from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";

type ScreenshotRow = {
  id: number;
  s3_key: string;
  captured_at: string;
  is_idle: boolean;
};

type AppSettings = {
  allowEmployeeScreenshots: boolean;
  screenshotVisibility: string;
};

export default function MyScreenshotsPage() {
  const { data: settings } = useQuery<AppSettings>({
    queryKey: ["appSettings"],
    queryFn: () => apiFetch<AppSettings>("/app/settings/")
  });

  const { data: screenshotsData } = useQuery<any>({
    queryKey: ["myScreenshots"],
    queryFn: () => apiFetch<any>("/screenshots/"),
    enabled: Boolean(settings?.allowEmployeeScreenshots)
  });

  const [screenshots, setScreenshots] = useState<ScreenshotRow[]>([]);

  useEffect(() => {
    if (screenshotsData) {
      let normalized = Array.isArray(screenshotsData)
        ? screenshotsData
        : screenshotsData.results || screenshotsData.data || screenshotsData.items || [];
      setScreenshots(normalized);
    } else {
      setScreenshots([]);
    }
  }, [screenshotsData]);

  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<number | null>(null);
  const pageSize = 12;

  const effectiveScreens = settings?.allowEmployeeScreenshots ? screenshots ?? [] : [];
  const totalPages = Math.max(1, Math.ceil(effectiveScreens.length / pageSize));
  const pageItems = useMemo(
    () => effectiveScreens.slice((page - 1) * pageSize, (page - 1) * pageSize + pageSize),
    [effectiveScreens, page]
  );

  const [urls, setUrls] = useState<Record<number, string>>({});

  useEffect(() => {
    const items = Array.isArray(effectiveScreens) ? effectiveScreens : [];
    const currentPageItems = items.slice((page - 1) * pageSize, (page - 1) * pageSize + pageSize);
    let cancelled = false;

    async function load() {
      const entries: Record<number, string> = {};
      for (const s of currentPageItems) {
        try {
          const res = await apiFetch<{ url: string }>(`/screenshots/${s.id}/presign_view/`);
          if (res && typeof res === "object" && "url" in res) {
            entries[s.id] = (res as any).url;
          }
        } catch {}
      }
      if (!cancelled) {
        setUrls((prev) => ({ ...prev, ...entries }));
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [effectiveScreens, page, pageSize]);

  const openShot = openId != null ? effectiveScreens.find((s) => s.id === openId) : null;

  if (settings && (!settings.allowEmployeeScreenshots || settings.screenshotVisibility === "metrics_only")) {
    return (
      <Box>
        <Typography variant="h5" sx={{ fontWeight: 700, mb: 2 }}>
          My Screenshots
        </Typography>
        <Typography color="text.secondary">Screenshots are disabled by your company administrator.</Typography>
      </Box>
    );
  }

  return (
    <Box>
      <Typography variant="h5" sx={{ fontWeight: 700, mb: 2 }}>
        My Screenshots
      </Typography>

      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: {
            xs: "repeat(2, minmax(0, 1fr))",
            sm: "repeat(3, minmax(0, 1fr))",
            md: "repeat(4, minmax(0, 1fr))"
          },
          gap: 1.5
        }}
      >
        {pageItems.map((s) => (
          <Card key={s.id}>
            <CardActionArea onClick={() => setOpenId(s.id)}>
              <CardMedia component="img" height="120" image={urls[s.id] ?? ""} alt="Screenshot" />
              <CardContent sx={{ pb: 1 }}>
                <Typography sx={{ fontSize: 12 }}>
                  {new Date(s.captured_at).toLocaleTimeString()} {s.is_idle ? "(Idle)" : ""}
                </Typography>
              </CardContent>
            </CardActionArea>
          </Card>
        ))}
      </Box>

      <Box sx={{ display: "flex", justifyContent: "center", mt: 3 }}>
        <Pagination count={totalPages} page={page} onChange={(_, p) => setPage(p)} />
      </Box>

      <Dialog open={Boolean(openShot)} onClose={() => setOpenId(null)} maxWidth="md" fullWidth>
        <DialogTitle>Screenshot</DialogTitle>
        <DialogContent>
          {openShot ? <Box component="img" src={urls[openShot.id] ?? ""} alt="Screenshot" sx={{ width: "100%", display: "block" }} /> : null}
        </DialogContent>
      </Dialog>
    </Box>
  );
}
