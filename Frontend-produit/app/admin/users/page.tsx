"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

type User = {
  id: number;
  email: string;
  full_name: string;
  status: string;
  created_at: string;
};

function cn(...cls: Array<string | false | null | undefined>) {
  return cls.filter(Boolean).join(" ");
}

function Badge({ children, tone }: { children: React.ReactNode; tone: "pending" | "active" | "rejected" }) {
  const map = {
    pending: "bg-amber-500/10 text-amber-200 border-amber-500/20",
    active: "bg-emerald-500/10 text-emerald-200 border-emerald-500/20",
    rejected: "bg-rose-500/10 text-rose-200 border-rose-500/20",
  } as const;

  return (
    <span className={cn("inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold", map[tone])}>
      {children}
    </span>
  );
}

function Avatar({ email, name }: { email: string; name: string }) {
  const letter = (name?.trim()?.[0] || email?.trim()?.[0] || "U").toUpperCase();
  return (
    <div className="h-9 w-9 rounded-xl bg-white/10 border border-white/10 grid place-items-center text-sm font-bold">
      {letter}
    </div>
  );
}

export default function AdminUsersPage() {
  const router = useRouter();

  const [users, setUsers] = useState<User[]>([]);
  const [status, setStatus] = useState<"PENDING" | "ACTIVE" | "REJECTED">("PENDING");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return users;
    return users.filter((u) => {
      return (
        (u.email || "").toLowerCase().includes(needle) ||
        (u.full_name || "").toLowerCase().includes(needle)
      );
    });
  }, [users, q]);

  const stats = useMemo(() => {
    const total = users.length;
    const pending = users.filter((u) => String(u.status).toUpperCase() === "PENDING").length;
    const active = users.filter((u) => String(u.status).toUpperCase() === "ACTIVE").length;
    const rejected = users.filter((u) => String(u.status).toUpperCase() === "REJECTED").length;
    return { total, pending, active, rejected };
  }, [users]);

  useEffect(() => {
    fetchUsers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  async function fetchUsers() {
    setErr(null);
    setLoading(true);

    const token = localStorage.getItem("access_token");
    if (!token) {
      router.replace(`/login?next=${encodeURIComponent("/admin/users")}`);
      return;
    }

    try {
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/admin/users?status=${status}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );

      if (res.status === 401) {
        localStorage.removeItem("access_token");
        localStorage.removeItem("user");
        router.replace(`/login?next=${encodeURIComponent("/admin/users")}`);
        return;
      }

      if (!res.ok) throw new Error((await res.text()) || "Erreur API");

      const data = await res.json();
      setUsers(Array.isArray(data) ? data : []);
    } catch (e: any) {
      setErr(e?.message || "Erreur lors du chargement.");
    } finally {
      setLoading(false);
    }
  }

  async function updateUser(id: number, action: "accept" | "reject") {
    setErr(null);

    if (!confirm(action === "accept" ? "Accepter cet utilisateur ?" : "Rejeter cet utilisateur ?")) {
      return;
    }

    const token = localStorage.getItem("access_token");
    if (!token) {
      router.replace(`/login?next=${encodeURIComponent("/admin/users")}`);
      return;
    }

    setBusyId(id);
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/admin/users/${id}/${action}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res.status === 401) {
        localStorage.removeItem("access_token");
        localStorage.removeItem("user");
        router.replace(`/login?next=${encodeURIComponent("/admin/users")}`);
        return;
      }

      if (!res.ok) throw new Error((await res.text()) || "Erreur API");

      await fetchUsers();
    } catch (e: any) {
      setErr(e?.message || "Erreur lors de la mise à jour.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">Users</h1>
          <p className="text-sm text-white/60 mt-1">
            Review and approve user access requests.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={fetchUsers}
            className="rounded-xl px-3 py-2 text-sm bg-white/5 hover:bg-white/10 border border-white/10"
          >
            Refresh
          </button>
        </div>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <div className="text-xs text-white/60">Total</div>
          <div className="mt-1 text-2xl font-bold">{stats.total}</div>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <div className="text-xs text-white/60">Pending</div>
          <div className="mt-1 text-2xl font-bold">{stats.pending}</div>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <div className="text-xs text-white/60">Active</div>
          <div className="mt-1 text-2xl font-bold">{stats.active}</div>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <div className="text-xs text-white/60">Rejected</div>
          <div className="mt-1 text-2xl font-bold">{stats.rejected}</div>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {/* Tabs */}
        <div className="inline-flex rounded-2xl border border-white/10 bg-white/[0.03] p-1">
          {(["PENDING", "ACTIVE", "REJECTED"] as const).map((s) => {
            const active = status === s;
            return (
              <button
                key={s}
                onClick={() => setStatus(s)}
                className={cn(
                  "px-4 py-2 text-sm rounded-2xl transition",
                  active ? "bg-white/10 text-white" : "text-white/60 hover:text-white"
                )}
              >
                {s[0] + s.slice(1).toLowerCase()}
              </button>
            );
          })}
        </div>

        {/* Search */}
        <div className="w-full sm:w-[360px]">
          <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.03] px-3 py-2">
            <span className="text-white/40">⌕</span>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by name or email..."
              className="w-full bg-transparent outline-none text-sm placeholder:text-white/40"
            />
          </div>
        </div>
      </div>

      {/* Error */}
      {err && (
        <div className="rounded-2xl border border-rose-500/20 bg-rose-500/10 p-4 text-rose-200">
          {err}
        </div>
      )}

      {/* Table */}
      <div className="rounded-2xl border border-white/10 bg-white/[0.02] overflow-hidden">
        <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
          <div className="text-sm text-white/70">
            Showing <span className="text-white font-semibold">{filtered.length}</span> user(s)
          </div>
          {loading && <div className="text-xs text-white/50">Loading...</div>}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-white/[0.03] text-white/60 text-xs">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Created</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-white/10">
              {!loading && filtered.map((u) => {
                const tone =
                  String(u.status).toUpperCase() === "ACTIVE"
                    ? "active"
                    : String(u.status).toUpperCase() === "REJECTED"
                    ? "rejected"
                    : "pending";

                return (
                  <tr key={u.id} className="hover:bg-white/[0.03] transition">
                    <td className="px-4 py-4">
                      <div className="flex items-center gap-3">
                        <Avatar email={u.email} name={u.full_name} />
                        <div className="min-w-0">
                          <div className="font-semibold truncate">{u.full_name || "—"}</div>
                          <div className="text-sm text-white/60 truncate">{u.email}</div>
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-4">
                      <Badge tone={tone}>
                        {tone === "pending" ? "Pending" : tone === "active" ? "Active" : "Rejected"}
                      </Badge>
                    </td>

                    <td className="px-4 py-4 text-sm text-white/70">
                      {u.created_at ? new Date(u.created_at).toLocaleDateString() : "—"}
                    </td>

                    <td className="px-4 py-4">
                      <div className="flex justify-end gap-2">
                        {String(u.status).toUpperCase() === "PENDING" ? (
                          <>
                            <button
                              disabled={busyId === u.id}
                              onClick={() => updateUser(u.id, "accept")}
                              className={cn(
                                "rounded-xl px-3 py-2 text-sm font-semibold border",
                                "bg-emerald-500/10 border-emerald-500/20 text-emerald-200 hover:bg-emerald-500/15",
                                busyId === u.id && "opacity-50 cursor-not-allowed"
                              )}
                            >
                              Accept
                            </button>
                            <button
                              disabled={busyId === u.id}
                              onClick={() => updateUser(u.id, "reject")}
                              className={cn(
                                "rounded-xl px-3 py-2 text-sm font-semibold border",
                                "bg-rose-500/10 border-rose-500/20 text-rose-200 hover:bg-rose-500/15",
                                busyId === u.id && "opacity-50 cursor-not-allowed"
                              )}
                            >
                              Reject
                            </button>
                          </>
                        ) : (
                          <span className="text-sm text-white/40">No actions</span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}

              {/* Empty state */}
              {!loading && filtered.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-6 py-14 text-center">
                    <div className="mx-auto max-w-md">
                      <div className="text-lg font-semibold">No users found</div>
                      <div className="text-sm text-white/60 mt-1">
                        Try changing the status tab or updating your search.
                      </div>
                      <button
                        onClick={() => setQ("")}
                        className="mt-5 rounded-xl px-4 py-2 text-sm bg-white/5 hover:bg-white/10 border border-white/10"
                      >
                        Clear search
                      </button>
                    </div>
                  </td>
                </tr>
              )}

              {/* Skeleton */}
              {loading && (
                <>
                  {[...Array(5)].map((_, i) => (
                    <tr key={i} className="animate-pulse">
                      <td className="px-4 py-4">
                        <div className="flex items-center gap-3">
                          <div className="h-9 w-9 rounded-xl bg-white/10" />
                          <div className="space-y-2 w-full">
                            <div className="h-3 w-40 bg-white/10 rounded" />
                            <div className="h-3 w-56 bg-white/10 rounded" />
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <div className="h-6 w-24 bg-white/10 rounded-full" />
                      </td>
                      <td className="px-4 py-4">
                        <div className="h-3 w-24 bg-white/10 rounded" />
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex justify-end gap-2">
                          <div className="h-9 w-24 bg-white/10 rounded-xl" />
                          <div className="h-9 w-24 bg-white/10 rounded-xl" />
                        </div>
                      </td>
                    </tr>
                  ))}
                </>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
