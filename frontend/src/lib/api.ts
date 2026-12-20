import axios from "axios";

export const API_URL = process.env.NEXT_PUBLIC_API_URL || "/api";

const api = axios.create({
  baseURL: API_URL,
  headers: {
    "Content-Type": "application/json",
    "Accept-Language": "fa",
  },
  withCredentials: true,
});

function getToken(url: string): string | null {
  if (typeof window === "undefined") return null;
  const key = url.startsWith("/admin/") ? "admin_access_token" : "access_token";
  return localStorage.getItem(key);
}

api.interceptors.request.use((config) => {
  const url = config.url || "";
  const isAuth =
    url.startsWith("/auth/login") ||
    url.startsWith("/auth/register") ||
    url.startsWith("/auth/refresh");
  if (typeof window !== "undefined" && !isAuth) {
    const token = getToken(url);
    if (token) config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let refreshPromise: Promise<string | null> | null = null;

async function refreshAccessToken(isAdmin: boolean): Promise<string | null> {
  if (typeof window === "undefined") return null;
  const refresh = localStorage.getItem(isAdmin ? "admin_refresh_token" : "refresh_token");
  if (!refresh) return null;
  try {
    const { data } = await axios.post(`${API_URL}/auth/refresh/`, { refresh });
    const access = data?.access as string | undefined;
    if (!access) return null;
    localStorage.setItem(isAdmin ? "admin_access_token" : "access_token", access);
    if (data?.refresh) {
      localStorage.setItem(isAdmin ? "admin_refresh_token" : "refresh_token", data.refresh);
    }
    return access;
  } catch {
    return null;
  }
}

api.interceptors.response.use(
  (res) => res,
  async (err) => {
    const original = err.config || {};
    const url = original.url || "";
    const status = err.response?.status;

    const skipRefresh =
      url.startsWith("/auth/login") ||
      url.startsWith("/auth/register") ||
      url.startsWith("/auth/refresh") ||
      original._retry;

    if (status === 401 && !skipRefresh) {
      const isAdmin = url.startsWith("/admin/");
      original._retry = true;
      if (!refreshPromise) {
        refreshPromise = refreshAccessToken(isAdmin).finally(() => {
          refreshPromise = null;
        });
      }
      const token = await refreshPromise;
      if (token) {
        original.headers = original.headers || {};
        original.headers.Authorization = `Bearer ${token}`;
        return api(original);
      }
      if (typeof window !== "undefined") {
        if (isAdmin) {
          localStorage.removeItem("admin_access_token");
          localStorage.removeItem("admin_refresh_token");
          localStorage.removeItem("admin_user");
          if (window.location.pathname.startsWith("/admin/") && !window.location.pathname.startsWith("/admin/login")) {
            window.location.href = "/admin/login";
          }
        } else {
          localStorage.removeItem("access_token");
          localStorage.removeItem("refresh_token");
        }
      }
    }
    return Promise.reject(err);
  }
);

export default api;
