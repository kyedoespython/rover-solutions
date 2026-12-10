import { useState, type SubmitEvent } from "react";
import { Navigate, useNavigate } from "react-router-dom";

import { buttonClass, headingClass, inputClass } from "../../components/forms/authStyles";
import { HomeNavigation } from "../../components/navigation/HomeNavigation";
import { useAuth } from "../../contexts/auth";
import { useFlash } from "../../contexts/flash";
import { useTheme } from "../../contexts/theme";
import { postForm } from "../../lib/api";

export default function SettingsPage() {
  const navigate = useNavigate();
  const { user, loading, verified, refresh } = useAuth();
  const { pushFlash } = useFlash();
  const { theme, setTheme } = useTheme();
  const [busy, setBusy] = useState<"code" | "logout" | null>(null);

  // Change-password form state.
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordBusy, setPasswordBusy] = useState(false);

  // Change-email form state (two-step: request a code, then confirm it).
  const [newEmail, setNewEmail] = useState("");
  const [emailCode, setEmailCode] = useState("");
  const [emailBusy, setEmailBusy] = useState<"request" | "confirm" | null>(null);

  if (loading) {
    return (
      <div className="flex min-h-viewport flex-col bg-black font-sans leading-normal text-white">
        <HomeNavigation />
        <main className="m-auto w-full max-w-[560px] px-6 py-12 text-center sm:px-10 sm:py-14">
          <p className="text-white/60">Loading your settings…</p>
        </main>
      </div>
    );
  }

  // Settings are account-specific; send signed-out visitors to log in.
  if (!user) {
    return <Navigate to="/login" replace />;
  }

  // Captured for the handlers below (TypeScript does not narrow across them).
  const email = user.email;

  async function handleGenerateCode() {
    // Backstop for the UI: a verified account never needs another code.
    if (verified) {
      pushFlash("Your email is already verified.", "error");
      return;
    }

    setBusy("code");
    try {
      const result = await postForm("/api/auth/send-code", {
        email,
      });

      if (result.ok) {
        pushFlash(
          result.message ?? "auth code sent to your inbox",
          "success",
        );
        // Take the user to the auth page, carrying the fresh expiry so the
        // countdown starts immediately.
        navigate("/auth", {
          state: {
            email,
            codeExpiresAt: result.auth_code_expires_at,
          },
        });
        return;
      }

      const errors = result.errors ?? [
        result.message ?? "Unable to send an auth code.",
      ];
      errors.forEach((error) => pushFlash(error, "error"));
      // Another tab may have verified the account while this page was open.
      if (errors.some((error) => /already verified/i.test(error))) {
        await refresh();
      }
    } catch {
      pushFlash("Unable to send an auth code. Please try again.", "error");
    } finally {
      setBusy(null);
    }
  }

  async function handleLogout() {
    setBusy("logout");
    try {
      const result = await postForm("/api/auth/logout", {});

      if (result.ok) {
        await refresh();
        pushFlash(result.message ?? "You have been logged out.", "success");
        navigate("/", { replace: true });
      } else {
        const errors = result.errors ?? [
          result.message ?? "Unable to log out.",
        ];
        errors.forEach((error) => pushFlash(error, "error"));
      }
    } catch {
      pushFlash("Unable to log out. Please try again.", "error");
    } finally {
      setBusy(null);
    }
  }

  async function handleChangePassword(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (newPassword !== confirmPassword) {
      pushFlash("New passwords do not match.", "error");
      return;
    }

    setPasswordBusy(true);
    try {
      const result = await postForm("/api/settings/change-password", {
        current_password: currentPassword,
        new_password: newPassword,
      });

      if (result.ok) {
        pushFlash(result.message ?? "Your password has been updated.", "success");
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
      } else {
        const errors = result.errors ?? [
          result.message ?? "Unable to update your password.",
        ];
        errors.forEach((error) => pushFlash(error, "error"));
      }
    } catch {
      pushFlash("Unable to update your password. Please try again.", "error");
    } finally {
      setPasswordBusy(false);
    }
  }

  async function handleRequestEmailChange(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setEmailBusy("request");
    try {
      const result = await postForm("/api/settings/request-email-change", {
        new_email: newEmail,
      });

      if (result.ok) {
        pushFlash(
          result.message ?? "A code has been sent to your new address.",
          "success",
        );
      } else {
        const errors = result.errors ?? [
          result.message ?? "Unable to send the code.",
        ];
        errors.forEach((error) => pushFlash(error, "error"));
      }
    } catch {
      pushFlash("Unable to send the code. Please try again.", "error");
    } finally {
      setEmailBusy(null);
    }
  }

  async function handleConfirmEmailChange(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setEmailBusy("confirm");
    try {
      const result = await postForm("/api/settings/confirm-email-change", {
        code: emailCode,
      });

      if (result.ok) {
        pushFlash(
          result.message ?? "Your email address has been updated.",
          "success",
        );
        setNewEmail("");
        setEmailCode("");
        // Re-read the session so the new email shows immediately.
        await refresh();
      } else {
        const errors = result.errors ?? [
          result.message ?? "Unable to confirm the code.",
        ];
        errors.forEach((error) => pushFlash(error, "error"));
      }
    } catch {
      pushFlash("Unable to confirm the code. Please try again.", "error");
    } finally {
      setEmailBusy(null);
    }
  }

  return (
    <div className="flex min-h-viewport flex-col bg-black font-sans leading-normal text-white">
      <HomeNavigation />

      <main className="m-auto w-full max-w-[560px] px-6 py-12 text-left sm:px-10 sm:py-14">
        <h1 className={headingClass}>Settings</h1>
        <p className="mt-3 text-[15px] text-white/60">
          Manage your account and email verification.
        </p>

        {/* Account details. */}
        <section className="mt-8 overflow-hidden rounded-xl border border-white/20">
          <h2 className="border-b border-white/20 px-4 py-3 text-[12px] font-semibold uppercase tracking-[0.14em] text-white/50">
            Account
          </h2>
          <dl className="px-4">
            <div className="flex justify-between gap-4 border-b border-white/10 py-3.5 text-[15px]">
              <dt className="font-semibold text-white/80">Username</dt>
              <dd className="break-all text-white/60">{user.username}</dd>
            </div>
            <div className="flex justify-between gap-4 py-3.5 text-[15px]">
              <dt className="font-semibold text-white/80">Email</dt>
              <dd className="break-all text-white/60">{user.email}</dd>
            </div>
          </dl>
        </section>

        {/* Appearance. */}
        <section className="mt-6 overflow-hidden rounded-xl border border-white/20">
          <h2 className="border-b border-white/20 px-4 py-3 text-[12px] font-semibold uppercase tracking-[0.14em] text-white/50">
            Page layout
          </h2>
          <div className="px-4 py-4">
            <p className="text-[14px] leading-normal text-white/60">
              Choose how Festre looks on this device. Dark is the default.
            </p>
            <div
              role="group"
              aria-label="Colour theme"
              className="mt-4 grid grid-cols-2 gap-2 rounded-lg border border-white/20 p-1"
            >
              <button
                type="button"
                onClick={() => setTheme("dark")}
                aria-pressed={theme === "dark"}
                className={`rounded-md px-4 py-2.5 text-sm font-semibold transition-colors ${
                  theme === "dark"
                    ? "bg-white text-black"
                    : "text-white/60 hover:text-white"
                }`}
              >
                Dark
              </button>
              <button
                type="button"
                onClick={() => setTheme("light")}
                aria-pressed={theme === "light"}
                className={`rounded-md px-4 py-2.5 text-sm font-semibold transition-colors ${
                  theme === "light"
                    ? "bg-white text-black"
                    : "text-white/60 hover:text-white"
                }`}
              >
                Light
              </button>
            </div>
          </div>
        </section>

        {/* Email verification. */}
        <section className="mt-6 overflow-hidden rounded-xl border border-white/20">
          <h2 className="border-b border-white/20 px-4 py-3 text-[12px] font-semibold uppercase tracking-[0.14em] text-white/50">
            Authentication
          </h2>
          <div className="px-4 py-4">
            <p className="text-[12px] uppercase tracking-[0.14em] text-white/40">
              Status
            </p>
            <p className="mt-1 text-[15px] font-semibold">
              {verified ? "Authenticated" : "Not authenticated"}
            </p>

            {verified ? (
              <p className="mt-3 text-[14px] leading-normal text-white/60">
                Your email is verified. No further auth code is needed.
              </p>
            ) : (
              <>
                <p className="mt-3 text-[14px] leading-normal text-white/60">
                  We'll email a one-time code to {user.email}. Enter it on the
                  authentication page to verify your account.
                </p>
                <div className="mt-4">
                  <button
                    type="button"
                    onClick={() => void handleGenerateCode()}
                    disabled={busy !== null}
                    className={buttonClass}
                  >
                    {busy === "code" ? "Sending…" : "Generate auth code"}
                  </button>
                </div>
              </>
            )}
          </div>
        </section>

        {/* Security: change password. */}
        <section className="mt-6 overflow-hidden rounded-xl border border-white/20">
          <h2 className="border-b border-white/20 px-4 py-3 text-[12px] font-semibold uppercase tracking-[0.14em] text-white/50">
            Security
          </h2>
          <form className="px-4 py-4" onSubmit={handleChangePassword}>
            <p className="text-[14px] leading-normal text-white/60">
              Choose a new password. Your current password is required to confirm.
            </p>
            <div className="mt-4 flex flex-col gap-3">
              <input
                className={inputClass}
                type="password"
                name="current_password"
                autoComplete="current-password"
                placeholder="Current password"
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
                required
              />
              <input
                className={inputClass}
                type="password"
                name="new_password"
                autoComplete="new-password"
                placeholder="New password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                required
              />
              <input
                className={inputClass}
                type="password"
                name="confirm_password"
                autoComplete="new-password"
                placeholder="Confirm new password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                required
              />
            </div>
            <button
              className={`${buttonClass} mt-4`}
              type="submit"
              disabled={passwordBusy}
            >
              {passwordBusy ? "Updating…" : "Change password"}
            </button>
          </form>
        </section>

        {/* Email: change the account address with two-step confirmation. */}
        <section className="mt-6 overflow-hidden rounded-xl border border-white/20">
          <h2 className="border-b border-white/20 px-4 py-3 text-[12px] font-semibold uppercase tracking-[0.14em] text-white/50">
            Email
          </h2>
          <div className="px-4 py-4">
            <p className="text-[14px] leading-normal text-white/60">
              Change the address we use to reach you. We'll email a code to the
              new address to confirm it.
            </p>
            <form className="mt-4 flex flex-col gap-3" onSubmit={handleRequestEmailChange}>
              <input
                className={inputClass}
                type="email"
                name="new_email"
                autoComplete="email"
                placeholder="New email address"
                value={newEmail}
                onChange={(event) => setNewEmail(event.target.value)}
                required
              />
              <button
                className={buttonClass}
                type="submit"
                disabled={emailBusy !== null}
              >
                {emailBusy === "request" ? "Sending…" : "Send code"}
              </button>
            </form>
            <form className="mt-4 flex flex-col gap-3" onSubmit={handleConfirmEmailChange}>
              <input
                className={inputClass}
                type="text"
                name="code"
                inputMode="numeric"
                placeholder="Confirmation code"
                value={emailCode}
                onChange={(event) => setEmailCode(event.target.value)}
                required
              />
              <button
                className={buttonClass}
                type="submit"
                disabled={emailBusy !== null}
              >
                {emailBusy === "confirm" ? "Confirming…" : "Confirm email change"}
              </button>
            </form>
          </div>
        </section>

        {/* Session. */}
        <section className="mt-6 overflow-hidden rounded-xl border border-white/20">
          <h2 className="border-b border-white/20 px-4 py-3 text-[12px] font-semibold uppercase tracking-[0.14em] text-white/50">
            Session
          </h2>
          <div className="px-4 py-4">
            <p className="text-[14px] text-white/60">
              Log out of this device when you are finished.
            </p>
            <button
              type="button"
              onClick={() => void handleLogout()}
              disabled={busy !== null}
              className="mt-4 w-full rounded-lg border border-white/40 px-6 py-3.5 text-base font-semibold text-white transition-colors hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy === "logout" ? "Logging out…" : "Log out"}
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}
