"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useI18n } from "@/lib/i18n";

export default function LoginPage() {
  return (
    <Suspense>
      <LoginInner />
    </Suspense>
  );
}

function LoginInner() {
  const { t } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [password, setPassword] = useState("");
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setChecking(true);
    setError(null);
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = (await res.json()) as { ok: boolean; message?: string };
      if (data.ok) {
        const next = searchParams.get("next");
        router.replace(next && next.startsWith("/") ? next : "/");
        router.refresh();
      } else {
        setError(data.message || t.loginFailed);
      }
    } catch {
      setError(t.requestFailed);
    } finally {
      setChecking(false);
    }
  }

  return (
    <main className="page login-page">
      <div className="card login-card">
        <h1>{t.loginTitle}</h1>
        <p className="subtitle">{t.loginDesc}</p>
        <form onSubmit={handleSubmit} className="login-form">
          <label className="screen-filter">
            <span>{t.loginPassword}</span>
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>
          {error && (
            <p className="alert" role="alert">
              {error}
            </p>
          )}
          <button
            type="submit"
            className="btn btn-primary"
            disabled={checking || !password}
          >
            {checking ? t.loginChecking : t.loginSubmit}
          </button>
        </form>
      </div>
    </main>
  );
}
