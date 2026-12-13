export type Role = "manager" | "admin" | "field" | "beneficiary";

export type SessionUser = {
  id: number;
  name: string;
  email: string | null;
  role: Role;
  title: string;
  initials: string;
  beneficiaryId: string | null;
};

const KEY = "tumbuh_token";

export const getToken = () => localStorage.getItem(KEY) || sessionStorage.getItem(KEY);

export const setToken = (token: string | null, remember = true) => {
  localStorage.removeItem(KEY);
  sessionStorage.removeItem(KEY);
  if (token) (remember ? localStorage : sessionStorage).setItem(KEY, token);
};

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(path, {
    method: opts.method || "GET",
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Permintaan gagal (${res.status})`);
  return data as T;
}
