"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Incident, Severity, Status } from "@/lib/incidents";
import { apiBaseUrl, wsUrl } from "@/lib/incidents";

const severities: Severity[] = ["low", "medium", "critical"];
const statuses: Status[] = ["open", "investigating", "resolved", "closed"];

function formatDate(iso: string) {
  const d = new Date(iso);
  return d.toLocaleString();
}

function SeverityBadge({ severity }: { severity: Severity }) {
  const cls =
    severity === "critical"
      ? "bg-red-600/15 text-red-700 ring-red-600/30 dark:text-red-300"
      : severity === "medium"
        ? "bg-amber-600/15 text-amber-800 ring-amber-600/30 dark:text-amber-300"
        : "bg-emerald-600/15 text-emerald-800 ring-emerald-600/30 dark:text-emerald-300";
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-1 text-xs font-medium ring-1 ring-inset ${cls}`}>
      {severity}
    </span>
  );
}

export default function Home() {
  const baseUrl = useMemo(() => apiBaseUrl(), []);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [severityFilter, setSeverityFilter] = useState<"" | Severity>("");
  const [search, setSearch] = useState("");

  const [newTitle, setNewTitle] = useState("");
  const [newSeverity, setNewSeverity] = useState<Severity>("low");

  const refreshTimer = useRef<number | null>(null);

  async function loadIncidents() {
    setLoading(true);
    setError(null);
    try {
      const u = new URL("/incidents", baseUrl);
      if (severityFilter) u.searchParams.set("severity", severityFilter);
      if (search.trim()) u.searchParams.set("q", search.trim());

      const r = await fetch(u.toString(), { cache: "no-store" });
      const data = await r.json();
      if (!r.ok) throw new Error(data?.error || "Failed to load incidents");
      setIncidents(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load incidents");
    } finally {
      setLoading(false);
    }
  }

  function scheduleRefresh() {
    if (refreshTimer.current) window.clearTimeout(refreshTimer.current);
    refreshTimer.current = window.setTimeout(() => {
      void loadIncidents();
    }, 150);
  }

  useEffect(() => {
    void loadIncidents();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    scheduleRefresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [severityFilter, search]);

  useEffect(() => {
    const url = wsUrl();
    const ws = new WebSocket(url);
    ws.onmessage = () => {console.log("message received"); scheduleRefresh();};
    ws.onerror = () => { };
    return () => ws.close();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function createIncident() {
    setError(null);
    try {
      const r = await fetch(new URL("/incidents", baseUrl).toString(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: newTitle, severity: newSeverity }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data?.error || "Failed to create incident");
      setNewTitle("");
      await loadIncidents();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to create incident");
    }
  }

  async function updateStatus(id: string, status: Status, version: number) {
    setError(null);
    try {
      const r = await fetch(new URL(`/incidents/${id}`, baseUrl).toString(), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, version }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data?.error || "Failed to update status");
      await loadIncidents();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to update status");
    }
  }

  async function assignEngineer(id: string, engineer: string, version: number) {
    setError(null);
    try {
      const r = await fetch(
        new URL(`/incidents/${id}/assign`, baseUrl).toString(),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ engineer, version }),
        }
      );
      const data = await r.json();
      if (!r.ok) throw new Error(data?.error || "Failed to assign engineer");
      await loadIncidents();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to assign engineer");
    }
  }

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 dark:bg-black dark:text-zinc-50">
      <main className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">
            Incident dashboard
          </h1>
        </div>

        <div className="mt-6 grid gap-4 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-950 sm:grid-cols-6">
          <div className="sm:col-span-3">
            <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Title (unique)
            </label>
            <input
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g. Payments API latency spike"
              className="mt-1 w-full rounded-xl border border-zinc-200 bg-transparent px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-zinc-400 dark:border-zinc-800"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Severity
            </label>
            <select
              value={newSeverity}
              onChange={(e) => setNewSeverity(e.target.value as Severity)}
              className="mt-1 w-full rounded-xl border border-zinc-200 bg-transparent px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-zinc-400 dark:border-zinc-800"
            >
              {severities.map((s) => (
                <option key={s} value={s}
                  className="bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200">
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-1 flex items-end">
            <button
              onClick={() => void createIncident()}
              disabled={!newTitle.trim()}
              className="w-full rounded-xl bg-zinc-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-40 dark:bg-zinc-100 dark:text-zinc-900"
            >
              Create
            </button>
          </div>
          {error ? (
            <div className="sm:col-span-6 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300">
              {error}
            </div>
          ) : null}
        </div>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div>
              <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400 mr-2">
                Filter severity
              </label>
              <select
                value={severityFilter}
                onChange={(e) =>
                  setSeverityFilter(e.target.value as "" | Severity)
                }
                className="mt-1 w-full rounded-xl border border-zinc-200 bg-transparent px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-zinc-400 dark:border-zinc-800 sm:w-48"
              >
                <option value=""  className="bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200">All</option>
                {severities.map((s) => (
                  <option key={s} value={s}
                    className="bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200"
                  >
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400 mr-2">
                Search title
              </label>
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Type to search…"
                className="mt-1 w-full rounded-xl border border-zinc-200 bg-transparent px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-zinc-400 dark:border-zinc-800 sm:w-80"
              />
            </div>
          </div>
          <div className="text-xs text-zinc-600 dark:text-zinc-400">
            {loading ? "Loading…" : `${incidents.length} incident(s)`}
          </div>
        </div>

        <div className="mt-4 overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-zinc-200 text-xs text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
                <tr>
                  <th className="px-4 py-3 font-medium">Title</th>
                  <th className="px-4 py-3 font-medium">Severity</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Assigned</th>
                  <th className="px-4 py-3 font-medium">Created</th>
                  <th className="px-4 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-900">
                {incidents.map((i) => (
                  <IncidentRow
                    key={i.id}
                    incident={i}
                    onUpdateStatus={(s) => void updateStatus(i.id, s, i.version)}
                    onAssign={(eng) => void assignEngineer(i.id, eng, i.version)}
                  />
                ))}
                {!loading && incidents.length === 0 ? (
                  <tr>
                    <td
                      className="px-4 py-10 text-center text-zinc-600 dark:text-zinc-400"
                      colSpan={6}
                    >
                      No incidents found.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}

function IncidentRow({
  incident,
  onUpdateStatus,
  onAssign,
}: {
  incident: Incident;
  onUpdateStatus: (s: Status) => void;
  onAssign: (engineer: string) => void;
}) {
  const [engineer, setEngineer] = useState(incident.assignedEngineer || "");

  return (
    <tr className="align-top">
      <td className="px-4 py-3">
        <div className="font-medium">{incident.title}</div>
        {/* <div className="mt-1 font-mono text-[11px] text-zinc-500 dark:text-zinc-500">
          {incident.id}
        </div> */}
      </td>
      <td className="px-4 py-3">
        <SeverityBadge severity={incident.severity} />
      </td>
      <td className="px-4 py-3">
        <div className="text-xs text-zinc-500 dark:text-zinc-500">Current</div>
        <div className="font-medium">{incident.status}</div>
      </td>
      <td className="px-4 py-3">
        <div className="text-xs text-zinc-500 dark:text-zinc-500">
          {incident.assignedEngineer ? "Engineer" : "Unassigned"}
        </div>
        <div className="font-medium">
          {incident.assignedEngineer || "—"}
        </div>
      </td>
      <td className="px-4 py-3">
        <div className="text-xs text-zinc-500 dark:text-zinc-500">Created</div>
        <div className="font-medium">{formatDate(incident.createdAt)}</div>
      </td>
      <td className="px-4 py-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <select
            value={incident.status}
            onChange={(e) => onUpdateStatus(e.target.value as Status)}
            className="w-full rounded-xl border border-zinc-200 bg-transparent px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-zinc-400 dark:border-zinc-800 sm:w-44"
          >
            {statuses.map((s) => (
              <option key={s} value={s}
              className="bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200">
                {s}
              </option>
            ))}
          </select>
          <div className="flex w-full items-center gap-2 sm:w-auto">
            <input
              value={engineer}
              onChange={(e) => setEngineer(e.target.value)}
              placeholder="Engineer"
              className="w-full rounded-xl border border-zinc-200 bg-transparent px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-zinc-400 dark:border-zinc-800 sm:w-44"
            />
            <button
              onClick={() => onAssign(engineer)}
              disabled={!engineer.trim()}
              className="rounded-xl border border-zinc-200 px-3 py-2 text-sm font-medium disabled:opacity-40 dark:border-zinc-800"
            >
              Assign
            </button>
          </div>
        </div>
      </td>
    </tr>
  );
}
