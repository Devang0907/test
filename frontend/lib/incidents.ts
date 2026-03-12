export type Severity = "low" | "medium" | "critical";
export type Status = "open" | "investigating" | "resolved" | "closed";

export type Incident = {
  id: string;
  title: string;
  severity: Severity;
  status: Status;
  assignedEngineer: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
};

export function apiBaseUrl() {
  return process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:4000";
}

export function wsUrl() {
  const explicit = process.env.NEXT_PUBLIC_WS_URL;
  if (explicit) return explicit;
  const base = apiBaseUrl();
  const u = new URL(base);
  u.protocol = u.protocol === "https:" ? "wss:" : "ws:";
  u.pathname = "/ws";
  u.search = "";
  u.hash = "";
  return u.toString();
}

