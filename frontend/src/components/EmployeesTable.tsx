"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { ColumnDef, getCoreRowModel, useReactTable } from "@tanstack/react-table";
import { Paper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from "@mui/material";
import { apiFetch } from "@/lib/api";

type EmployeeRow = {
  id: number;
  role: string;
  user: { id: number; email: string };
  department_id: number | null;
  manager_id: number | null;
};

export default function EmployeesTable() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["employees"],
    queryFn: () => apiFetch<EmployeeRow[]>("/employees/")
  });

  const columns = useMemo<ColumnDef<EmployeeRow>[]>(
    () => [
      { header: "Email", accessorFn: (row) => row.user.email },
      { header: "Role", accessorKey: "role" },
      { header: "Department", accessorKey: "department_id" },
      { header: "Manager", accessorKey: "manager_id" }
    ],
    []
  );

  const table = useReactTable({
    data: data ?? [],
    columns,
    getCoreRowModel: getCoreRowModel()
  });

  if (isLoading) return <Typography>Loading...</Typography>;
  if (error) return <Typography color="error">Failed to load employees</Typography>;

  return (
    <TableContainer component={Paper}>
      <Table size="small">
        <TableHead>
          {table.getHeaderGroups().map((hg) => (
            <TableRow key={hg.id}>
              {hg.headers.map((h) => (
                <TableCell key={h.id}>{h.isPlaceholder ? null : String(h.column.columnDef.header)}</TableCell>
              ))}
            </TableRow>
          ))}
        </TableHead>
        <TableBody>
          {table.getRowModel().rows.map((row) => (
            <TableRow key={row.id}>
              {row.getVisibleCells().map((cell) => (
                <TableCell key={cell.id}>{String(cell.getValue() ?? "")}</TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

