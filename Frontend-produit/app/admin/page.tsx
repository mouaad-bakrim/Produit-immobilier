export default function AdminDashboard() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">Dashboard</h1>
        <p className="text-sm text-white/60 mt-1">
          Overview of your platform activity.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
          <div className="text-xs text-white/60">Users Pending</div>
          <div className="mt-2 text-3xl font-bold">—</div>
          <div className="mt-2 text-xs text-white/40">Waiting for approval</div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
          <div className="text-xs text-white/60">Users Active</div>
          <div className="mt-2 text-3xl font-bold">—</div>
          <div className="mt-2 text-xs text-white/40">Can access the app</div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
          <div className="text-xs text-white/60">Users Rejected</div>
          <div className="mt-2 text-3xl font-bold">—</div>
          <div className="mt-2 text-xs text-white/40">Denied access</div>
        </div>
      </div>

      <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-6">
        <div className="text-sm font-semibold">Next improvements</div>
        <ul className="mt-3 space-y-2 text-sm text-white/70 list-disc pl-5">
          <li>Add real KPI counts from API</li>
          <li>Add audit log (who accepted/rejected)</li>
          <li>Add pagination for large user lists</li>
        </ul>
      </div>
    </div>
  );
}
