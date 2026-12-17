import { useState, type SubmitEvent } from "react";
import { Navigate, useNavigate } from "react-router-dom";

import { HomeNavigation } from "../../components/navigation/HomeNavigation";
import { useAuth } from "../../contexts/auth";
import { useFlash } from "../../contexts/flash";
import { useTheme } from "../../contexts/theme";
import { useVoiceAssistant } from "../../contexts/voiceAssistant";
import { postForm } from "../../lib/api";

const fieldClass =
  "w-full rounded-xl bg-black/[0.04] px-4 py-3 text-sm text-black placeholder:text-black/35 outline-none transition-colors focus:bg-black/[0.07]";
const primaryButtonClass =
  "rounded-xl bg-black px-5 py-3 text-sm font-semibold text-white transition-opacity hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-50";
const quietButtonClass =
  "rounded-xl bg-black/[0.06] px-5 py-3 text-sm font-semibold text-black transition-colors hover:bg-black/10 disabled:cursor-not-allowed disabled:opacity-50";

type SectionId =
  | "account"
  | "appearance"
  | "assistant"
  | "verification"
  | "security"
  | "email"
  | "session";

const SETTINGS_SECTIONS: { id: SectionId; label: string }[] = [
  { id: "account", label: "Account" },
  { id: "appearance", label: "Appearance" },
  { id: "assistant", label: "Voice Assistant" },
  { id: "verification", label: "Email verification" },
  { id: "security", label: "Security" },
  { id: "email", label: "Email address" },
  { id: "session", label: "Session" },
];

const panelHeadingClass =
  "text-xl font-semibold tracking-[-0.01em] text-black sm:text-2xl";
const panelDescriptionClass =
  "mt-2 max-w-xl text-sm leading-relaxed text-black/55";
const detailLabelClass =
  "text-[11px] font-semibold uppercase tracking-wide text-black/40";

