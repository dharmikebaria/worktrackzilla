"use client";

import { Box, Grid, Paper, Typography, useTheme, Avatar, Dialog, DialogTitle, DialogContent, Button } from "@mui/material";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";
import {
  People as PeopleIcon,
  ScreenshotMonitor as ScreenshotIcon,
  Timer as TimerIcon,
  Assessment as AssessmentIcon,
  TrendingUp as TrendingUpIcon,
} from "@mui/icons-material";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend
} from "recharts";

const COLORS = ['#6366F1', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6'];

export default function AdminDashboard() {
  const theme = useTheme();
  const { data: dashboardStats } = useQuery({
    queryKey: ["adminDashboardStats"],
    queryFn: () => apiFetch<any>("/dashboard/stats/"),
    refetchInterval: 30000
  });

  const { data: recentScreenshotsData } = useQuery({
    queryKey: ["recentScreenshots"],
    queryFn: () => apiFetch<any>("/screenshots/?page_size=4"),
    refetchInterval: 30000
  });

  const recentScreenshots = useMemo(() => {
    const data = recentScreenshotsData;
    let items: any[] = [];
    if (Array.isArray(data)) items = data;
    else if (data?.results) items = data.results;
    else if (data?.data) items = data.data;
    
    return items.slice(0, 4);
  }, [recentScreenshotsData]);

  const [screenshotUrls, setScreenshotUrls] = useState<Record<number, string>>({});
  const [openId, setOpenId] = useState<number | null>(null);
  const openItem = openId ? recentScreenshots.find((s) => s.id === openId) : null;

  useEffect(() => {
    let cancelled = false;
    async function loadUrls() {
      const promises = recentScreenshots.map(async (s) => {
        try {
          if (screenshotUrls[s.id]) return null;
          const res = await apiFetch<{ url: string }>(`/screenshots/${s.id}/presign_view/`);
          return { id: s.id, url: (res as any).url };
        } catch { return null; }
      });
      
      const results = await Promise.all(promises);
      if (!cancelled) {
        const newUrls: Record<number, string> = {};
        results.forEach(r => {
          if (r) newUrls[r.id] = r.url;
        });
        if (Object.keys(newUrls).length > 0) {
          setScreenshotUrls(prev => ({ ...prev, ...newUrls }));
        }
      }
    }
    
    if (recentScreenshots.length > 0) {
      void loadUrls();
    }
    
    return () => { cancelled = true; };
  }, [recentScreenshots]);

  const stats = useMemo(() => {
    if (!dashboardStats?.stats) return [
      { label: "Active Users", value: "...", color: "#6366F1", icon: <PeopleIcon /> },
      { label: "Screenshots Today", value: "...", color: "#10B981", icon: <ScreenshotIcon /> },
      { label: "Hours Tracked", value: "...", color: "#F59E0B", icon: <TimerIcon /> },
      { label: "Productivity Score", value: "...", color: "#8B5CF6", icon: <AssessmentIcon /> },
    ];
    
    // Map icons back because they are not serializable from backend
    return dashboardStats.stats.map((s: any) => {
      let color = "#6366F1";
      let icon = <PeopleIcon />;
      
      if (s.icon === "screenshot") { color = "#10B981"; icon = <ScreenshotIcon />; }
      else if (s.icon === "timer") { color = "#F59E0B"; icon = <TimerIcon />; }
      else if (s.icon === "assessment") { color = "#8B5CF6"; icon = <AssessmentIcon />; }

      return { ...s, color, icon };
    });
  }, [dashboardStats]);

  const weeklyData = dashboardStats?.weeklyData || [];
  const productivityData = dashboardStats?.productivityData || [];

  return (
    <Box sx={{ pb: 4 }}>
      <Box sx={{ mb: 4, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 800, color: '#111827', mb: 1 }}>
            Dashboard Overview
          </Typography>
          <Typography variant="body1" color="text.secondary">
            Welcome back! Here's what's happening with your team today.
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, bgcolor: 'white', px: 2, py: 1, borderRadius: 2, boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }}>
           <Typography variant="body2" fontWeight={600} color="text.secondary">
              {new Date().toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
           </Typography>
        </Box>
      </Box>

      <Grid container spacing={3} sx={{ mb: 4 }}>
        {stats.map((stat) => (
          <Grid item xs={12} sm={6} md={3} key={stat.label}>
            <Paper
              elevation={0}
              sx={{
                p: 3,
                height: "100%",
                borderRadius: 4,
                bgcolor: 'white',
                border: '1px solid #E5E7EB',
                boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05), 0 2px 4px -1px rgba(0, 0, 0, 0.03)',
                transition: 'transform 0.2s, box-shadow 0.2s',
                '&:hover': {
                  transform: 'translateY(-4px)',
                  boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)',
                }
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', mb: 2 }}>
                <Avatar sx={{ bgcolor: `${stat.color}15`, color: stat.color, width: 48, height: 48 }}>
                  {stat.icon}
                </Avatar>
                {/* Optional trend indicator if available later */}
                {/* <Box sx={{ display: 'flex', alignItems: 'center', color: '#10B981', bgcolor: '#ECFDF5', px: 1, py: 0.5, borderRadius: 1 }}>
                  <TrendingUpIcon sx={{ fontSize: 16, mr: 0.5 }} />
                  <Typography variant="caption" fontWeight={700}>+12%</Typography>
                </Box> */}
              </Box>
              
              <Box>
                <Typography variant="h4" fontWeight={800} sx={{ color: '#111827', mb: 0.5 }}>
                  {stat.value}
                </Typography>
                <Typography variant="body2" sx={{ color: '#6B7280', fontWeight: 500 }}>
                  {stat.label}
                </Typography>
              </Box>
            </Paper>
          </Grid>
        ))}
      </Grid>

      {/* Live Activity Section */}
      <Box sx={{ mb: 4 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
          <Typography variant="h6" sx={{ fontWeight: 700, color: '#111827' }}>
            Live Activity
          </Typography>
          <Typography variant="body2" sx={{ color: '#6366F1', fontWeight: 600, cursor: 'pointer' }} component="a" href="/admin/screenshots">
            View All
          </Typography>
        </Box>
        <Grid container spacing={3}>
          {recentScreenshots.length > 0 ? (
            recentScreenshots.map((s) => (
              <Grid item xs={12} sm={6} md={3} key={s.id}>
                <Paper
                  elevation={0}
                  onClick={() => setOpenId(s.id)}
                  sx={{
                    cursor: 'pointer',
                    overflow: 'hidden',
                    borderRadius: 3,
                    border: '1px solid #E5E7EB',
                    bgcolor: 'white',
                    transition: 'all 0.2s',
                    '&:hover': { 
                      transform: 'translateY(-4px)', 
                      boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1)' 
                    }
                  }}
                >
                  <Box sx={{ height: 160, bgcolor: '#F3F4F6', position: 'relative', borderBottom: '1px solid #F3F4F6' }}>
                    {screenshotUrls[s.id] ? (
                      <img
                        src={screenshotUrls[s.id]}
                        alt={`Screenshot ${s.id}`}
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    ) : (
                      <Box sx={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#9CA3AF', flexDirection: 'column', gap: 1 }}>
                        <ScreenshotIcon sx={{ fontSize: 40, opacity: 0.5 }} />
                        <Typography variant="caption">Loading...</Typography>
                      </Box>
                    )}
                    <Box sx={{ position: 'absolute', bottom: 8, right: 8, bgcolor: 'rgba(0,0,0,0.6)', color: 'white', px: 1, borderRadius: 1 }}>
                       <Typography variant="caption" fontWeight={600}>{new Date(s.captured_at).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</Typography>
                    </Box>
                  </Box>
                  <Box sx={{ p: 2 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                      <Avatar sx={{ width: 24, height: 24, fontSize: 12, bgcolor: '#6366F1' }}>{s.employee_id}</Avatar>
                      <Typography variant="subtitle2" fontWeight={700} sx={{ color: '#111827' }}>User {s.employee_id}</Typography>
                    </Box>
                    <Typography variant="body2" sx={{ color: '#6B7280', fontSize: '0.75rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {s.window_title || s.app_name || "Unknown App"}
                    </Typography>
                  </Box>
                </Paper>
              </Grid>
            ))
          ) : (
             <Grid item xs={12}>
                <Paper sx={{ p: 4, textAlign: 'center', bgcolor: '#F9FAFB', border: '1px dashed #E5E7EB', borderRadius: 3 }} elevation={0}>
                   <Typography color="text.secondary">No recent activity detected.</Typography>
                </Paper>
             </Grid>
          )}
        </Grid>
      </Box>

      <Grid container spacing={3}>
        <Grid item xs={12} md={8}>
          <Paper 
            elevation={0}
            sx={{ 
              p: 3, 
              height: 450, 
              borderRadius: 4,
              border: '1px solid #E5E7EB',
              boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05)'
            }}
          >
            <Box sx={{ mb: 3, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <Typography variant="h6" sx={{ fontWeight: 700, color: '#111827' }}>
                Weekly Activity
              </Typography>
              {/* Could add a dropdown for time range here */}
            </Box>
            
            <ResponsiveContainer width="100%" height="85%">
              <BarChart data={weeklyData} barSize={40}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
                <XAxis 
                  dataKey="name" 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{ fill: '#6B7280', fontSize: 12 }} 
                  dy={10}
                />
                <YAxis 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{ fill: '#6B7280', fontSize: 12 }} 
                />
                <Tooltip 
                  cursor={{ fill: '#F3F4F6' }}
                  contentStyle={{ 
                    borderRadius: 8, 
                    border: "none", 
                    boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.1)",
                    padding: '12px'
                  }}
                />
                <Bar 
                  dataKey="hours" 
                  fill="#6366F1" 
                  radius={[6, 6, 0, 0]} 
                  animationDuration={1500}
                />
              </BarChart>
            </ResponsiveContainer>
          </Paper>
        </Grid>

        <Grid item xs={12} md={4}>
          <Paper 
            elevation={0}
            sx={{ 
              p: 3, 
              height: 450, 
              borderRadius: 4,
              border: '1px solid #E5E7EB',
              boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05)'
            }}
          >
            <Typography variant="h6" sx={{ mb: 3, fontWeight: 700, color: '#111827' }}>
              Productivity Score
            </Typography>
            <Box sx={{ height: '85%', position: 'relative' }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={productivityData}
                    cx="50%"
                    cy="50%"
                    innerRadius={80}
                    outerRadius={120}
                    paddingAngle={5}
                    dataKey="value"
                    cornerRadius={5}
                  >
                    {productivityData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} strokeWidth={0} />
                    ))}
                  </Pie>
                  <Tooltip 
                    contentStyle={{ borderRadius: 8, border: "none", boxShadow: "0 4px 6px rgba(0,0,0,0.1)" }}
                  />
                  <Legend 
                    verticalAlign="bottom" 
                    height={36} 
                    iconType="circle"
                    formatter={(value) => <span style={{ color: '#374151', fontWeight: 500 }}>{value}</span>}
                  />
                </PieChart>
              </ResponsiveContainer>
              {/* Central Text for Pie Chart */}
              <Box sx={{ 
                position: 'absolute', 
                top: '50%', 
                left: '50%', 
                transform: 'translate(-50%, -60%)',
                textAlign: 'center'
              }}>
                <Typography variant="h4" fontWeight={800} color="#111827">
                  {dashboardStats?.stats?.[3]?.value || "0%"}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Avg Score
                </Typography>
              </Box>
            </Box>
          </Paper>
        </Grid>
      </Grid>

      <Dialog open={Boolean(openItem)} onClose={() => setOpenId(null)} maxWidth="sm" fullWidth>
        <DialogTitle>Screenshot Detail</DialogTitle>
        <DialogContent>
          {openItem ? (
            <Box sx={{ display: "grid", gap: 2 }}>
              <Box sx={{ display: "grid", gap: 1 }}>
                <Typography sx={{ fontWeight: 700 }}>{`User ${openItem.employee_id}`}</Typography>
                <Typography sx={{ fontSize: 12, color: "text.secondary" }}>
                  {new Date(openItem.captured_at).toLocaleDateString()}
                </Typography>
              </Box>

              <Box sx={{ border: "1px solid #E0E6ED", borderRadius: 1, overflow: "hidden" }}>
                <Box 
                  component="img" 
                  src={screenshotUrls[openItem.id] ?? ""} 
                  alt="Screenshot" 
                  sx={{ width: "100%", display: "block" }} 
                />
              </Box>

              <Box sx={{ display: "grid", gap: 0.75 }}>
                <Box sx={{ display: "flex", justifyContent: "space-between", p: 1, bgcolor: "#fff", borderRadius: 1, border: "1px solid #E0E6ED" }}>
                  <Typography sx={{ fontSize: 13 }}>
                    {new Date(openItem.captured_at).toLocaleTimeString()}
                  </Typography>
                  <Button
                    variant="outlined"
                    component="a"
                    href={screenshotUrls[openItem.id] ?? ""}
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
