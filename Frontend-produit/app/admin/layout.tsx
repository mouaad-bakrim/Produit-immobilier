"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

function cn(...cls: Array<string | false | null | undefined>) {
  return cls.filter(Boolean).join(" ");
}

function IconUsers(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" {...props}>
      <path
        d="M16 11a4 4 0 1 0-8 0 4 4 0 0 0 8 0Z"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <path
        d="M4 20c1.6-3.2 4.2-5 8-5s6.4 1.8 8 5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function IconGrid(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" {...props}>
      <path
        d="M4 4h7v7H4V4Zm9 0h7v7h-7V4ZM4 13h7v7H4v-7Zm9 0h7v7h-7v-7Z"
        stroke="currentColor"
        strokeWidth="1.8"
      />
    </svg>
  );
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();

  const [open, setOpen] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem("access_token");
    if (!token) router.replace("/login?next=/admin/users");
  }, [router]);

  const nav = useMemo(
    () => [
      { href: "/admin", label: "Dashboard", icon: IconGrid },
      { href: "/admin/users", label: "Users", icon: IconUsers },
    ],
    []
  );

  return (
    <div className="min-h-screen bg-[#070B18] text-slate-100">
      {/* subtle background */}
      <div className="pointer-events-none fixed inset-0 opacity-60">
        <div className="absolute -top-40 left-20 h-96 w-96 rounded-full bg-indigo-500/20 blur-3xl" />
        <div className="absolute top-10 right-20 h-96 w-96 rounded-full bg-cyan-500/10 blur-3xl" />
      </div>

      <div className="relative flex min-h-screen">
        {/* Sidebar */}
        <aside
          className={cn(
            "border-r border-white/10 bg-white/[0.02] backdrop-blur-xl",
            "transition-all duration-200",
            open ? "w-72" : "w-[76px]"
          )}
        >
          <div className="flex items-center justify-between px-5 py-5">
            <div className="flex items-center gap-3">
              <div className="grid h-10 w-10 place-items-center rounded-2xl bg-white/10 border border-white/10">
                <span className="font-black tracking-tight">BP</span>
              </div>
              {open && (
                <div className="leading-tight">
                  <div className="text-sm font-semibold">Admin Panel</div>
                  <div className="text-xs text-white/50">Business Plan</div>
                </div>
              )}
            </div>

            <button
              onClick={() => setOpen((v) => !v)}
              className="rounded-xl px-2 py-2 text-white/70 hover:text-white hover:bg-white/5 border border-transparent hover:border-white/10"
              aria-label="Toggle sidebar"
              title="Toggle"
            >
              ☰
            </button>
          </div>

          <nav className="px-3 py-2">
            {nav.map((item) => {
              const active =
                pathname === item.href || pathname?.startsWith(item.href + "/");
              const Ico = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "group flex items-center gap-3 rounded-2xl px-3 py-3 mb-2",
                    "transition border",
                    active
                      ? "bg-white/10 border-white/10"
                      : "bg-transparent border-transparent hover:bg-white/5 hover:border-white/10"
                  )}
                >
                  <Ico className={cn("h-5 w-5", active ? "text-white" : "text-white/70")} />
                  {open && (
                    <span className={cn("text-sm", active ? "text-white" : "text-white/70")}>
                      {item.label}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          <div className="mt-auto px-5 py-5">
            {open && (
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <div className="text-xs text-white/60">Tip</div>
                <div className="text-sm mt-1 text-white/90">
                  Approve pending users to unlock access.
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* Main */}
        <div className="flex-1">
          {/* Topbar */}
          <header className="sticky top-0 z-20 border-b border-white/10 bg-[#070B18]/60 backdrop-blur-xl">
            <div className="flex items-center justify-between px-6 py-4">
              <div className="text-sm text-white/70">
                <span className="text-white/90 font-semibold">Admin</span>{" "}
                <span className="mx-2 text-white/30">/</span>
                <span className="capitalize">{pathname?.replace("/admin", "") || "dashboard"}</span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  className="rounded-xl px-3 py-2 text-sm bg-white/5 hover:bg-white/10 border border-white/10"
                  onClick={() => {
                    localStorage.removeItem("access_token");
                    localStorage.removeItem("user");
                    router.replace("/login");
                  }}
                >
                  Logout
                </button>
              </div>
            </div>
          </header>

          <main className="px-6 py-6">{children}</main>
        </div>
      </div>
    </div>
  );
}
