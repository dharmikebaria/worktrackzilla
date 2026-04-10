"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Box,
  Divider,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Typography
} from "@mui/material";
import DashboardOutlinedIcon from "@mui/icons-material/DashboardOutlined";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import AssessmentOutlinedIcon from "@mui/icons-material/AssessmentOutlined";
import PeopleOutlineIcon from "@mui/icons-material/PeopleOutline";
import AccessTimeOutlinedIcon from "@mui/icons-material/AccessTimeOutlined";
import AdminPanelSettingsOutlinedIcon from "@mui/icons-material/AdminPanelSettingsOutlined";
import ListAltOutlinedIcon from "@mui/icons-material/ListAltOutlined";
import SettingsOutlinedIcon from "@mui/icons-material/SettingsOutlined";

const SIDEBAR_WIDTH = 260;
const SIDEBAR_BG = "#2C3E50";
const ACTIVE_BG = "#3366CC";

type NavItem = {
  label: string;
  href?: string;
  icon: ReactNode;
};

const items: NavItem[] = [
  { label: "Admin", icon: <AdminPanelSettingsOutlinedIcon /> },
  { label: "Dashboard", href: "/admin", icon: <DashboardOutlinedIcon /> },
  { label: "Current View", href: "/admin/screenshots", icon: <VisibilityOutlinedIcon /> },
  { label: "Reports", href: "/admin/reports/user-time", icon: <AssessmentOutlinedIcon /> },
  { label: "Users", href: "/admin/users", icon: <PeopleOutlineIcon /> },
  { label: "Activity Log", href: "/admin/audit-log", icon: <ListAltOutlinedIcon /> },
  { label: "Settings", href: "/admin/settings", icon: <SettingsOutlinedIcon /> }
];

function isActive(pathname: string, href?: string) {
  if (!href) return false;
  if (href === "/admin") return pathname === "/admin";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  return (
    <Box sx={{ display: "flex", minHeight: "100vh" }}>
      <Box
        sx={{
          width: SIDEBAR_WIDTH,
          flex: `0 0 ${SIDEBAR_WIDTH}px`,
          bgcolor: SIDEBAR_BG,
          color: "#fff",
          px: 2,
          py: 2
        }}
      >
        <Typography sx={{ fontWeight: 700, mb: 2, letterSpacing: 0.5 }}>Work Manager</Typography>
        <Divider sx={{ borderColor: "rgba(255,255,255,0.15)", mb: 1 }} />
        <List sx={{ p: 0 }}>
          {items.map((item) => {
            const active = item.label === "Admin" ? true : isActive(pathname, item.href);
            const content = (
              <ListItemButton
                sx={{
                  borderRadius: 1,
                  mb: 0.5,
                  bgcolor: active ? ACTIVE_BG : "transparent",
                  "&:hover": { bgcolor: active ? ACTIVE_BG : "rgba(255,255,255,0.08)" }
                }}
                disabled={!item.href && item.label !== "Admin"}
              >
                <ListItemIcon sx={{ color: "#fff", minWidth: 40 }}>{item.icon}</ListItemIcon>
                <ListItemText
                  primary={
                    <Typography sx={{ color: "#fff", fontWeight: item.label === "Admin" ? 700 : 500 }}>
                      {item.label}
                    </Typography>
                  }
                />
              </ListItemButton>
            );

            return item.href ? (
              <Box key={item.label} component={Link} href={item.href} sx={{ textDecoration: "none", color: "inherit" }}>
                {content}
              </Box>
            ) : (
              <Box key={item.label}>{content}</Box>
            );
          })}
        </List>
      </Box>
      <Box sx={{ flex: 1, bgcolor: "#F5F6FA", p: 3 }}>{children}</Box>
    </Box>
  );
}

