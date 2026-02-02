"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";

export default function ForgotPasswordPage() {
  const router = useRouter();
  const params = useSearchParams();

  const initialEmail = params.get("email") || "";
  const nextPath = useMemo(() => params.get("next") || "/login", [params]);

  const [email, setEmail] = useState(initialEmail);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    setOk(null);
    setLoading(true);

    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email }),
      });

      if (!res.ok) {
        const text = await res.text().catch(() => "");
        let detail = "";

        try {
          detail = JSON.parse(text)?.detail || "";
        } catch {
          detail = text;
        }

        if (detail === "EMAIL_NOT_FOUND") {
          throw new Error("Aucun compte n’est associé à cette adresse email.");
        }

        if (detail === "EMAIL_NOT_ACTIVE") {
          throw new Error(
            "Ce compte n’est pas encore activé ou vérifié. Veuillez contacter l’administrateur."
          );
        }

        if (detail === "NO_PASSWORD_SET") {
          throw new Error(
            "Ce compte utilise uniquement la connexion Google. Veuillez vous connecter avec « Continuer avec Google »."
          );
        }

        throw new Error(
          "Impossible d’envoyer le lien de réinitialisation du mot de passe. Veuillez réessayer."
        );
      }

      setOk("Un lien de réinitialisation a été envoyé à votre adresse email.");
      setTimeout(() => router.replace(nextPath), 2500);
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
          <div style={styles.cardHeader}>
            <h1 style={styles.title}>Mot de passe oublié</h1>
            <p style={styles.subtitle}>
              Entrez votre email, et nous vous enverrons un lien pour réinitialiser votre mot de passe.
            </p>
          </div>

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

            <button disabled={loading} type="submit" style={styles.primaryBtn}>
              {loading ? "Envoi..." : "Envoyer le lien"}
              <span style={{ marginLeft: 8 }}>→</span>
            </button>

            <button
              type="button"
              onClick={() => router.push(`/login?next=${encodeURIComponent(nextPath)}`)}
              style={styles.secondaryBtn}
              disabled={loading}
            >
              Retour à la connexion
            </button>
          </form>

          <div style={styles.smallNote}>
            Astuce : vérifiez vos spams si vous ne recevez rien après quelques minutes.
          </div>
        </div>
      </div>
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
    maxWidth: 560,
    display: "grid",
    gap: 18,
    alignItems: "stretch",
  },
  card: {
    borderRadius: 18,
    padding: 22,
    background: "rgba(255,255,255,.95)",
    border: "1px solid rgba(255,255,255,.35)",
    boxShadow: "0 20px 60px rgba(0,0,0,.35)",
  },
  cardHeader: { marginBottom: 14 },
  title: { margin: 0, fontSize: 22, color: "#0b1220" },
  subtitle: { margin: "8px 0 0", fontSize: 13, color: "rgba(11,18,32,.65)", lineHeight: 1.4 },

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

  success: {
    display: "flex",
    gap: 10,
    alignItems: "center",
    padding: "10px 12px",
    borderRadius: 12,
    background: "rgba(16,185,129,.10)",
    border: "1px solid rgba(16,185,129,.25)",
    color: "#065f46",
    fontSize: 13,
    marginBottom: 12,
  },
  successDot: { width: 8, height: 8, borderRadius: 99, background: "#10b981" },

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

  primaryBtn: {
    marginTop: 14,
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
    marginTop: 10,
    border: "1px solid rgba(11,18,32,.14)",
    borderRadius: 12,
    padding: "12px 14px",
    cursor: "pointer",
    background: "#fff",
    color: "#0b1220",
    fontWeight: 700,
    fontSize: 14,
  },
  smallNote: { marginTop: 14, fontSize: 12, color: "rgba(11,18,32,.55)" },
};
