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

  const field = "h-11 w-full rounded-md border border-white/20 bg-transparent px-3";
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#030605] p-4 text-white">
      <form onSubmit={submit} method="post" className="w-full max-w-sm space-y-4">
        <h1 className="text-xl font-semibold">Open portal</h1>
        <label className="block text-sm">Email<input name="email" type="email" autoComplete="username" required className={field} /></label>
        <label className="block text-sm">Password<input name="password" type="password" autoComplete="current-password" required className={field} /></label>
        {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
        <button disabled={busy} className="h-11 w-full rounded-md bg-[#00ff88] font-medium text-black disabled:opacity-50">
          {busy ? "Signing in" : "Sign in"}
        </button>
      </form>
    </main>
  );
}
