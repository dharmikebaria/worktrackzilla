"use client";

import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Typography,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Button,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Switch,
  FormControlLabel,
  Box,
  Pagination,
  Stack,
  Chip,
  InputAdornment,
  Alert,
  Snackbar,
  Checkbox,
  FormHelperText,
} from "@mui/material";
import {
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  Search as SearchIcon,
  Email as EmailIcon,
} from "@mui/icons-material";
import { apiFetch } from "@/lib/api";

type UserType = {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
  is_active: boolean;
};

type Employee = {
  id: number;
  role: string;
  user: UserType;
  department: number | null;
  manager: number | null;
};

type Department = {
  id: number;
  name: string;
};

type EmployeeFormData = {
  first_name: string;
  last_name: string;
  email: string;
  password?: string;
  role: string;
  department: number | string;
  manager: number | string;
  is_active: boolean;
};

export default function UsersPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const rowsPerPage = 10;
  
  // Selection
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  // Modals
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null); // For single delete
  const [isBulkDeleteOpen, setIsBulkDeleteOpen] = useState(false);

  // Form State
  const [formData, setFormData] = useState<EmployeeFormData>({
    first_name: "",
    last_name: "",
    email: "",
    password: "",
    role: "EMPLOYEE",
    department: "",
    manager: "",
    is_active: true,
  });
  
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Notifications
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: "success" | "error" }>({
    open: false,
    message: "",
    severity: "success",
  });

  // Queries
  const { data: employees, isLoading: loadingEmployees } = useQuery({
    queryKey: ["employees"],
    queryFn: () => apiFetch<Employee[]>("/employees/"),
  });

  const { data: departments } = useQuery({
    queryKey: ["departments"],
    queryFn: () => apiFetch<Department[]>("/departments/"),
  });

  // Derived state
  const managers = useMemo(() => {
    return employees?.filter(e => e.role === "MANAGER" || e.role === "TENANT_ADMIN") || [];
  }, [employees]);

  // Mutations
  const createMutation = useMutation({
    mutationFn: (data: EmployeeFormData) => {
      const payload = {
        role: data.role,
        department: data.department === "" ? null : data.department,
        manager: data.manager === "" ? null : data.manager,
        user: {
          email: data.email,
          first_name: data.first_name,
          last_name: data.last_name,
          password: data.password,
          is_active: data.is_active,
        },
      };
      return apiFetch("/employees/", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["employees"] });
      handleCloseModal();
      showToast("User created successfully", "success");
    },
    onError: (err: any) => {
      showToast(err.message || "Failed to create user", "error");
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: EmployeeFormData }) => {
       const payload: any = {
        role: data.role,
        department: data.department === "" ? null : data.department,
        manager: data.manager === "" ? null : data.manager,
        user: {
          email: data.email,
          first_name: data.first_name,
          last_name: data.last_name,
          is_active: data.is_active,
        },
      };
      if (data.password) {
        payload.user.password = data.password;
      }
      return apiFetch(`/employees/${id}/`, {
        method: "PUT",
        body: JSON.stringify(payload),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["employees"] });
      handleCloseModal();
      showToast("User updated successfully", "success");
    },
    onError: (err: any) => {
      showToast(err.message || "Failed to update user", "error");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/employees/${id}/`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["employees"] });
      setDeleteId(null);
      showToast("User deleted successfully", "success");
    },
    onError: (err: any) => {
      showToast(err.message || "Failed to delete user", "error");
    },
  });
  
  const bulkDeleteMutation = useMutation({
    mutationFn: async (ids: number[]) => {
      // Execute in parallel since API doesn't support bulk delete yet
      await Promise.all(ids.map(id => apiFetch(`/employees/${id}/`, { method: "DELETE" })));
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["employees"] });
      setIsBulkDeleteOpen(false);
      setSelectedIds([]);
      showToast("Users deleted successfully", "success");
    },
    onError: (err: any) => {
      showToast(err.message || "Failed to delete users", "error");
    },
  });

  const sendInvitationMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/employees/${id}/send-invitation/`, { method: "POST" }),
    onSuccess: () => {
      showToast("Invitation sent successfully", "success");
    },
    onError: (err: any) => {
      showToast(err.message || "Failed to send invitation", "error");
    },
  });

  // Validation
  const validate = (): boolean => {
    const newErrors: Record<string, string> = {};
    
    if (!formData.first_name.trim()) newErrors.first_name = "First name is required";
    if (!formData.last_name.trim()) newErrors.last_name = "Last name is required";
    
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!formData.email.trim()) {
      newErrors.email = "Email is required";
    } else if (!emailRegex.test(formData.email)) {
      newErrors.email = "Invalid email format";
    }

    if (!editingEmployee && !formData.password) {
      newErrors.password = "Password is required for new users";
    }
    if (formData.password && formData.password.length < 8) {
      newErrors.password = "Password must be at least 8 characters";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // Handlers
  const handleOpenCreate = () => {
    setEditingEmployee(null);
    setFormData({
      first_name: "",
      last_name: "",
      email: "",
      password: "",
      role: "EMPLOYEE",
      department: "",
      manager: "",
      is_active: true,
    });
    setErrors({});
    setIsModalOpen(true);
  };

  const handleOpenEdit = (emp: Employee) => {
    setEditingEmployee(emp);
    setFormData({
      first_name: emp.user.first_name || "",
      last_name: emp.user.last_name || "",
      email: emp.user.email,
      password: "",
      role: emp.role,
      department: emp.department ?? "",
      manager: emp.manager ?? "",
      is_active: emp.user.is_active,
    });
    setErrors({});
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
  };

  const handleSubmit = () => {
    if (!validate()) return;
    
    if (editingEmployee) {
      updateMutation.mutate({ id: editingEmployee.id, data: formData });
    } else {
      createMutation.mutate(formData);
    }
  };

  const showToast = (message: string, severity: "success" | "error") => {
    setToast({ open: true, message, severity });
  };

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedIds(paginatedEmployees.map(e => e.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelectOne = (id: number, checked: boolean) => {
    if (checked) {
      setSelectedIds(prev => [...prev, id]);
    } else {
      setSelectedIds(prev => prev.filter(pid => pid !== id));
    }
  };

  // Filter & Pagination
  const filteredEmployees = useMemo(() => {
    if (!employees) return [];
    return employees.filter((emp) => {
      const term = search.toLowerCase();
      const fullName = `${emp.user.first_name} ${emp.user.last_name}`.toLowerCase();
      return (
        fullName.includes(term) ||
        emp.user.email.toLowerCase().includes(term)
      );
    });
  }, [employees, search]);

  const paginatedEmployees = useMemo(() => {
    const start = (page - 1) * rowsPerPage;
    return filteredEmployees.slice(start, start + rowsPerPage);
  }, [filteredEmployees, page]);

  const pageCount = Math.ceil(filteredEmployees.length / rowsPerPage);

  const getDepartmentName = (id: number | null) => {
    if (!id) return "-";
    return departments?.find((d) => d.id === id)?.name || id;
  };

  return (
    <Box sx={{ p: 3 }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" mb={3}>
        <Typography variant="h5" fontWeight={700}>
          User Management
        </Typography>
        <Stack direction="row" spacing={2}>
            {selectedIds.length > 0 && (
                <Button 
                    variant="outlined" 
                    color="error" 
                    startIcon={<DeleteIcon />}
                    onClick={() => setIsBulkDeleteOpen(true)}
                >
                    Delete Selected ({selectedIds.length})
                </Button>
            )}
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={handleOpenCreate}
              sx={{ bgcolor: "#1976d2" }}
            >
              Create User
            </Button>
        </Stack>
      </Stack>

      <Paper sx={{ mb: 2, p: 2 }}>
        <TextField
          size="small"
          placeholder="Search by name or email..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon color="action" />
              </InputAdornment>
            ),
          }}
          fullWidth
        />
      </Paper>

      <TableContainer component={Paper}>
        <Table>
          <TableHead sx={{ bgcolor: "#f5f5f5" }}>
            <TableRow>
              <TableCell padding="checkbox">
                <Checkbox 
                    checked={paginatedEmployees.length > 0 && selectedIds.length === paginatedEmployees.length}
                    indeterminate={selectedIds.length > 0 && selectedIds.length < paginatedEmployees.length}
                    onChange={(e) => handleSelectAll(e.target.checked)}
                />
              </TableCell>
              <TableCell>ID</TableCell>
              <TableCell>Name</TableCell>
              <TableCell>Email</TableCell>
              <TableCell>Role</TableCell>
              <TableCell>Department</TableCell>
              <TableCell>Status</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {loadingEmployees ? (
              <TableRow>
                <TableCell colSpan={8} align="center">
                  Loading...
                </TableCell>
              </TableRow>
            ) : paginatedEmployees.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} align="center">
                  No users found
                </TableCell>
              </TableRow>
            ) : (
              paginatedEmployees.map((emp) => (
                <TableRow key={emp.id} hover selected={selectedIds.includes(emp.id)}>
                  <TableCell padding="checkbox">
                    <Checkbox 
                        checked={selectedIds.includes(emp.id)}
                        onChange={(e) => handleSelectOne(emp.id, e.target.checked)}
                    />
                  </TableCell>
                  <TableCell>{emp.user.id}</TableCell>
                  <TableCell>
                    {emp.user.first_name} {emp.user.last_name}
                  </TableCell>
                  <TableCell>{emp.user.email}</TableCell>
                  <TableCell>
                    <Chip
                      label={emp.role}
                      size="small"
                      color={emp.role === "TENANT_ADMIN" ? "primary" : "default"}
                    />
                  </TableCell>
                  <TableCell>{getDepartmentName(emp.department)}</TableCell>
                  <TableCell>
                    <Chip
                      label={emp.user.is_active ? "Active" : "Inactive"}
                      size="small"
                      color={emp.user.is_active ? "success" : "error"}
                      variant="outlined"
                    />
                  </TableCell>
                  <TableCell align="right">
                    <IconButton
                      size="small"
                      color="primary"
                      title="Send Invitation"
                      onClick={() => sendInvitationMutation.mutate(emp.id)}
                    >
                      <EmailIcon fontSize="small" />
                    </IconButton>
                    <IconButton size="small" onClick={() => handleOpenEdit(emp)}>
                      <EditIcon fontSize="small" />
                    </IconButton>
                    <IconButton
                      size="small"
                      color="error"
                      onClick={() => setDeleteId(emp.id)}
                    >
                      <DeleteIcon fontSize="small" />
                    </IconButton>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>

      <Box sx={{ display: "flex", justifyContent: "center", mt: 2 }}>
        <Pagination
          count={pageCount}
          page={page}
          onChange={(_, p) => setPage(p)}
          color="primary"
        />
      </Box>

      {/* Create/Edit Modal */}
      <Dialog open={isModalOpen} onClose={handleCloseModal} maxWidth="sm" fullWidth>
        <DialogTitle>
          {editingEmployee ? "Edit User" : "Create User"}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <Stack direction="row" spacing={2}>
              <TextField
                label="First Name"
                fullWidth
                value={formData.first_name}
                onChange={(e) => setFormData({ ...formData, first_name: e.target.value })}
                error={!!errors.first_name}
                helperText={errors.first_name}
              />
              <TextField
                label="Last Name"
                fullWidth
                value={formData.last_name}
                onChange={(e) => setFormData({ ...formData, last_name: e.target.value })}
                error={!!errors.last_name}
                helperText={errors.last_name}
              />
            </Stack>
            <TextField
              label="Email"
              fullWidth
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              error={!!errors.email}
              helperText={errors.email}
            />
            <TextField
              label="Password"
              type="password"
              fullWidth
              placeholder={editingEmployee ? "Leave blank to keep unchanged" : "Required"}
              value={formData.password}
              onChange={(e) => setFormData({ ...formData, password: e.target.value })}
              error={!!errors.password}
              helperText={errors.password}
            />
            <FormControl fullWidth>
              <InputLabel>Role</InputLabel>
              <Select
                value={formData.role}
                label="Role"
                onChange={(e) => setFormData({ ...formData, role: e.target.value })}
              >
                <MenuItem value="EMPLOYEE">Employee</MenuItem>
                <MenuItem value="MANAGER">Manager</MenuItem>
                <MenuItem value="TENANT_ADMIN">Admin</MenuItem>
                <MenuItem value="HR">HR</MenuItem>
              </Select>
            </FormControl>
            <FormControl fullWidth>
              <InputLabel>Department</InputLabel>
              <Select
                value={formData.department}
                label="Department"
                onChange={(e) => setFormData({ ...formData, department: e.target.value })}
              >
                <MenuItem value="">
                  <em>None</em>
                </MenuItem>
                {departments?.map((d) => (
                  <MenuItem key={d.id} value={d.id}>
                    {d.name}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
            
            <FormControl fullWidth>
              <InputLabel>Manager</InputLabel>
              <Select
                value={formData.manager}
                label="Manager"
                onChange={(e) => setFormData({ ...formData, manager: e.target.value })}
              >
                <MenuItem value="">
                  <em>None</em>
                </MenuItem>
                {managers.map((m) => (
                  <MenuItem key={m.id} value={m.id}>
                    {m.user.first_name} {m.user.last_name} ({m.user.email})
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <FormControlLabel
              control={
                <Switch
                  checked={formData.is_active}
                  onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
                />
              }
              label="Active User"
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseModal}>Cancel</Button>
          <Button
            onClick={handleSubmit}
            variant="contained"
            disabled={createMutation.isPending || updateMutation.isPending}
          >
            {editingEmployee ? "Update" : "Create"}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Delete Confirmation */}
      <Dialog open={!!deleteId} onClose={() => setDeleteId(null)}>
        <DialogTitle>Confirm Delete</DialogTitle>
        <DialogContent>
          <Typography>
            Are you sure you want to delete this user? This action cannot be undone.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteId(null)}>Cancel</Button>
          <Button
            color="error"
            variant="contained"
            onClick={() => deleteId && deleteMutation.mutate(deleteId)}
            disabled={deleteMutation.isPending}
          >
            Delete
          </Button>
        </DialogActions>
      </Dialog>
      
      {/* Bulk Delete Confirmation */}
      <Dialog open={isBulkDeleteOpen} onClose={() => setIsBulkDeleteOpen(false)}>
        <DialogTitle>Confirm Bulk Delete</DialogTitle>
        <DialogContent>
          <Typography>
            Are you sure you want to delete {selectedIds.length} users? This action cannot be undone.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setIsBulkDeleteOpen(false)}>Cancel</Button>
          <Button
            color="error"
            variant="contained"
            onClick={() => bulkDeleteMutation.mutate(selectedIds)}
            disabled={bulkDeleteMutation.isPending}
          >
            Delete
          </Button>
        </DialogActions>
      </Dialog>

      {/* Toast Notification */}
      <Snackbar
        open={toast.open}
        autoHideDuration={6000}
        onClose={() => setToast({ ...toast, open: false })}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      >
        <Alert
          onClose={() => setToast({ ...toast, open: false })}
          severity={toast.severity}
          sx={{ width: "100%" }}
        >
          {toast.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}
