import { useRef, useState, type SubmitEvent } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";

import { PasswordField } from "../../components/forms/PasswordField";
import { buttonClass, headingClass, inputClass } from "../../components/forms/authStyles";
import { HomeNavigation } from "../../components/navigation/HomeNavigation";
import { useAuth } from "../../contexts/auth";
import { useFlash } from "../../contexts/flash";
import { postForm } from "../../lib/api";

export default function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, refresh } = useAuth();
  const { pushFlash } = useFlash();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  // Guards against a second submit arriving before React disables the button.
  const submittingRef = useRef(false);

  // Optional post-login destination carried in the URL (?next=...).
  const nextUrl = searchParams.get("next") ?? "";

  // Signed-in users never see the login form (matches the old GET /login).
  if (user && !submitting) {
    return <Navigate to="/" replace />;
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current) {
      return;
    }
    submittingRef.current = true;
    setSubmitting(true);

    try {
      const result = await postForm("/api/login", {
        email,
        password,
        remember: remember ? "yes" : "no",
        next: nextUrl,
      });

      if (result.ok) {
        // Refresh the shared session so the header/guards see the new user.
        await refresh();
        pushFlash(result.message ?? "You have been logged in successfully.", "success");
        navigate(result.redirect ?? "/", { replace: true });
      } else {
        const errors = result.errors ?? [result.message ?? "Invalid credentials."];
        errors.forEach((error) => pushFlash(error, "error"));
      }
    } catch {
      pushFlash("Unable to log in. Please try again.", "error");
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-viewport flex-col bg-black font-sans leading-normal text-white">
      <HomeNavigation />

      <main className="m-auto w-full max-w-[420px] px-6 py-12 text-center sm:px-10 sm:py-14">
        <h1 className={headingClass}>Log in</h1>
        <p className="mt-3 text-[15px] text-white/60">Welcome back.</p>

        <form className="mt-8 flex flex-col gap-[18px]" onSubmit={handleSubmit}>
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
            autoComplete="current-password"
            placeholder="Password"
            value={password}
            onChange={setPassword}
            required
          />

          {/* Remember-me toggle: a compact switch instead of a dropdown. */}
          <div className="flex justify-center">
            <button
              type="button"
              role="switch"
              aria-checked={remember}
              onClick={() => setRemember((current) => !current)}
              className="group flex items-center gap-2.5 rounded-full py-1 pl-1 pr-3.5 text-sm text-white/70 transition-colors hover:text-white focus:outline-none"
            >
              <span
                className={`relative h-[22px] w-[38px] rounded-full transition-colors ${
                  remember ? "bg-white" : "bg-white/20"
                }`}
              >
                <span
                  className={`absolute left-[3px] top-[3px] h-4 w-4 rounded-full transition-transform ${
                    remember ? "translate-x-4 bg-black" : "translate-x-0 bg-white"
                  }`}
                />
              </span>
              Remember me
            </button>
          </div>

          <button className={buttonClass} type="submit" disabled={submitting}>
            {submitting ? "Logging in…" : "Log in"}
          </button>
        </form>

        <p className="mt-5 text-sm leading-normal text-white/60">
          New here?{" "}
          <Link to="/signup" className="font-semibold text-white underline-offset-4 hover:underline">
            Create an account
          </Link>
        </p>
      </main>
    </div>
  );
}
