"use client";
import React, { useState } from "react";

export default function LoginPage() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(e.currentTarget);
    const res = await fetch("/api/auth/session", {
      method: "POST",
      headers: { "content-type": "application/json", "x-bp-csrf": "1" },
      body: JSON.stringify({ email: form.get("email"), password: form.get("password") }),
    });
    if (res.ok) window.location.assign("/app");
    else {
      const json = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
      setError(json?.error?.message ?? "Sign in failed");
      setBusy(false);
    }
  }

  const field =
    "h-11 w-full rounded-md border border-white/15 bg-[#0f1417] px-3 text-[#e6eae8] outline-none transition-colors placeholder:text-[#6c7974] focus-visible:border-[#7da88b] focus-visible:ring-1 focus-visible:ring-[#7da88b]";
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#0f1417] p-4 text-[#e6eae8]">
      <form
        onSubmit={submit}
        method="post"
        className="w-full max-w-sm space-y-4 rounded-lg border border-white/10 bg-[#161d21] p-6 shadow-2xl"
      >
        <h1 className="text-xl font-semibold">Open portal</h1>
        <label className="block text-sm">
          Email
          <input name="email" type="email" autoComplete="username" required className={`${field} mt-1`} />
        </label>
        <label className="block text-sm">
          Password
          <input name="password" type="password" autoComplete="current-password" required className={`${field} mt-1`} />
        </label>
        {error && (
          <p role="alert" className="text-sm text-[#d46a4c]">
            {error}
          </p>
        )}
        <button
          disabled={busy}
          className="h-11 w-full rounded-md bg-[#7da88b] font-medium text-[#0f1417] transition-colors hover:bg-[#8fb89b] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7da88b] disabled:opacity-50"
        >
          {busy ? "Signing in" : "Sign in"}
        </button>
      </form>
    </main>
  );
}
