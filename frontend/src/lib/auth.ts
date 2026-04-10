import { apiFetch, type Me } from "./api";

export async function login(email: string, password: string): Promise<{ user: Me }> {
  return apiFetch<{ user: Me }>("/auth/", {
    method: "POST",
    body: JSON.stringify({ email, password })
  });
}

export async function me(): Promise<Me> {
  return apiFetch<Me>("/me/");
}

export async function logout(): Promise<void> {
  await apiFetch<void>("/auth/logout/", { method: "POST" });
}

