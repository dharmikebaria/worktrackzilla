"use client";

import { useEffect, useMemo, useState } from "react";
import { Box, Button, Card, CardContent, Grid, Snackbar, Typography, Paper, Avatar, Chip } from "@mui/material";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";
import {
  AccessTime as AccessTimeIcon,
  Timer as TimerIcon,
  PauseCircleFilled as PauseCircleIcon,
  PlayCircleFilled as PlayCircleIcon,
  WorkHistory as WorkHistoryIcon,
  Schedule as ScheduleIcon
} from "@mui/icons-material";

type ActiveSessionResponse = {
  active: boolean;
  session: {
    id: number;
    clock_in: string;
    clock_out: string | null;
    active_seconds: number;
    idle_seconds: number;
  } | null;
};

type StatusResponse = {
  status: string;
  idleSeconds: number;
};

export default function MyDayPage() {
  const queryClient = useQueryClient();
  const { data: sessionData } = useQuery<ActiveSessionResponse>({
    queryKey: ["activeSession"],
    queryFn: () => apiFetch<ActiveSessionResponse>("/app/active-session/")
  });

  const { data: statusData } = useQuery<StatusResponse>({
    queryKey: ["status"],
    queryFn: () => apiFetch<StatusResponse>("/app/status/"),
    refetchInterval: 30_000
  });

  const clockInMutation = useMutation({
    mutationFn: () => apiFetch("/timelogs/clock_in/", { method: "POST" }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["activeSession"] });
      const t = new Date();
      setToast({ open: true, message: `Clocked in at ${t.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` });
    }
  });
  const clockOutMutation = useMutation({
    mutationFn: () => apiFetch("/timelogs/clock_out/", { method: "POST" }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["activeSession"] });
      const t = new Date();
      setToast({ open: true, message: `Clocked out at ${t.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` });
    }
  });

  const active = sessionData?.active && sessionData.session != null;
  const session = sessionData?.session ?? null;

  const [now, setNow] = useState<Date>(() => new Date());
  const [toast, setToast] = useState<{ open: boolean; message: string }>({ open: false, message: "" });
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const currentDurationSeconds = useMemo(() => {
    if (!session || !active) return 0;
    const start = new Date(session.clock_in).getTime();
    return Math.max(0, Math.floor((now.getTime() - start) / 1000));
  }, [session, active, now]);

  function formatSeconds(sec: number) {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return `${h}h ${m}m ${s}s`;
  }

  return (
    <Box sx={{ pb: 4 }}>
      <Box sx={{ mb: 4, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 800, color: '#111827', mb: 1 }}>
            My Day
          </Typography>
          <Typography variant="body1" color="text.secondary">
            Track your work sessions and manage your time efficiently.
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, bgcolor: 'white', px: 2, py: 1, borderRadius: 2, boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }}>
           <Typography variant="body2" fontWeight={600} color="text.secondary">
              {new Date().toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
           </Typography>
        </Box>
      </Box>

      <Grid container spacing={3}>
        {/* Session Control Card */}
        <Grid item xs={12} md={4}>
          <Paper
            elevation={0}
            sx={{
              p: 3,
              height: "100%",
              borderRadius: 4,
              bgcolor: 'white',
              border: '1px solid #E5E7EB',
              boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05)',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between'
            }}
          >
            <Box>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 3 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                   <Avatar sx={{ bgcolor: active ? '#10B98115' : '#F3F4F6', color: active ? '#10B981' : '#6B7280', width: 48, height: 48 }}>
                      <WorkHistoryIcon />
                   </Avatar>
                   <Box>
                     <Typography variant="h6" fontWeight={700} color="#111827">
                       Current Session
                     </Typography>
                     <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: active ? '#10B981' : '#9CA3AF' }} />
                        <Typography variant="body2" color="text.secondary">
                           {statusData?.status ?? (active ? "Working" : "Idle")}
                        </Typography>
                     </Box>
                   </Box>
                </Box>
              </Box>

              <Box sx={{ mb: 4 }}>
                 <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
                   Session Duration
                 </Typography>
                 <Typography variant="h3" fontWeight={800} sx={{ color: '#111827', fontFamily: 'monospace' }}>
                   {formatSeconds(currentDurationSeconds)}
                 </Typography>
                 <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                   Started at: {session?.clock_in ? new Date(session.clock_in).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}) : "-"}
                 </Typography>
              </Box>
            </Box>

            <Box sx={{ display: "grid", gap: 2 }}>
              {!active ? (
                <Button
                  variant="contained"
                  size="large"
                  disabled={clockInMutation.isPending}
                  onClick={() => clockInMutation.mutate()}
                  startIcon={<PlayCircleIcon />}
                  sx={{ 
                    bgcolor: "#10B981", 
                    "&:hover": { bgcolor: "#059669" },
                    py: 1.5,
                    borderRadius: 2,
                    fontSize: '1rem',
                    fontWeight: 600,
                    textTransform: 'none',
                    boxShadow: '0 4px 6px -1px rgba(16, 185, 129, 0.4)'
                  }}
                >
                  {clockInMutation.isPending ? "Starting..." : "Start Work Session"}
                </Button>
              ) : (
                <Button
                  variant="contained"
                  size="large"
                  disabled={clockOutMutation.isPending}
                  onClick={() => clockOutMutation.mutate()}
                  startIcon={<PauseCircleIcon />}
                  sx={{ 
                    bgcolor: "#EF4444", 
                    "&:hover": { bgcolor: "#DC2626" },
                    py: 1.5,
                    borderRadius: 2,
                    fontSize: '1rem',
                    fontWeight: 600,
                    textTransform: 'none',
                    boxShadow: '0 4px 6px -1px rgba(239, 68, 68, 0.4)'
                  }}
                >
                  {clockOutMutation.isPending ? "Stopping..." : "End Session"}
                </Button>
              )}
            </Box>
          </Paper>
        </Grid>

        {/* Active Time Card */}
        <Grid item xs={12} sm={6} md={4}>
          <Paper
             elevation={0}
             sx={{
               p: 3,
               height: "100%",
               borderRadius: 4,
               bgcolor: 'white',
               border: '1px solid #E5E7EB',
               boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05)',
               transition: 'transform 0.2s',
               '&:hover': { transform: 'translateY(-4px)' }
             }}
           >
             <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', mb: 3 }}>
                <Avatar sx={{ bgcolor: '#6366F115', color: '#6366F1', width: 48, height: 48 }}>
                   <TimerIcon />
                </Avatar>
                <Chip label="Today" size="small" sx={{ bgcolor: '#F3F4F6', fontWeight: 600 }} />
             </Box>
             
             <Box>
               <Typography variant="h4" fontWeight={800} sx={{ color: '#111827', mb: 0.5 }}>
                 {session ? formatSeconds(session.active_seconds + (active ? currentDurationSeconds : 0)) : "0h 0m 0s"}
               </Typography>
               <Typography variant="body2" sx={{ color: '#6B7280', fontWeight: 500 }}>
                 Total Active Time
               </Typography>
             </Box>
          </Paper>
        </Grid>

        {/* Idle Time Card */}
        <Grid item xs={12} sm={6} md={4}>
          <Paper
             elevation={0}
             sx={{
               p: 3,
               height: "100%",
               borderRadius: 4,
               bgcolor: 'white',
               border: '1px solid #E5E7EB',
               boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05)',
               transition: 'transform 0.2s',
               '&:hover': { transform: 'translateY(-4px)' }
             }}
           >
             <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', mb: 3 }}>
                <Avatar sx={{ bgcolor: '#F59E0B15', color: '#F59E0B', width: 48, height: 48 }}>
                   <ScheduleIcon />
                </Avatar>
                <Chip label="Today" size="small" sx={{ bgcolor: '#F3F4F6', fontWeight: 600 }} />
             </Box>
             
             <Box>
               <Typography variant="h4" fontWeight={800} sx={{ color: '#111827', mb: 0.5 }}>
                 {session ? formatSeconds(session.idle_seconds) : "0h 0m 0s"}
               </Typography>
               <Typography variant="body2" sx={{ color: '#6B7280', fontWeight: 500 }}>
                 Total Idle Time
               </Typography>
             </Box>
          </Paper>
        </Grid>
      </Grid>
      <Snackbar
        open={toast.open}
        message={toast.message}
        autoHideDuration={3000}
        onClose={() => setToast({ open: false, message: "" })}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      />
    </Box>
  );
}
