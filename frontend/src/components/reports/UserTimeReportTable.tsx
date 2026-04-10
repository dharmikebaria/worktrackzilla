"use client";

import { useMemo, useState } from "react";
import {
  Box,
  Paper,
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

export type UserTimeRow = {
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

function fmtIdle(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}h ${m}m`;
}

export default function UserTimeReportTable({ rows }: { rows: UserTimeRow[] }) {
  const [search, setSearch] = useState("");
  const [sorting, setSorting] = useState<SortingState>([]);

  const columns = useMemo<ColumnDef<UserTimeRow>[]>(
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
        accessorKey: "idleSeconds",
        cell: (ctx) => {
          const seconds = Number(ctx.getValue<number>());
          const highIdle = seconds >= 2 * 60 * 60;
          return (
            <Typography sx={{ fontWeight: 700, color: highIdle ? "#F39C12" : "#27AE60" }}>
              {fmtIdle(seconds)}
            </Typography>
          );
        }
      }
    ],
    []
  );

  const table = useReactTable({
    data: rows,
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

  return (
    <Box>
      <TextField
        label="Search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        sx={{ width: { xs: "100%", md: 320 }, mb: 2 }}
      />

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

