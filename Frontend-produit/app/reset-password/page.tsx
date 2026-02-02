"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";

export default function ResetPasswordPage() {
  const router = useRouter();
  const params = useSearchParams();

  const token = params.get("token") || "";
  const nextPath = useMemo(() => params.get("next") || "/login", [params]);

  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const disabled = loading || !token;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    setOk(null);

    if (!token) return setErr("Lien invalide (token manquant).");
    if (newPassword.length < 8) return setErr("Mot de passe trop court (min 8).");
    if (newPassword !== confirm) return setErr("Les mots de passe ne correspondent pas.");

    setLoading(true);
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/auth/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ token, new_password: newPassword }),
      });

      if (!res.ok) {
        const text = await res.text().catch(() => "");
        let detail = "";
        try {
          detail = JSON.parse(text)?.detail || "";
        } catch {
          detail = text;
        }

        if (detail === "INVALID_TOKEN") throw new Error("Lien invalide.");
        if (detail === "TOKEN_ALREADY_USED") throw new Error("Lien déjà utilisé.");
        if (detail === "TOKEN_EXPIRED") throw new Error("Lien expiré. Refaites « mot de passe oublié ».");
        if (detail === "EMAIL_NOT_ACTIVE") throw new Error("Compte non actif.");
        throw new Error("Impossible de changer le mot de passe.");
      }

      setOk("Mot de passe mis à jour. Redirection...");
      setTimeout(() => router.replace(nextPath), 1500);
    } catch (e: any) {
      setErr(e?.message || "Erreur inattendue.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={styles.page}>
      <div style={styles.bg} aria-hidden />
      <div style={styles.shell}>
        <div style={styles.card}>
          <h1 style={styles.title}>Réinitialiser le mot de passe</h1>
          <p style={styles.subtitle}>Entrez votre nouveau mot de passe.</p>

          {!token && (
            <div style={styles.alert}>
              <span style={styles.alertDot} />
              <span>Lien invalide (token manquant).</span>
            </div>
          )}

          {err && (
            <div style={styles.alert}>
              <span style={styles.alertDot} />
              <span>{err}</span>
            </div>
          )}

          {ok && (
            <div style={styles.success}>
              <span style={styles.successDot} />
              <span>{ok}</span>
            </div>
          )}

          <form onSubmit={onSubmit} style={styles.form}>
            <label style={styles.label}>Nouveau mot de passe</label>
            <input
              style={styles.input}
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              disabled={disabled}
              required
            />

            <label style={{ ...styles.label, marginTop: 12 }}>Confirmer</label>
            <input
              style={styles.input}
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              disabled={disabled}
              required
            />

            <button type="submit" disabled={disabled} style={styles.primaryBtn}>
              {loading ? "Mise à jour..." : "Changer le mot de passe"} <span style={{ marginLeft: 8 }}>→</span>
            </button>

            <button
              type="button"
              disabled={loading}
              style={styles.secondaryBtn}
              onClick={() => router.push(`/login?next=${encodeURIComponent(nextPath)}`)}
            >
              Retour à la connexion
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: { minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 20, background: "#0b1220", position: "relative" },
  bg: { position: "absolute", inset: 0, background:
    "radial-gradient(1000px 600px at 20% 20%, rgba(99,102,241,.35), transparent 60%)," +
    "radial-gradient(900px 500px at 80% 30%, rgba(16,185,129,.25), transparent 60%)," +
    "radial-gradient(900px 700px at 60% 90%, rgba(56,189,248,.18), transparent 60%)",
  },
  shell: { position: "relative", width: "100%", maxWidth: 560 },
  card: { borderRadius: 18, padding: 22, background: "rgba(255,255,255,.95)", border: "1px solid rgba(255,255,255,.35)", boxShadow: "0 20px 60px rgba(0,0,0,.35)" },
  title: { margin: 0, fontSize: 22, color: "#0b1220" },
  subtitle: { margin: "8px 0 18px", fontSize: 13, color: "rgba(11,18,32,.65)" },
  form: { display: "flex", flexDirection: "column" },
  label: { fontSize: 12, color: "rgba(11,18,32,.70)", marginBottom: 6 },
  input: { border: "1px solid rgba(11,18,32,.14)", borderRadius: 12, padding: "12px 12px", outline: "none", fontSize: 14 },
  primaryBtn: { marginTop: 14, border: "none", borderRadius: 12, padding: "12px 14px", cursor: "pointer", background: "linear-gradient(135deg, #4f46e5, #06b6d4)", color: "#fff", fontWeight: 700, fontSize: 14 },
  secondaryBtn: { marginTop: 10, border: "1px solid rgba(11,18,32,.14)", borderRadius: 12, padding: "12px 14px", cursor: "pointer", background: "#fff", fontWeight: 700, fontSize: 14 },
  alert: { display: "flex", gap: 10, alignItems: "center", padding: "10px 12px", borderRadius: 12, background: "rgba(239,68,68,.08)", border: "1px solid rgba(239,68,68,.25)", color: "#b91c1c", fontSize: 13, marginBottom: 12 },
  alertDot: { width: 8, height: 8, borderRadius: 99, background: "#ef4444" },
  success: { display: "flex", gap: 10, alignItems: "center", padding: "10px 12px", borderRadius: 12, background: "rgba(16,185,129,.10)", border: "1px solid rgba(16,185,129,.25)", color: "#065f46", fontSize: 13, marginBottom: 12 },
  successDot: { width: 8, height: 8, borderRadius: 99, background: "#10b981" },
};
