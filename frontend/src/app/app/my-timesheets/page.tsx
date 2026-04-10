"use client";

import { useMemo, useState } from "react";
import {
  Box,
  Button,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography
} from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import { ColumnDef, flexRender, getCoreRowModel, getPaginationRowModel, useReactTable } from "@tanstack/react-table";
import { apiFetch, API_BASE_URL } from "@/lib/api";

type TimeLogRow = {
  id: number;
  clock_in: string;
  clock_out: string | null;
  active_seconds: number;
  idle_seconds: number;
};

function formatSeconds(sec: number) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return `${h}h ${m}m`;
}

export default function MyTimesheetsPage() {
  const [view, setView] = useState<"day" | "week" | "month">("day");
  const [start, setStart] = useState("2022-02-04");
  const [end, setEnd] = useState("2022-02-04");

  const { data } = useQuery<TimeLogRow[]>({
    queryKey: ["myTimesheets", view, start, end],
    queryFn: () =>
      apiFetch<TimeLogRow[]>(`/timelogs/?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`)
  });

  const columns = useMemo<ColumnDef<TimeLogRow>[]>(
    () => [
      { header: "Clock In", accessorKey: "clock_in" },
      { header: "Clock Out", accessorKey: "clock_out" },
      {
        header: "Active",
        accessorKey: "active_seconds",
        cell: (ctx) => formatSeconds(Number(ctx.getValue<number>()))
      },
      {
        header: "Idle",
        accessorKey: "idle_seconds",
        cell: (ctx) => formatSeconds(Number(ctx.getValue<number>()))
      }
    ],
    []
  );

  const table = useReactTable({
    data: data ?? [],
    columns,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel()
  });

  function exportPersonal(format: "csv" | "excel" | "pdf") {
    const url = `${API_BASE_URL}/exports/my/?start=${encodeURIComponent(start)}&end=${encodeURIComponent(
      end
    )}&format=${encodeURIComponent(format)}`;
    window.open(url, "_blank");
  }

  return (
    <Box>
      <Typography variant="h5" sx={{ fontWeight: 700, mb: 2 }}>
        My Timesheets
      </Typography>

      <Stack spacing={2} sx={{ mb: 2 }}>
        <ToggleButtonGroup
          value={view}
          exclusive
          onChange={(_, val) => val && setView(val)}
          size="small"
        >
          <ToggleButton value="day">Day</ToggleButton>
          <ToggleButton value="week">Week</ToggleButton>
          <ToggleButton value="month">Month</ToggleButton>
        </ToggleButtonGroup>

        <Stack direction={{ xs: "column", md: "row" }} spacing={2}>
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
      </Stack>

      <TableContainer component={Paper} sx={{ mb: 2 }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              {table.getHeaderGroups().map((hg) =>
                hg.headers.map((header) => (
                  <TableCell key={header.id}>
                    {flexRender(header.column.columnDef.header, header.getContext())}
                  </TableCell>
                ))
              )}
            </TableRow>
          </TableHead>
          <TableBody>
            {table.getRowModel().rows.map((row) => (
              <TableRow key={row.id} hover>
                {row.getVisibleCells().map((cell) => (
                  <TableCell key={cell.id}>
                    {cell.column.columnDef.cell
                      ? flexRender(cell.column.columnDef.cell, cell.getContext())
                      : String(cell.getValue() ?? "")}
                  </TableCell>
                ))}
              </TableRow>
            ))}
            {table.getRowModel().rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={columns.length}>
                  <Typography sx={{ py: 2, textAlign: "center" }} color="text.secondary">
                    No logs
                  </Typography>
                </TableCell>
              </TableRow>
            ) : null}
          </TableBody>
        </Table>
        <TablePagination
          component="div"
          count={table.getRowModel().rows.length}
          page={table.getState().pagination.pageIndex}
          onPageChange={(_, p) => table.setPageIndex(p)}
          rowsPerPage={table.getState().pagination.pageSize}
          onRowsPerPageChange={(e) => table.setPageSize(Number(e.target.value))}
          rowsPerPageOptions={[5, 10, 25]}
        />
      </TableContainer>

      <Box sx={{ display: "flex", gap: 2 }}>
        <Button
          variant="contained"
          sx={{ bgcolor: "#000", color: "#fff", "&:hover": { bgcolor: "#000" } }}
          onClick={() => exportPersonal("csv")}
        >
          Export CSV
        </Button>
        <Button
          variant="contained"
          sx={{ bgcolor: "#000", color: "#fff", "&:hover": { bgcolor: "#000" } }}
          onClick={() => exportPersonal("excel")}
        >
          Export Excel
        </Button>
        <Button
          variant="contained"
          sx={{ bgcolor: "#000", color: "#fff", "&:hover": { bgcolor: "#000" } }}
          onClick={() => exportPersonal("pdf")}
        >
          Export PDF
        </Button>
      </Box>
    </Box>
  );
}
