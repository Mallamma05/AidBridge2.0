export const API = import.meta.env.VITE_API_URL || ""; // empty = use the Vite proxy / same origin
export const TOKEN_KEY = "aidbridge:token";

export class ApiError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}

export async function api(path, options = {}) {
  let token = null;
  try { token = localStorage.getItem(TOKEN_KEY); } catch { /* storage blocked */ }
  const headers = { ...(options.headers || {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) };
  let res;
  try { res = await fetch(API + path, { ...options, headers }); } catch { throw new ApiError("network", 0); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(typeof data.detail === "string" ? data.detail : `Request failed (${res.status})`, res.status);
  return data;
}