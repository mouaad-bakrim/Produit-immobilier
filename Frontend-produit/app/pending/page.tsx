"use client";

export default function PendingPage() {
  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-slate-100">
      {/* Decorative background */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 -left-40 h-[420px] w-[420px] rounded-full bg-indigo-600/25 blur-3xl" />
        <div className="absolute -bottom-48 -right-48 h-[520px] w-[520px] rounded-full bg-emerald-500/20 blur-3xl" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_1px_1px,rgba(255,255,255,0.06)_1px,transparent_0)] [background-size:18px_18px] opacity-30" />
      </div>

      <div className="relative mx-auto flex min-h-screen max-w-3xl items-center justify-center px-6 py-14">
        <section className="w-full">
          <div className="rounded-3xl border border-white/10 bg-white/[0.06] p-8 shadow-2xl backdrop-blur-xl sm:p-10">
            {/* Badge */}
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-slate-200">
              <span className="inline-block h-2 w-2 rounded-full bg-amber-400" />
              Demande en cours de validation
            </div>

            {/* Title */}
            <h1 className="mt-6 text-3xl font-semibold tracking-tight sm:text-4xl">
              🎉 Inscription reçue
            </h1>

            {/* Message */}
            <p className="mt-3 text-base leading-relaxed text-slate-300">
              Votre compte est <span className="text-slate-100 font-medium">en attente de validation</span> par
              l’administrateur. Vous recevrez un email dès qu’il sera accepté.
            </p>

            {/* Timeline cards */}
            <div className="mt-8 grid gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <p className="text-xs text-slate-400">Étape 1</p>
                <p className="mt-1 text-sm font-medium">Demande envoyée</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <p className="text-xs text-slate-400">Étape 2</p>
                <p className="mt-1 text-sm font-medium">Vérification admin</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <p className="text-xs text-slate-400">Étape 3</p>
                <p className="mt-1 text-sm font-medium">Activation du compte</p>
              </div>
            </div>

            {/* Actions */}
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <a
                href="/login"
                className="inline-flex items-center justify-center rounded-2xl bg-white px-5 py-3 text-sm font-semibold text-slate-900 shadow-lg shadow-white/10 transition hover:bg-slate-100"
              >
                Retour à l’accueil
              </a>

              <button
                type="button"
                onClick={() => window.close()}
                className="inline-flex items-center justify-center rounded-2xl border border-white/15 bg-white/5 px-5 py-3 text-sm font-semibold text-slate-100 transition hover:bg-white/10"
              >
                Fermer la page
              </button>
            </div>

            {/* Footer hint */}
            <p className="mt-6 text-xs text-slate-400">
              Astuce : vérifiez votre boîte de réception et vos spams. Si besoin, contactez le support.
            </p>
          </div>

          {/* Small footer */}
          <div className="mt-6 text-center text-xs text-slate-500">
            © {new Date().getFullYear()} — Votre application
          </div>
        </section>
      </div>
    </main>
  );
}
