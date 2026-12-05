import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";

import { AuthNavigation } from "../../components/navigation/AuthNavigation";
import { useAuth } from "../../contexts/auth";
import { useFlash } from "../../contexts/flash";
import { postForm } from "../../lib/api";

// Tracks which async action is running so each button can show its own spinner text.
type BusyAction = "send" | "verify" | "logout" | null;

// Shared form styling for the account page's inputs and buttons.
const inputClass =
  "mb-4 w-full rounded-none border border-black bg-white px-3.5 py-[13px] font-[inherit] text-center text-[15px] text-black focus:outline-none focus:ring-1 focus:ring-black";
const buttonClass =
  "inline-block w-full rounded-none border border-black bg-black px-6 py-3.5 font-[inherit] text-base font-semibold text-white transition-colors duration-200 hover:bg-white hover:text-black disabled:cursor-not-allowed disabled:opacity-[0.65]";

export default function AuthPage() {
  const navigate = useNavigate();
  const { user, loading, refresh } = useAuth();
  const { pushFlash } = useFlash();

  const [authCode, setAuthCode] = useState("");
  const [busy, setBusy] = useState<BusyAction>(null);

  // Ask the backend to email a one-time code to the signed-in user.
  async function handleSendCode() {
    setBusy("send");

    try {
      const result = await postForm("/api/auth/send-code", {});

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
      const result = await postForm("/api/auth/verify", { auth_code: authCode });

      if (result.ok) {
        pushFlash(result.message ?? "Authentication successful.", "success");
        setAuthCode("");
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
    <div className="flex min-h-screen flex-col bg-white font-sans leading-normal text-black">
      <AuthNavigation />

      <main className="m-auto w-full max-w-[420px] px-10 py-14 text-center">
        {/* Three states: still loading, signed in (profile + logout), or signed out (code forms). */}
        {loading ? (
          <p>Loading your account…</p>
        ) : user ? (
          <>
            <h1 className="text-[32px] font-bold tracking-[-0.01em]">Your account</h1>
            <p className="mt-3 text-[15px] text-[#555]">You are signed in.</p>

            <dl className="mt-8 border-t border-black text-left">
              <div className="flex justify-between border-b border-black py-3.5 text-[15px]">
                <dt className="font-semibold">Username</dt>
                <dd className="break-all text-[#555]">{user.username}</dd>
              </div>
              <div className="flex justify-between border-b border-black py-3.5 text-[15px]">
                <dt className="font-semibold">Email</dt>
                <dd className="break-all text-[#555]">{user.email}</dd>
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
            <h1 className="text-[32px] font-bold tracking-[-0.01em]">Authentication</h1>
            <p className="mt-3 text-[15px] text-[#555]">You are not signed in.</p>

            <form
              className="mt-8"
              onSubmit={(event) => {
                event.preventDefault();
                void handleSendCode();
              }}
            >
              <button className={buttonClass} type="submit" disabled={busy === "send"}>
                {busy === "send" ? "Sending…" : "Send auth code"}
              </button>
            </form>

            <form className="mt-8" onSubmit={handleVerify}>
              <input
                className={inputClass}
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
