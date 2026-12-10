import { useState, type SubmitEvent } from "react";
import { Link, useNavigate } from "react-router-dom";

import { PasswordField } from "../../components/forms/PasswordField";
import { buttonClass, headingClass, inputClass } from "../../components/forms/authStyles";
import { HomeNavigation } from "../../components/navigation/HomeNavigation";
import { useFlash } from "../../contexts/flash";
import { postForm } from "../../lib/api";

export default function SignupPage() {
  const navigate = useNavigate();
  const { pushFlash } = useFlash();

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);

    try {
      const result = await postForm("/api/signup", { username, email, password });

      if (result.ok) {
        // Account created: tell the user and send the one-time code straight
        // away so it is already in their inbox on the auth page.
        pushFlash(
          result.message ?? "Your account has been created.",
          "success",
        );
        const codeExpiresAt = await sendAuthCode(email);
        navigate(result.redirect ?? "/auth", {
          replace: true,
          state: { email, codeExpiresAt },
        });
      } else {
        const errors = result.errors ?? [
          result.message ?? "Unable to create an account. Please try again.",
        ];
        errors.forEach((error) => pushFlash(error, "error"));
      }
    } catch {
      pushFlash("Unable to create an account. Please try again.", "error");
    } finally {
      setSubmitting(false);
    }
  }

  // Ask the backend to email the one-time code for this address. The auth page
  // also exposes this, so a failure here is not fatal. Returns the code's
  // expiry so the auth page can show an accurate countdown.
  async function sendAuthCode(address: string): Promise<string | null> {
    try {
      const result = await postForm("/api/auth/send-code", { email: address });

      if (result.ok) {
        pushFlash(result.message ?? "auth code sent to your inbox", "success");
        return result.auth_code_expires_at ?? null;
      }

      const errors = result.errors ?? [
        result.message ?? "Unable to send an auth code.",
      ];
      errors.forEach((error) => pushFlash(error, "error"));
    } catch {
      pushFlash("Unable to send an auth code. Please try again.", "error");
    }
    return null;
  }

  return (
    <div className="flex min-h-viewport flex-col bg-black font-sans leading-normal text-white">
      <HomeNavigation />

      <main className="m-auto w-full max-w-[420px] px-6 py-12 text-center sm:px-10 sm:py-14">
        <h1 className={headingClass}>Create an account</h1>
        <p className="mt-3 text-[15px] text-white/60">
          Start analysing your data out loud.
        </p>

        <form className="mt-8 flex flex-col gap-[18px]" onSubmit={handleSubmit}>
          <input
            className={inputClass}
            type="text"
            id="username"
            name="username"
            autoComplete="username"
            placeholder="Username"
            minLength={3}
            maxLength={32}
            pattern="[A-Za-z0-9_.-]{3,32}"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            required
          />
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
          <PasswordField
            id="password"
            name="password"
            autoComplete="new-password"
            placeholder="Password"
            minLength={8}
            value={password}
            onChange={setPassword}
            required
          />
          <button className={buttonClass} type="submit" disabled={submitting}>
            {submitting ? "Signing up…" : "Sign up"}
          </button>
        </form>

        <p className="mt-5 text-sm leading-normal text-white/60">
          Already have an account?{" "}
          <Link to="/login" className="font-semibold text-white underline-offset-4 hover:underline">
            Log in
          </Link>
        </p>
      </main>
    </div>
  );
}
