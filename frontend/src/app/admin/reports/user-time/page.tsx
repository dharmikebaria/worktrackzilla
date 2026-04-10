"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";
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
  Typography
} from "@mui/material";
import {
  ColumnDef,
  SortingState,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable
} from "@tanstack/react-table";

type Row = {
  id: number;
  userName: string;
  clockIn: string;
  clockOut: string;
  department: string;
  totalScreens: number;
  similarScreens: number;
  screenMatchPct: number;
  idleMinutes: number;
};

type ApiRow = {
  id: number;
  userName: string;
  clockIn: string;
  clockOut: string;
  department: string;
  totalScreens: number;
  similarScreens: number;
  screenMatchPct: number;
  idleSeconds: number;
};

function fmtIdle(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}h ${m}m`;
}

export default function AdminUserTimeReportsPage() {
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [activeDate, setActiveDate] = useState(new Date().toISOString().slice(0, 10));
  const [search, setSearch] = useState("");
  const [sorting, setSorting] = useState<SortingState>([]);

  const { data: apiData } = useQuery<{ date: string; rows: ApiRow[] }>({
    queryKey: ["adminUserTime", activeDate],
    queryFn: () => apiFetch<{ date: string; rows: ApiRow[] }>(`/reports/user-time/?date=${encodeURIComponent(activeDate)}`),
    refetchInterval: 10000
  });

  const data = useMemo<Row[]>(() => {
    const rows = apiData?.rows ?? [];
    const toAmPm = (val: string) => {
      if (!val) return "";
      const [hhStr, mmStr] = val.split(":");
      const hh = Number(hhStr);
      const mm = Number(mmStr);
      const ampm = hh >= 12 ? "PM" : "AM";
      const hour = hh % 12 === 0 ? 12 : hh % 12;
      return `${String(hour).padStart(2, "0")}:${String(mm).padStart(2, "0")} ${ampm}`;
    };
    return rows.map((r) => ({
      id: r.id,
      userName: r.userName,
      clockIn: toAmPm(r.clockIn),
      clockOut: toAmPm(r.clockOut),
      department: r.department,
      totalScreens: r.totalScreens,
      similarScreens: r.similarScreens,
      screenMatchPct: r.screenMatchPct,
      idleMinutes: Math.floor((r.idleSeconds || 0) / 60)
    }));
  }, [apiData]);

  const columns = useMemo<ColumnDef<Row>[]>(
    () => [
      { header: "ID", accessorKey: "id" },
      { header: "User Name", accessorKey: "userName" },
      { header: "Clock In", accessorKey: "clockIn" },
      { header: "Clock Out", accessorKey: "clockOut" },
      { header: "Department", accessorKey: "department" },
      { header: "Total Screens", accessorKey: "totalScreens" },
      { header: "No. of Similar Screens", accessorKey: "similarScreens" },
      {
        header: "Screen Match %",
        accessorKey: "screenMatchPct",
        cell: (ctx) => `${Number(ctx.getValue<number>()).toFixed(2)}%`
      },
      {
        header: "Idle Time",
        accessorKey: "idleMinutes",
        cell: (ctx) => {
          const minutes = Number(ctx.getValue<number>());
          const highIdle = minutes >= 120;
          return (
            <Typography sx={{ fontWeight: 700, color: highIdle ? "#F39C12" : "#27AE60" }}>
              {fmtIdle(minutes)}
            </Typography>
          );
        }
      }
    ],
    []
  );

  const table = useReactTable({
    data,
    columns,
    state: {
      sorting,
      globalFilter: search
    },
    onSortingChange: setSorting,
    onGlobalFilterChange: setSearch,
    globalFilterFn: "includesString",
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel()
  });

  const pageIndex = table.getState().pagination.pageIndex;
  const pageSize = table.getState().pagination.pageSize;
  const filteredCount = table.getFilteredRowModel().rows.length;
  const defaultCell = (ctx: any) => String(ctx.getValue?.() ?? "");

  function onSubmit() {
    setActiveDate(date);
    table.setPageIndex(0);
  }

  return (
    <Box>
      <Typography variant="h5" sx={{ fontWeight: 700, mb: 2 }}>
        ⊞ User Time Reports
      </Typography>

      <Stack direction={{ xs: "column", md: "row" }} spacing={2} sx={{ mb: 2, alignItems: { md: "center" } }}>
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
        <TextField
          label="Search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          sx={{ width: { xs: "100%", md: 320 } }}
        />
      </Stack>

      <TableContainer component={Paper}>
        <Table size="small">
          <TableHead>
            {table.getHeaderGroups().map((hg) => (
              <TableRow key={hg.id}>
                {hg.headers.map((header) => {
                  const canSort = header.column.getCanSort();
                  const sortDir = header.column.getIsSorted();
                  return (
                    <TableCell
                      key={header.id}
                      onClick={canSort ? header.column.getToggleSortingHandler() : undefined}
                      sx={{
                        fontWeight: 700,
                        cursor: canSort ? "pointer" : "default",
                        userSelect: "none",
                        whiteSpace: "nowrap"
                      }}
                    >
                      <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        {sortDir === "asc" ? <span>▲</span> : sortDir === "desc" ? <span>▼</span> : null}
                      </Box>
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableHead>
          <TableBody>
            {table.getRowModel().rows.map((row) => (
              <TableRow key={row.id} hover sx={{ "&:hover": { bgcolor: "rgba(51, 102, 204, 0.06)" } }}>
                {row.getVisibleCells().map((cell) => (
                  <TableCell key={cell.id} sx={{ whiteSpace: "nowrap" }}>
                    {flexRender(cell.column.columnDef.cell ?? defaultCell, cell.getContext())}
                  </TableCell>
                ))}
              </TableRow>
            ))}
            {table.getRowModel().rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={columns.length}>
                  <Typography sx={{ py: 3, textAlign: "center", color: "text.secondary" }}>No results</Typography>
                </TableCell>
              </TableRow>
            ) : null}
          </TableBody>
        </Table>

        <TablePagination
          component="div"
          count={filteredCount}
          page={pageIndex}
          onPageChange={(_, p) => table.setPageIndex(p)}
          rowsPerPage={pageSize}
          onRowsPerPageChange={(e) => table.setPageSize(Number(e.target.value))}
          rowsPerPageOptions={[5, 10, 25]}
        />
      </TableContainer>
    </Box>
  );
}
