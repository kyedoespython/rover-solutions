import { useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { buttonClass, headingClass, inputClass, subtitleClass } from "../../components/forms/authStyles";
import { AuthNavigation } from "../../components/navigation/AuthNavigation";
import { useAuth } from "../../contexts/auth";
import { useFlash } from "../../contexts/flash";
import { postForm } from "../../lib/api";

// Tracks which async action is running so each button can show its own spinner text.
type BusyAction = "send" | "verify" | "logout" | null;

// Router state handed over by the signup page: the address that needs a code.
type AuthPageState = { email?: string } | null;

export default function AuthPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, loading, refresh } = useAuth();
  const { pushFlash } = useFlash();

  // Prefill the email captured at signup so the user can resend without retyping.
  const [email, setEmail] = useState(
    (location.state as AuthPageState)?.email ?? "",
  );
  const [authCode, setAuthCode] = useState("");
  const [busy, setBusy] = useState<BusyAction>(null);

  // Ask the backend to email a one-time code. Signed-in users are identified by
  // their session; signed-out users by the email they signed up with.
  async function handleSendCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("send");

    try {
      const result = await postForm("/api/auth/send-code", { email });

      if (result.ok) {
        pushFlash(result.message ?? "auth code sent to your inbox", "success");
      } else {
        const errors = result.errors ?? [
          result.message ?? "Unable to send an auth code.",
        ];
        errors.forEach((error) => pushFlash(error, "error"));
      }
    } catch {
      pushFlash("Unable to send an auth code. Please try again.", "error");
    } finally {
      setBusy(null);
    }
  }

  // Submit the entered code for verification.
  async function handleVerify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("verify");

    try {
      const result = await postForm("/api/auth/verify", {
        email,
        auth_code: authCode,
      });

      if (result.ok) {
        pushFlash(result.message ?? "Authentication successful.", "success");
        setAuthCode("");

        // A signed-out user (e.g. straight after signup) has no session yet, so
        // send them to log in now that the email is verified.
        if (!user) {
          navigate("/login", { replace: true });
        }
      } else {
        const errors = result.errors ?? [
          result.message ?? "Invalid auth code.",
        ];
        errors.forEach((error) => pushFlash(error, "error"));
      }
    } catch {
      pushFlash("Unable to verify that code. Please try again.", "error");
    } finally {
      setBusy(null);
    }
  }

  // Clear the server session, then update local auth state and return home.
  async function handleLogout() {
    setBusy("logout");

    try {
      const result = await postForm("/api/auth/logout", {});

      if (result.ok) {
        await refresh();
        pushFlash(result.message ?? "You have been logged out.", "success");
        navigate(result.redirect ?? "/", { replace: true });
      } else {
        const errors = result.errors ?? [result.message ?? "Unable to log out."];
        errors.forEach((error) => pushFlash(error, "error"));
      }
    } catch {
      pushFlash("Unable to log out. Please try again.", "error");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex min-h-viewport flex-col bg-black font-sans leading-normal text-white">
      <AuthNavigation />

      <main className="m-auto w-full max-w-[420px] px-6 py-12 text-center sm:px-10 sm:py-14">
        {/* Three states: still loading, signed in (profile + logout), or signed out (code forms). */}
        {loading ? (
          <p className="text-white/60">Loading your account…</p>
        ) : user ? (
          <>
            <h1 className={headingClass}>Your account</h1>
            <p className={subtitleClass}>You are signed in.</p>

            <dl className="mt-8 border-t border-white/20 text-left">
              <div className="flex justify-between border-b border-white/20 py-3.5 text-[15px]">
                <dt className="font-semibold text-white/80">Username</dt>
                <dd className="break-all text-white/60">{user.username}</dd>
              </div>
              <div className="flex justify-between border-b border-white/20 py-3.5 text-[15px]">
                <dt className="font-semibold text-white/80">Email</dt>
                <dd className="break-all text-white/60">{user.email}</dd>
              </div>
            </dl>

            <form
              className="mt-8"
              onSubmit={(event) => {
                event.preventDefault();
                void handleLogout();
              }}
            >
              <button className={buttonClass} type="submit" disabled={busy === "logout"}>
                {busy === "logout" ? "Logging out…" : "Log out"}
              </button>
            </form>
          </>
        ) : (
          <>
            <h1 className={headingClass}>Authentication</h1>
            <p className={subtitleClass}>
              Enter your email and the auth code we sent you.
            </p>

            <form className="mt-8 flex flex-col gap-[18px]" onSubmit={handleSendCode}>
              <input
                className={inputClass}
                type="email"
                id="email"
                name="email"
                autoComplete="email"
                placeholder="Email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
              <button className={buttonClass} type="submit" disabled={busy === "send"}>
                {busy === "send" ? "Sending…" : "Send auth code"}
              </button>
            </form>

            <form className="mt-8" onSubmit={handleVerify}>
              <input
                className={`${inputClass} text-center`}
                type="text"
                name="auth_code"
                placeholder="Enter your auth code"
                value={authCode}
                onChange={(event) => setAuthCode(event.target.value)}
                required
              />
              <button className={buttonClass} type="submit" disabled={busy === "verify"}>
                {busy === "verify" ? "Verifying…" : "Enter"}
              </button>
            </form>
          </>
        )}
      </main>
    </div>
  );
}
