"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertCircle, ArrowRight, CheckCircle2, LoaderCircle, MailCheck } from "lucide-react";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const SERVER_MESSAGES = {
  "Email and verification code are required.": "Saisissez votre adresse e-mail et le code reçu.",
  "The verification code must contain exactly 6 digits.": "Le code doit contenir exactement 6 chiffres.",
  "Account not found.": "Aucun compte ne correspond à cette adresse e-mail.",
  "Email is already verified.": "Cette adresse e-mail est déjà vérifiée. Vous pouvez vous connecter.",
  "No active verification code. Please register again.": "Aucun code actif. Recommencez l’inscription pour recevoir un nouveau code.",
  "Verification code expired. Please register again.": "Ce code a expiré. Recommencez l’inscription pour recevoir un nouveau code.",
  "Incorrect verification code.": "Le code saisi est incorrect. Vérifiez le message reçu et réessayez.",
};

function translateError(message) {
  return SERVER_MESSAGES[message] || "Impossible de vérifier l’adresse e-mail pour le moment. Réessayez.";
}

export default function VerifyEmailForm({ initialEmail = "" }) {
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [verified, setVerified] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;

    const normalizedEmail = email.trim().toLowerCase();
    if (!EMAIL_PATTERN.test(normalizedEmail)) {
      setError("Saisissez une adresse e-mail valide.");
      return;
    }
    if (!/^\d{6}$/.test(code)) {
      setError("Le code doit contenir exactement 6 chiffres.");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      const response = await fetch("/api/auth/verify-email", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: normalizedEmail, code }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        if (response.status === 409 && payload?.message === "Email is already verified.") {
          setVerified(true);
          return;
        }
        throw new Error(translateError(payload?.message));
      }
      setVerified(true);
    } catch (submitError) {
      setError(submitError.message || "Impossible de contacter le serveur. Vérifiez votre connexion.");
    } finally {
      setSubmitting(false);
    }
  }

  if (verified) {
    return (
      <div data-testid="email-verification-success" className="flex flex-col items-center py-2 text-center">
        <div className="mb-4 grid h-16 w-16 place-items-center rounded-2xl bg-[#edf4ef] text-[#2f6b53]">
          <CheckCircle2 size={36} aria-hidden="true" />
        </div>
        <h2 className="mb-2 text-2xl font-bold tracking-tight text-[#1f3128]">Adresse e-mail vérifiée</h2>
        <p className="mb-6 text-sm text-[#6b7a72]">
          Votre compte est activé. Vous pouvez maintenant vous connecter.
        </p>
        <Link
          href="/login"
          className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#2f6b53] px-4 text-[15px] font-semibold text-white transition hover:bg-[#245641] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2f6b53]"
        >
          <span>Aller à la connexion</span>
          <ArrowRight size={18} aria-hidden="true" />
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4" aria-describedby="verify-email-feedback">
      <div id="verify-email-feedback" aria-live="polite">
        {error && (
          <p role="alert" className="flex items-start gap-2 rounded-xl border border-[#e6bfb5] bg-[#fff0ee] px-3.5 py-3 text-sm text-[#a2473e]">
            <AlertCircle size={18} className="mt-px shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </p>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="verification-email" className="text-sm font-semibold text-[#1f3128]">
          Adresse e-mail
        </label>
        <input
          id="verification-email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          required
          value={email}
          onChange={(event) => { setEmail(event.target.value); setError(""); }}
          className="h-11 rounded-xl border border-[#dde4de] bg-white px-3.5 text-[15px] text-[#1f3128] outline-none transition placeholder:text-[#6b7a72] focus:border-[#2f6b53] focus:ring-2 focus:ring-[#2f6b53]/20"
          placeholder="vous@exemple.com"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="verification-code" className="text-sm font-semibold text-[#1f3128]">
          Code de vérification
        </label>
        <input
          id="verification-code"
          name="code"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          required
          value={code}
          onChange={(event) => { setCode(event.target.value.replace(/\D/g, "").slice(0, 6)); setError(""); }}
          className="h-12 rounded-xl border border-[#dde4de] bg-white px-3.5 text-center text-xl tracking-[0.35em] text-[#1f3128] outline-none transition placeholder:text-[#9aa69f] focus:border-[#2f6b53] focus:ring-2 focus:ring-[#2f6b53]/20"
          placeholder="••••••"
          aria-label="Code de vérification à six chiffres"
        />
        <span className="text-xs leading-relaxed text-[#6b7a72]">
          Saisissez les 6 chiffres envoyés à votre adresse e-mail.
        </span>
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="mt-1 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#2f6b53] px-4 text-[15px] font-semibold text-white transition hover:bg-[#245641] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2f6b53] disabled:cursor-wait disabled:opacity-60"
      >
        {submitting ? <LoaderCircle size={18} className="animate-spin" aria-hidden="true" /> : <MailCheck size={18} aria-hidden="true" />}
        {submitting ? "Vérification…" : "Vérifier mon adresse e-mail"}
      </button>

      <p className="text-center text-sm text-[#6b7a72]">
        Code expiré ou introuvable ?{" "}
        <Link href="/register" className="font-semibold text-[#2f6b53] hover:underline">
          Recommencer l’inscription
        </Link>
      </p>
    </form>
  );
}
