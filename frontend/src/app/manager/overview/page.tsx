"use client";

import { useMemo, useState } from "react";
import { Box, Button, Card, CardContent, Grid, Stack, TextField, Typography } from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Bar, BarChart } from "recharts";
import { apiFetch } from "@/lib/api";

type OverviewResponse = {
  start: string;
  end: string;
  employees: {
    employeeId: number;
    name: string;
    activeHours: number;
    idleHours: number;
    screenshotCount: number;
    totalHours: number;
    idleSeconds: number;
  }[];
  topIdle: { name: string; idleHours: number; totalHours: number }[];
};

export default function ManagerOverviewPage() {
  const [start, setStart] = useState<string>(new Date().toISOString().slice(0, 10));
  const [end, setEnd] = useState<string>(new Date().toISOString().slice(0, 10));
  const [submitted, setSubmitted] = useState({ 
    start: new Date().toISOString().slice(0, 10), 
    end: new Date().toISOString().slice(0, 10) 
  });

  const { data, isLoading, refetch } = useQuery<OverviewResponse>({
    queryKey: ["managerOverview", submitted],
    queryFn: () =>
      apiFetch<OverviewResponse>(
        `/manager/overview/?start=${encodeURIComponent(submitted.start)}&end=${encodeURIComponent(submitted.end)}`
      )
  });

  const totalHoursPerEmployee = data?.employees ?? [];

  const idleVsActiveData = useMemo(
    () =>
      (data?.employees ?? []).map((e) => ({
        name: e.name,
        Active: e.activeHours,
        Idle: e.idleHours
      })),
    [data]
  );

  const topIdleUsers = data?.topIdle ?? [];

  function onSubmit() {
    setSubmitted({ start, end });
    void refetch();
  }

  return (
    <Box>
      <Typography variant="h5" sx={{ fontWeight: 700, mb: 2 }}>
        Team Overview
      </Typography>

      <Stack direction={{ xs: "column", md: "row" }} spacing={2} sx={{ mb: 3 }}>
        <TextField
          label="Start date"
          type="date"
          value={start}
          onChange={(e) => setStart(e.target.value)}
          InputLabelProps={{ shrink: true }}
          sx={{ width: 200 }}
        />
        <TextField
          label="End date"
          type="date"
          value={end}
          onChange={(e) => setEnd(e.target.value)}
          InputLabelProps={{ shrink: true }}
          sx={{ width: 200 }}
        />
        <Button
          variant="contained"
          onClick={onSubmit}
          sx={{ bgcolor: "#000", color: "#fff", "&:hover": { bgcolor: "#000" } }}
        >
          Apply
        </Button>
      </Stack>

      <Grid container spacing={2}>
        <Grid item xs={12} md={4}>
          <Card>
            <CardContent>
              <Typography variant="subtitle2" sx={{ mb: 1 }}>
                Total hours per employee
              </Typography>
              {isLoading ? (
                <Typography variant="body2">Loading...</Typography>
              ) : (
                <Stack spacing={1}>
                  {totalHoursPerEmployee.map((e) => (
                    <Box key={e.employeeId} sx={{ display: "flex", justifyContent: "space-between" }}>
                      <Typography variant="body2">{e.name}</Typography>
                      <Typography variant="body2">{e.totalHours.toFixed(2)} h</Typography>
                    </Box>
                  ))}
                  {totalHoursPerEmployee.length === 0 ? (
                    <Typography variant="body2" color="text.secondary">
                      No data
                    </Typography>
                  ) : null}
                </Stack>
              )}
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={4}>
          <Card sx={{ height: "100%" }}>
            <CardContent sx={{ height: "100%" }}>
              <Typography variant="subtitle2" sx={{ mb: 1 }}>
                Idle vs Active
              </Typography>
              <Box sx={{ height: 220 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={idleVsActiveData}>
                    <XAxis dataKey="name" />
                    <YAxis />
                    <Tooltip />
                    <Bar dataKey="Active" fill="#27AE60" stackId="time" />
                    <Bar dataKey="Idle" fill="#F39C12" stackId="time" />
                  </BarChart>
                </ResponsiveContainer>
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={4}>
          <Card sx={{ height: "100%" }}>
            <CardContent sx={{ height: "100%" }}>
              <Typography variant="subtitle2" sx={{ mb: 1 }}>
                Top idle users
              </Typography>
              <Box sx={{ height: 220 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={topIdleUsers}>
                    <XAxis dataKey="name" />
                    <YAxis />
                    <Tooltip />
                    <Line type="monotone" dataKey="idleHours" stroke="#F39C12" />
                  </LineChart>
                </ResponsiveContainer>
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12}>
          <Card>
            <CardContent>
              <Typography variant="subtitle2" sx={{ mb: 1 }}>
                Screenshot count
              </Typography>
              <Stack spacing={1}>
                {(data?.employees ?? []).map((e) => (
                  <Box key={e.employeeId} sx={{ display: "flex", justifyContent: "space-between" }}>
                    <Typography variant="body2">{e.name}</Typography>
                    <Typography variant="body2">{e.screenshotCount}</Typography>
                  </Box>
                ))}
                {(data?.employees ?? []).length === 0 ? (
                  <Typography variant="body2" color="text.secondary">
                    No data
                  </Typography>
                ) : null}
              </Stack>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
}

