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
    "h-11 w-full rounded-md border border-[rgba(28,38,33,0.16)] bg-[#f4f1ea] px-3 text-[#1a221e] outline-none transition-colors placeholder:text-[#6f7d76] focus-visible:border-[#2d5a43] focus-visible:ring-1 focus-visible:ring-[#2d5a43]";
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#f4f1ea] p-4 text-[#1a221e]">
      <form
        onSubmit={submit}
        method="post"
        className="w-full max-w-sm space-y-4 rounded-lg border border-[rgba(28,38,33,0.16)] bg-[#fbfaf7] p-6 shadow-sm"
      >
        <h1 className="text-xl font-semibold text-[#1a221e]">Open portal</h1>
        <label className="block text-sm text-[#4a5751]">
          Email
          <input name="email" type="email" autoComplete="username" required className={`${field} mt-1`} />
        </label>
        <label className="block text-sm text-[#4a5751]">
          Password
          <input name="password" type="password" autoComplete="current-password" required className={`${field} mt-1`} />
        </label>
        {error && (
          <p role="alert" className="text-sm text-[#b03a2e]">
            {error}
          </p>
        )}
        <button
          disabled={busy}
          className="h-11 w-full rounded-md bg-[#2d5a43] font-medium text-[#fbfaf7] transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2d5a43] disabled:opacity-50"
        >
          {busy ? "Signing in" : "Sign in"}
        </button>
      </form>
    </main>
  );
}
