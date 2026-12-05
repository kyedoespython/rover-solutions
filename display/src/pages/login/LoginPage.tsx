import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";

import { HomeLink } from "../../components/navigation/HomeLink";
import { useAuth } from "../../contexts/auth";
import { useFlash } from "../../contexts/flash";
import { postForm } from "../../lib/api";

// Shared form styling: square black-bordered inputs to match the original design.
const inputClass =
  "w-full rounded-none border border-black bg-white px-3.5 py-[13px] font-[inherit] text-[15px] text-black focus:outline-none focus:ring-1 focus:ring-black";
const buttonClass =
  "mt-2 rounded-none border border-black bg-black px-6 py-3.5 font-[inherit] text-base font-semibold text-white transition-colors duration-200 hover:bg-white hover:text-black disabled:cursor-not-allowed disabled:opacity-[0.65]";

export default function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, refresh } = useAuth();
  const { pushFlash } = useFlash();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState("no");
  const [submitting, setSubmitting] = useState(false);

  // Optional post-login destination carried in the URL (?next=...).
  const nextUrl = searchParams.get("next") ?? "";

  // Signed-in users never see the login form (matches the old GET /login).
  if (user && !submitting) {
    return <Navigate to="/" replace />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);

    try {
      const result = await postForm("/api/login", {
        email,
        password,
        remember,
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
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-white font-sans leading-normal text-black">
      <HomeLink />

      <main className="m-auto w-full max-w-[420px] px-10 py-14 text-center">
        <h1 className="text-[32px] font-bold tracking-[-0.01em]">Log in</h1>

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
          <input
            className={inputClass}
            type="password"
            id="password"
            name="password"
            autoComplete="current-password"
            placeholder="Password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
          <select
            className={inputClass}
            name="remember"
            id="remember"
            value={remember}
            onChange={(event) => setRemember(event.target.value)}
          >
            <option value="no">Remember me: No</option>
            <option value="yes">Remember me: Yes</option>
          </select>
          <button className={buttonClass} type="submit" disabled={submitting}>
            {submitting ? "Logging in…" : "Log in"}
          </button>
        </form>

        <p className="mt-5 text-sm leading-normal">
          New here?{" "}
          <Link to="/signup" className="text-black no-underline">
            Create an account
          </Link>
        </p>
      </main>
    </div>
  );
}
