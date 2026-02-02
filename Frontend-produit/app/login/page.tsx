"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();
  const params = useSearchParams();

  const nextPath = useMemo(() => params.get("next") || "/", [params]);
  const errorParam = params.get("error");

const errorMessage = useMemo(() => {
  if (!errorParam) return null;

  if (errorParam === "no_account")
    return "Aucun compte n’est associé à cette adresse email. Veuillez contacter l’administrateur pour l’inscription.";
  if (errorParam === "not_approved")
    return "Votre compte n’a pas encore été validé par l’administrateur.";
  if (errorParam === "google_email_not_found")
    return "Google n’a pas pu nous fournir votre adresse email. Veuillez essayer avec un autre compte.";
  return "Une erreur est survenue lors de la connexion. Veuillez réessayer.";
}, [errorParam]);


  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [show, setShow] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    setLoading(true);

    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include", // ✅ مهم إذا الباك كيدير cookie
        body: JSON.stringify({ email, password }),
      });

      if (!res.ok) {
        const t = await res.text().catch(() => "");
        console.log("LOGIN ERROR BODY =", t);
        throw new Error("Email ou mot de passe incorrect.");
      }

      const data = await res.json();

      // ⚠️ إذا كنت خدام بـ HttpOnly cookie من الباك، ما تحتاجش localStorage
      // خليتهم غير إذا كنت مازال كتستعمل Bearer token فالـ frontend
      if (data?.access_token) {
        localStorage.setItem("access_token", data.access_token);
      }
      if (data?.user) {
        localStorage.setItem("user", JSON.stringify(data.user));
      }

      const role = String(data.user?.role || "").toLowerCase();
      const isAdmin =
        Boolean(data.user?.is_superadmin) || role === "superadmin" || role === "admin";

      router.replace(isAdmin ? "/admin/users" : nextPath);
    } catch (e: any) {
      setErr(e?.message || "Erreur de connexion.");
    } finally {
      setLoading(false);
    }
  }

  function loginWithGoogle() {
    window.location.href = `${process.env.NEXT_PUBLIC_API_URL}/auth/google/login?next=${encodeURIComponent(
      nextPath
    )}`;
  }

  function signupWithGoogle() {
    window.location.href = `${process.env.NEXT_PUBLIC_API_URL}/auth/google/signup`;
  }

  function forgotPassword() {
    // ✅ option 1: صفحة داخل Next
    router.push(`/forgot-password?email=${encodeURIComponent(email || "")}`);
    // ✅ option 2 (إذا عندك endpoint فالـ backend):
    // window.location.href = `${process.env.NEXT_PUBLIC_API_URL}/auth/forgot-password?email=${encodeURIComponent(email || "")}`;
  }

  return (
    <div style={styles.page}>
      <div style={styles.bg} aria-hidden />
      <div style={styles.shell}>
        {/* Brand side */}
        <div style={styles.brandCol}>
          <div style={styles.brandBadge}>BP</div>
          <h1 style={styles.brandTitle}>Business Plan Immobilier</h1>
          <p style={styles.brandText}>
            Connecte-toi pour accéder à tes projets, documents et KPI.
          </p>

          <div style={styles.points}>
            <Point text="Suivi des projets & statuts" />
            <Point text="Documents centralisés (MinIO)" />
            <Point text="Indicateurs & historique des changements" />
          </div>

          <div style={styles.smallNote}>
            Besoin d’un compte ?{" "}
            <span style={styles.linkLike}>Contactez l’administrateur</span>
          </div>
        </div>

        {/* Form side */}
        <div style={styles.card}>
          <div style={styles.cardHeader}>
            <h2 style={styles.cardTitle}>Connexion</h2>
            <p style={styles.cardSubtitle}>Saisis tes identifiants pour continuer</p>
          </div>

          {/* ✅ affichage erreur: إما من API (err) أو من query param (errorMessage) */}
          {(err || errorMessage) && (
            <div style={styles.alert}>
              <span style={styles.alertDot} />
              <span>{err || errorMessage}</span>
            </div>
          )}

          <form onSubmit={onSubmit} style={styles.form}>
            <label style={styles.label}>Email</label>
            <div style={styles.inputWrap}>
              <span style={styles.icon}>@</span>
              <input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ex: user@email.com"
                autoComplete="email"
                inputMode="email"
                required
                style={styles.input}
              />
            </div>

            <label style={{ ...styles.label, marginTop: 14 }}>Mot de passe</label>
            <div style={styles.inputWrap}>
              <span style={styles.icon}>🔒</span>
              <input
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                type={show ? "text" : "password"}
                autoComplete="current-password"
                required
                style={styles.input}
              />
              <button
                type="button"
                onClick={() => setShow((v) => !v)}
                style={styles.ghostBtn}
                aria-label={show ? "Masquer le mot de passe" : "Afficher le mot de passe"}
              >
                {show ? "Masquer" : "Afficher"}
              </button>
            </div>

            {/* ✅ Forgot password */}
            <button
              type="button"
              onClick={forgotPassword}
              style={styles.forgotBtn}
              disabled={loading}
            >
              Mot de passe oublié ?
            </button>

            <button disabled={loading} type="submit" style={styles.primaryBtn}>
              {loading ? "Connexion..." : "Se connecter"}
              <span style={{ marginLeft: 8 }}>→</span>
            </button>

            <div style={styles.divider}>
              <span style={styles.dividerLine} />
              <span style={styles.dividerText}>ou</span>
              <span style={styles.dividerLine} />
            </div>

            <button type="button" style={styles.secondaryBtn} onClick={loginWithGoogle}>
              Continuer avec Google
            </button>

            <button
              type="button"
              style={{ ...styles.secondaryBtn, marginTop: 10 }}
              onClick={signupWithGoogle}
            >
              Sign up
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

function Point({ text }: { text: string }) {
  return (
    <div style={styles.point}>
      <span style={styles.pointDot} />
      <span>{text}</span>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: {
    minHeight: "100vh",
    position: "relative",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
    background: "#0b1220",
    overflow: "hidden",
  },
  bg: {
    position: "absolute",
    inset: 0,
    background:
      "radial-gradient(1000px 600px at 20% 20%, rgba(99,102,241,.35), transparent 60%)," +
      "radial-gradient(900px 500px at 80% 30%, rgba(16,185,129,.25), transparent 60%)," +
      "radial-gradient(900px 700px at 60% 90%, rgba(56,189,248,.18), transparent 60%)",
  },
  shell: {
    position: "relative",
    width: "100%",
    maxWidth: 980,
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
    gap: 18,
    alignItems: "stretch",
  },
  brandCol: {
    borderRadius: 18,
    padding: 26,
    color: "rgba(255,255,255,.92)",
    background: "linear-gradient(135deg, rgba(255,255,255,.08), rgba(255,255,255,.04))",
    border: "1px solid rgba(255,255,255,.10)",
    backdropFilter: "blur(10px)",
    boxShadow: "0 20px 60px rgba(0,0,0,.35)",
  },
  brandBadge: {
    width: 46,
    height: 46,
    borderRadius: 14,
    display: "grid",
    placeItems: "center",
    fontWeight: 800,
    letterSpacing: 0.5,
    background: "rgba(255,255,255,.10)",
    border: "1px solid rgba(255,255,255,.14)",
    marginBottom: 16,
  },
  brandTitle: { margin: 0, fontSize: 26, lineHeight: 1.15 },
  brandText: { marginTop: 10, marginBottom: 16, color: "rgba(255,255,255,.75)" },
  points: { display: "grid", gap: 10, marginTop: 12 },
  point: { display: "flex", gap: 10, alignItems: "center", color: "rgba(255,255,255,.82)", fontSize: 14 },
  pointDot: { width: 8, height: 8, borderRadius: 99, background: "rgba(255,255,255,.55)", boxShadow: "0 0 0 4px rgba(255,255,255,.08)" },
  smallNote: { marginTop: 18, fontSize: 13, color: "rgba(255,255,255,.7)" },
  linkLike: { color: "rgba(79,70,229,.95)", cursor: "pointer" },

  card: {
    borderRadius: 18,
    padding: 22,
    background: "rgba(255,255,255,.95)",
    border: "1px solid rgba(255,255,255,.35)",
    boxShadow: "0 20px 60px rgba(0,0,0,.35)",
  },
  cardHeader: { marginBottom: 14 },
  cardTitle: { margin: 0, fontSize: 20, color: "#0b1220" },
  cardSubtitle: { margin: "6px 0 0", fontSize: 13, color: "rgba(11,18,32,.65)" },

  alert: {
    display: "flex",
    gap: 10,
    alignItems: "center",
    padding: "10px 12px",
    borderRadius: 12,
    background: "rgba(239,68,68,.08)",
    border: "1px solid rgba(239,68,68,.25)",
    color: "#b91c1c",
    fontSize: 13,
    marginBottom: 12,
  },
  alertDot: { width: 8, height: 8, borderRadius: 99, background: "#ef4444" },

  form: { display: "flex", flexDirection: "column" },
  label: { fontSize: 12, color: "rgba(11,18,32,.70)", marginBottom: 6 },

  inputWrap: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    border: "1px solid rgba(11,18,32,.14)",
    borderRadius: 12,
    padding: "10px 10px",
    background: "#fff",
  },
  icon: {
    width: 28,
    height: 28,
    borderRadius: 10,
    display: "grid",
    placeItems: "center",
    background: "rgba(11,18,32,.05)",
    color: "rgba(11,18,32,.7)",
    fontWeight: 700,
    userSelect: "none",
  },
  input: { border: "none", outline: "none", flex: 1, fontSize: 14, color: "#0b1220" },
  ghostBtn: {
    border: "none",
    background: "transparent",
    color: "rgba(11,18,32,.65)",
    fontSize: 12,
    cursor: "pointer",
    padding: "6px 8px",
    borderRadius: 10,
  },

  // ✅ new style
  forgotBtn: {
    marginTop: 10,
    alignSelf: "flex-end",
    border: "none",
    background: "transparent",
    color: "rgba(79,70,229,.95)",
    cursor: "pointer",
    fontSize: 12,
    padding: "4px 2px",
  },

  primaryBtn: {
    marginTop: 10,
    border: "none",
    borderRadius: 12,
    padding: "12px 14px",
    cursor: "pointer",
    background: "linear-gradient(135deg, #4f46e5, #06b6d4)",
    color: "#fff",
    fontWeight: 700,
    fontSize: 14,
    boxShadow: "0 10px 24px rgba(79,70,229,.25)",
  },
  secondaryBtn: {
    border: "1px solid rgba(11,18,32,.14)",
    borderRadius: 12,
    padding: "12px 14px",
    cursor: "pointer",
    background: "#fff",
    color: "#0b1220",
    fontWeight: 700,
    fontSize: 14,
  },
  divider: { display: "flex", alignItems: "center", gap: 10, margin: "14px 0" },
  dividerLine: { flex: 1, height: 1, background: "rgba(11,18,32,.12)" },
  dividerText: { fontSize: 12, color: "rgba(11,18,32,.55)" },
};
