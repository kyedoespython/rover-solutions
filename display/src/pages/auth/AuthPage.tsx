import { useEffect, useState, type SubmitEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { buttonClass, headingClass, inputClass, subtitleClass } from "../../components/forms/authStyles";
import { HomeNavigation } from "../../components/navigation/HomeNavigation";
import { useAuth } from "../../contexts/auth";
import { useFlash } from "../../contexts/flash";
import { postForm } from "../../lib/api";

// Tracks which async action is running so each button can show its own spinner text.
type BusyAction = "send" | "verify" | "logout" | null;

// Router state handed over by the signup page: the address that needs a code
// and, when the code was just sent, its expiry time.
type AuthPageState = {
  email?: string;
  codeExpiresAt?: string | null;
} | null;

// Keep the expiry across a reload so the timer continues instead of restarting.
const EXPIRY_STORAGE_KEY = "festre:auth-code-expiry";

function readStoredExpiry(email: string): number | null {
  if (!email) {
    return null;
  }
  try {
    const raw = sessionStorage.getItem(EXPIRY_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as { email?: string; expiresAt?: number };
    if (parsed.email !== email || typeof parsed.expiresAt !== "number") {
      return null;
    }
    return parsed.expiresAt;
  } catch {
    return null;
  }
}

function storeExpiry(email: string, expiresAt: number) {
  try {
    sessionStorage.setItem(
      EXPIRY_STORAGE_KEY,
      JSON.stringify({ email, expiresAt }),
    );
  } catch {
    // Storage may be unavailable (private mode); the in-memory timer still runs.
  }
}

function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

export default function AuthPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, loading, verified, refresh } = useAuth();
  const { pushFlash } = useFlash();

  // Prefill the email captured at signup so the user can resend without retyping.
  const initialState = location.state as AuthPageState;
  const initialEmail = initialState?.email ?? "";

  const [email, setEmail] = useState(initialEmail);
  const [authCode, setAuthCode] = useState("");
  const [busy, setBusy] = useState<BusyAction>(null);

  // Countdown for the auth code: the time it was sent + 10 minutes.
  const [codeExpiresAt, setCodeExpiresAt] = useState<number | null>(() => {
    if (initialState?.codeExpiresAt) {
      const fromState = new Date(initialState.codeExpiresAt).getTime();
      if (!Number.isNaN(fromState)) {
        return fromState;
      }
    }
    return readStoredExpiry(initialEmail);
  });
  const [remainingMs, setRemainingMs] = useState(() =>
    codeExpiresAt ? Math.max(0, codeExpiresAt - Date.now()) : 0,
  );

  // Tick once a second while a code is pending; stop at zero.
  useEffect(() => {
    if (codeExpiresAt == null) {
      return;
    }
    const timer = window.setInterval(() => {
      setRemainingMs(Math.max(0, codeExpiresAt - Date.now()));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [codeExpiresAt]);

  // Start (or restart) the countdown from the expiry the server reports.
  function startCountdown(expiresAtIso: string | undefined) {
    if (!expiresAtIso) {
      return;
    }
    const expiresAt = new Date(expiresAtIso).getTime();
    if (Number.isNaN(expiresAt)) {
      return;
    }
    setCodeExpiresAt(expiresAt);
    setRemainingMs(Math.max(0, expiresAt - Date.now()));
    storeExpiry(user?.email ?? email, expiresAt);
  }

  // Ask the backend to email a one-time code. Signed-in users are identified by
  // their session; signed-out users by the email they signed up with.
  async function handleSendCode(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("send");

    try {
      const result = await postForm("/api/auth/send-code", { email });

      if (result.ok) {
        pushFlash(result.message ?? "auth code sent to your inbox", "success");
        startCountdown(result.auth_code_expires_at);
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
  async function handleVerify(event: SubmitEvent<HTMLFormElement>) {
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
        // send them to log in now that the email is verified. A signed-in user
        // stays here and the page switches to the verified state.
        if (user) {
          await refresh();
        } else {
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
      <HomeNavigation />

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

            {verified ? (
              <p className="mt-6 rounded-lg border border-white/20 px-4 py-3 text-[15px] text-white/70">
                Your email is verified.
              </p>
            ) : (
              <section className="mt-8 rounded-xl border border-white/20 p-4 text-left">
                <h2 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-white/60">
                  Email verification
                </h2>
                <p className="mt-2 text-[14px] leading-normal text-white/60">
                  Send a code to {user.email}, then enter it below.
                </p>

                <form className="mt-4" onSubmit={handleSendCode}>
                  <button className={buttonClass} type="submit" disabled={busy === "send"}>
                    {busy === "send" ? "Sending…" : "Send auth code"}
                  </button>
                  {codeExpiresAt != null && (
                    <p
                      role="timer"
                      className={`mt-2 text-center text-[13px] ${
                        remainingMs > 0 ? "text-white/60" : "text-red-400"
                      }`}
                    >
                      {remainingMs > 0
                        ? `Auth code expires in ${formatCountdown(remainingMs)}`
                        : "Your auth code has expired. Send a new one."}
                    </p>
                  )}
                </form>

                <form className="mt-4" onSubmit={handleVerify}>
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
                    {busy === "verify" ? "Verifying…" : "Verify"}
                  </button>
                </form>
              </section>
            )}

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

              {codeExpiresAt != null && (
                <p
                  role="timer"
                  className={`text-center text-[13px] ${
                    remainingMs > 0 ? "text-white/60" : "text-red-400"
                  }`}
                >
                  {remainingMs > 0
                    ? `Auth code expires in ${formatCountdown(remainingMs)}`
                    : "Your auth code has expired. Send a new one."}
                </p>
              )}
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
