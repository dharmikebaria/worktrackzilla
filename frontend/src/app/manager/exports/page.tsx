"use client";

import { useState } from "react";
import { Box, Button, Stack, TextField, Typography } from "@mui/material";
import { API_BASE_URL } from "@/lib/api";

export default function ManagerExportsPage() {
  const [start, setStart] = useState("2022-02-04");
  const [end, setEnd] = useState("2022-02-04");
  const [format, setFormat] = useState<"csv" | "excel" | "pdf">("csv");

  function triggerExport(fmt: "csv" | "excel" | "pdf") {
    const url = `${API_BASE_URL}/exports/team/?start=${encodeURIComponent(start)}&end=${encodeURIComponent(
      end
    )}&format=${encodeURIComponent(fmt)}`;
    window.open(url, "_blank");
  }

  return (
    <Box>
      <Typography variant="h5" sx={{ fontWeight: 700, mb: 2 }}>
        Exports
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
      </Stack>

      <Box sx={{ display: "flex", gap: 2 }}>
        <Button
          variant="contained"
          sx={{ bgcolor: "#000", color: "#fff", "&:hover": { bgcolor: "#000" } }}
          onClick={() => {
            setFormat("csv");
            triggerExport("csv");
          }}
        >
          Export CSV
        </Button>
        <Button
          variant="contained"
          sx={{ bgcolor: "#000", color: "#fff", "&:hover": { bgcolor: "#000" } }}
          onClick={() => {
            setFormat("excel");
            triggerExport("excel");
          }}
        >
          Export Excel
        </Button>
        <Button
          variant="contained"
          sx={{ bgcolor: "#000", color: "#fff", "&:hover": { bgcolor: "#000" } }}
          onClick={() => {
            setFormat("pdf");
            triggerExport("pdf");
          }}
        >
          Export PDF
        </Button>
      </Box>
    </Box>
  );
}