function formatAuthenticatedAt(value: string | null): string | null {
  if (!value) {
    return null;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return date.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export default function SettingsPage() {
  const navigate = useNavigate();
  const { user, loading, verified, authenticatedAt, refresh } = useAuth();
  const { pushFlash } = useFlash();
  const { theme, setTheme } = useTheme();
  const {
    enabled: voiceAssistantEnabled,
    setEnabled: setVoiceAssistantEnabled,
  } = useVoiceAssistant();
  const [busy, setBusy] = useState<"code" | "logout" | null>(null);
  const [activeSection, setActiveSection] = useState<SectionId>("account");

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
      <div className="flex min-h-viewport flex-col bg-white font-sans leading-normal text-black">
        <HomeNavigation />
        <main className="m-auto w-full max-w-[760px] px-5 py-12 text-center sm:px-8 sm:py-14">
          <p className="text-black/50">Loading your settings…</p>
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
  const formattedAuthenticatedAt = formatAuthenticatedAt(authenticatedAt);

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
    <div className="flex min-h-viewport flex-col bg-white font-sans leading-normal text-black">
      <HomeNavigation />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 pt-10 text-left sm:px-6 sm:pt-12 lg:px-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-cambria text-[32px] font-semibold tracking-[-0.02em] text-black sm:text-[40px]">
              Settings
            </h1>
            <p className="mt-2 text-[15px] text-black/55">
              Manage your account, security, and preferences.
            </p>
          </div>
          <span
            className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
              verified
                ? "bg-black text-white"
                : "bg-black/[0.07] text-black/60"
            }`}
          >
            {verified ? "Email verified" : "Verification pending"}
          </span>
        </header>

        <div className="mt-10 flex flex-col gap-8 lg:flex-row lg:gap-14">
          <aside className="lg:sticky lg:top-24 lg:w-52 lg:shrink-0 lg:self-start">
            <nav
              aria-label="Settings sections"
              className="flex gap-1 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:flex-col lg:overflow-visible lg:pb-0"
            >
              {SETTINGS_SECTIONS.map((section) => (
                <button
                  key={section.id}
                  type="button"
                  onClick={() => setActiveSection(section.id)}
                  aria-pressed={activeSection === section.id}
                  className={`whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors ${
                    activeSection === section.id
                      ? "bg-black text-white"
                      : "text-black/55 hover:bg-black/[0.04] hover:text-black"
                  }`}
                >
                  {section.label}
                </button>
              ))}
            </nav>
          </aside>

          <div className="min-w-0 flex-1">
            {activeSection === "account" && (
              <section aria-labelledby="account-heading">
                <h2 id="account-heading" className={panelHeadingClass}>
                  Account
                </h2>
                <p className={panelDescriptionClass}>
                  Your basic profile details.
                </p>
                <dl className="mt-8 grid gap-6 sm:grid-cols-2">
                  <div>
                    <dt className={detailLabelClass}>Username</dt>
                    <dd className="mt-1.5 break-all text-base font-semibold text-black">
                      {user.username}
                    </dd>
                  </div>
                  <div>
                    <dt className={detailLabelClass}>Email</dt>
                    <dd className="mt-1.5 break-all text-base font-semibold text-black">
                      {user.email}
                    </dd>
                  </div>
                </dl>
              </section>
            )}

            {activeSection === "appearance" && (
              <section aria-labelledby="appearance-heading" className="max-w-xl">
                <h2 id="appearance-heading" className={panelHeadingClass}>
                  Appearance
                </h2>
                <p className={panelDescriptionClass}>
                  Choose how Festre looks on this device. Dark is the default.
                </p>
                <div
                  role="group"
                  aria-label="Colour theme"
                  className="mt-8 grid max-w-xs grid-cols-2 gap-1 rounded-xl bg-black/[0.05] p-1"
                >
                  <button
                    type="button"
                    onClick={() => setTheme("dark")}
                    aria-pressed={theme === "dark"}
                    className={`rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors ${
                      theme === "dark"
                        ? "bg-black text-white"
                        : "text-black/55 hover:text-black"
                    }`}
                  >
                    Dark
                  </button>
                  <button
                    type="button"
                    onClick={() => setTheme("light")}
                    aria-pressed={theme === "light"}
                    className={`rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors ${
                      theme === "light"
                        ? "bg-black text-white"
                        : "text-black/55 hover:text-black"
                    }`}
                  >
                    Light
                  </button>
                </div>
              </section>
            )}

            {activeSection === "assistant" && (
              <section aria-labelledby="assistant-heading" className="max-w-xl">
                <h2 id="assistant-heading" className={panelHeadingClass}>
                  Voice Assistant
                </h2>
                <p className={panelDescriptionClass}>
                  Speak a command and Festre opens the page that best matches
                  its topic. When enabled, a blue microphone icon appears in the
                  center of the top navigation. Click the icon to record a
                  command; stopping turns the assistant back off and removes
                  the icon.
                </p>
                <div className="mt-8 flex items-center gap-3">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={voiceAssistantEnabled}
                    aria-label="Voice Assistant"
                    onClick={() => {
                      const next = !voiceAssistantEnabled;
                      setVoiceAssistantEnabled(next);
                      pushFlash(
                        next
                          ? "Voice assistant enabled."
                          : "Voice assistant disabled.",
                        "success",
                      );
                    }}
                    className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                      voiceAssistantEnabled
                        ? "bg-blue-600"
                        : "bg-black/15"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                        voiceAssistantEnabled
                          ? "translate-x-6"
                          : "translate-x-1"
                      }`}
                    />
                  </button>
                  <span className="text-sm font-semibold text-black">
                    {voiceAssistantEnabled ? "Enabled" : "Disabled"}
                  </span>
                </div>
              </section>
            )}

            {activeSection === "verification" && (
              <section aria-labelledby="verification-heading" className="max-w-xl">
                <h2 id="verification-heading" className={panelHeadingClass}>
                  Email verification
                </h2>
                <p className={panelDescriptionClass}>
                  {verified
                    ? "Your email is verified. No further auth code is needed."
                    : `We'll email a one-time code to ${user.email}. Enter it on the authentication page to verify your account.`}
                </p>
                <div className="mt-8 flex items-center gap-2.5">
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      verified ? "bg-black" : "bg-black/25"
                    }`}
                    aria-hidden="true"
                  />
                  <span className="text-sm font-semibold text-black">
                    {verified ? "Authenticated" : "Not authenticated"}
                  </span>
                </div>
                {verified && (
                  <dl className="mt-6 rounded-xl bg-black/[0.04] px-4 py-3.5">
                    <dt className={detailLabelClass}>Authenticated at</dt>
                    <dd className="mt-1.5 text-base font-semibold text-black">
                      {formattedAuthenticatedAt && authenticatedAt ? (
                        <time dateTime={authenticatedAt}>
                          {formattedAuthenticatedAt}
                        </time>
                      ) : (
                        "Timestamp not recorded"
                      )}
                    </dd>
                  </dl>
                )}
                {!verified && (
                  <button
                    type="button"
                    onClick={() => void handleGenerateCode()}
                    disabled={busy !== null}
                    className={`${primaryButtonClass} mt-6`}
                  >
                    {busy === "code" ? "Sending…" : "Generate auth code"}
                  </button>
                )}
              </section>
            )}

            {activeSection === "security" && (
              <section aria-labelledby="security-heading" className="max-w-xl">
                <h2 id="security-heading" className={panelHeadingClass}>
                  Security
                </h2>
                <p className={panelDescriptionClass}>
                  Choose a new password. Your current password is required to
                  confirm.
                </p>
                <form
                  className="mt-8 flex max-w-md flex-col gap-4"
                  onSubmit={handleChangePassword}
                >
                  <input
                    className={fieldClass}
                    type="password"
                    name="current_password"
                    autoComplete="current-password"
                    placeholder="Current password"
                    value={currentPassword}
                    onChange={(event) => setCurrentPassword(event.target.value)}
                    required
                  />
                  <div className="grid gap-4 sm:grid-cols-2">
                    <input
                      className={fieldClass}
                      type="password"
                      name="new_password"
                      autoComplete="new-password"
                      placeholder="New password"
                      value={newPassword}
                      onChange={(event) => setNewPassword(event.target.value)}
                      required
                    />
                    <input
                      className={fieldClass}
                      type="password"
                      name="confirm_password"
                      autoComplete="new-password"
                      placeholder="Confirm new password"
                      value={confirmPassword}
                      onChange={(event) =>
                        setConfirmPassword(event.target.value)
                      }
                      required
                    />
                  </div>
                  <button
                    className={`${primaryButtonClass} self-start`}
                    type="submit"
                    disabled={passwordBusy}
                  >
                    {passwordBusy ? "Updating…" : "Change password"}
                  </button>
                </form>
              </section>
            )}

            {activeSection === "email" && (
              <section aria-labelledby="email-heading" className="max-w-3xl">
                <h2 id="email-heading" className={panelHeadingClass}>
                  Email address
                </h2>
                <p className={panelDescriptionClass}>
                  Change the address we use to reach you. We'll email a code to
                  the new address to confirm it.
                </p>
                <div className="mt-8 grid gap-8 sm:grid-cols-2">
                  <form
                    className="flex flex-col gap-3"
                    onSubmit={handleRequestEmailChange}
                  >
                    <p className="text-sm font-semibold text-black">
                      1. Send a code to the new address
                    </p>
                    <input
                      className={fieldClass}
                      type="email"
                      name="new_email"
                      autoComplete="email"
                      placeholder="New email address"
                      value={newEmail}
                      onChange={(event) => setNewEmail(event.target.value)}
                      required
                    />
                    <button
                      className={`${primaryButtonClass} self-start`}
                      type="submit"
                      disabled={emailBusy !== null}
                    >
                      {emailBusy === "request" ? "Sending…" : "Send code"}
                    </button>
                  </form>
                  <form
                    className="flex flex-col gap-3"
                    onSubmit={handleConfirmEmailChange}
                  >
                    <p className="text-sm font-semibold text-black">
                      2. Confirm the code
                    </p>
                    <input
                      className={fieldClass}
                      type="text"
                      name="code"
                      inputMode="numeric"
                      placeholder="Confirmation code"
                      value={emailCode}
                      onChange={(event) => setEmailCode(event.target.value)}
                      required
                    />
                    <button
                      className={`${primaryButtonClass} self-start`}
                      type="submit"
                      disabled={emailBusy !== null}
                    >
                      {emailBusy === "confirm"
                        ? "Confirming…"
                        : "Confirm email change"}
                    </button>
                  </form>
                </div>
              </section>
            )}

            {activeSection === "session" && (
              <section aria-labelledby="session-heading" className="max-w-xl">
                <h2 id="session-heading" className={panelHeadingClass}>
                  Session
                </h2>
                <p className={panelDescriptionClass}>
                  Log out of this device when you are finished.
                </p>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  disabled={busy !== null}
                  className={`${quietButtonClass} mt-6`}
                >
                  {busy === "logout" ? "Logging out…" : "Log out"}
                </button>
              </section>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
