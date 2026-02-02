"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";

export default function AuthCallbackPage() {
  const router = useRouter();
  const params = useSearchParams();
  const nextPath = params.get("next") || "/";

  useEffect(() => {
    (async () => {
      try {
        // IMPORTANT: send cookies
        const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/auth/session`, {
  method: "GET",
  credentials: "include", // ✅ مهم
});

        if (!res.ok) {
          router.replace(`/login?next=${encodeURIComponent(nextPath)}`);
          return;
        }

        const data = await res.json();

        // store token for your admin pages (Bearer)
        if (data?.access_token) localStorage.setItem("access_token", data.access_token);
        if (data?.user) localStorage.setItem("user", JSON.stringify(data.user));

        const status = String(data.user?.status || "").toUpperCase();
        const role = String(data.user?.role || "").toLowerCase();
        const isAdmin =
          Boolean(data.user?.is_superadmin) || role === "superadmin" || role === "admin";

        // ✅ status logic
        if (status !== "ACTIVE") {
          if (status === "PENDING") router.replace("/pending");
          else if (status === "REJECTED") router.replace("/login?error=rejected");
          else router.replace("/login");
          return;
        }

        // ✅ ACTIVE -> redirect
        router.replace(isAdmin ? "/admin/users" : nextPath);
      } catch (e) {
        router.replace(`/login?next=${encodeURIComponent(nextPath)}`);
      }
    })();
  }, [router, nextPath]);

  return (
    <div className="min-h-screen flex items-center justify-center text-white">
      Finalisation de la connexion Google...
    </div>
  );
}
