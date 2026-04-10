export const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000/api";

export type Me = {
  id: number;
  email: string;
  is_super_admin: boolean;
  role: "SUPER_ADMIN" | "TENANT_ADMIN" | "MANAGER" | "EMPLOYEE" | null;
  tenant: null | { id: number; name: string; domain: string | null; created_at: string };
};

let isRefreshing = false;
let failedQueue: Array<{
  resolve: (value: unknown) => void;
  reject: (reason?: any) => void;
}> = [];

const processQueue = (error: any, token: any = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });

  failedQueue = [];
};

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${API_BASE_URL}${path}`;
  const maxRetries = 3;
  let attempt = 0;

  while (attempt < maxRetries) {
    try {
      const response = await fetch(url, {
        ...init,
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(init?.headers ?? {})
        }
      });

      // Handle 401 Unauthorized (Token Expired)
      if (response.status === 401 && !path.includes("/auth/refresh")) {
        if (isRefreshing) {
          return new Promise((resolve, reject) => {
            failedQueue.push({ resolve, reject });
          }).then(() => {
            return apiFetch<T>(path, init);
          });
        }

        isRefreshing = true;

        try {
          // Attempt to refresh token
          await apiFetch("/auth/refresh/", { method: "POST" });
          
          // If successful, process queue and retry original request
          processQueue(null);
          isRefreshing = false;
          return apiFetch<T>(path, init);
        } catch (err) {
          // If refresh fails, reject all queued requests and logout
          const sessionError = new Error("Session expired. Please login again.");
          processQueue(sessionError, null);
          isRefreshing = false;
          if (typeof window !== "undefined") {
            window.location.href = "/login";
          }
          throw sessionError;
        }
      }

      if (!response.ok) {
        const text = await response.text().catch(() => "");
        try {
          const json = JSON.parse(text);
          if (json.detail) throw new Error(json.detail);
          if (json.message) throw new Error(json.message);
        } catch (e) {
          if (e instanceof Error && e.message !== "Unexpected end of JSON input") {
             if (e.message !== text) throw e;
          }
        }
        throw new Error(text || `Request failed: ${response.status}`);
      }

      if (response.status === 204) {
        return undefined as T;
      }

      return (await response.json()) as T;
    } catch (error) {
      // Retry on network errors or aborted requests
      const isNetworkError = error instanceof TypeError && (
        (error as any).message.includes("aborted") || 
        (error as any).message.includes("Failed to fetch") ||
        (error as any).message.includes("NetworkError")
      );

      if (isNetworkError) {
        attempt++;
        if (attempt >= maxRetries) throw error;
        await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
        continue;
      }
      throw error;
    }
  }
  throw new Error("Max retries exceeded");
}

