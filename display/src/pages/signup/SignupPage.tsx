import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";

import { HomeLink } from "../../components/navigation/HomeLink";
import { useFlash } from "../../contexts/flash";
import { postForm } from "../../lib/api";

// Shared form styling: square black-bordered inputs to match the original design.
const inputClass =
  "w-full rounded-none border border-black bg-white px-3.5 py-[13px] font-[inherit] text-[15px] text-black focus:outline-none focus:ring-1 focus:ring-black";
const buttonClass =
  "mt-2 rounded-none border-0 bg-black px-6 py-3.5 font-[inherit] text-base font-semibold text-white transition-colors duration-200 hover:bg-white hover:text-black hover:shadow-[0_0_0_1px_#000000] disabled:cursor-not-allowed disabled:opacity-[0.65]";

export default function SignupPage() {
  const navigate = useNavigate();
  const { pushFlash } = useFlash();

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);

    try {
      const result = await postForm("/api/signup", { username, email, password });

      if (result.ok) {
        // Account created: tell the user and send them to the login page.
        pushFlash(
          result.message ?? "Your account has been created. You can now log in.",
          "success",
        );
        navigate(result.redirect ?? "/login", { replace: true });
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

  return (
    <div className="flex min-h-screen flex-col bg-white font-sans leading-normal text-black">
      <HomeLink />

      <main className="m-auto w-full max-w-[420px] px-10 py-14 text-center">
        <h1 className="text-[32px] font-bold tracking-[-0.01em]">Create an account</h1>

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
          <input
            className={inputClass}
            type="password"
            id="password"
            name="password"
            autoComplete="new-password"
            placeholder="Password"
            minLength={8}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
          <button className={buttonClass} type="submit" disabled={submitting}>
            {submitting ? "Signing up…" : "Sign up"}
          </button>
        </form>

        <p className="mt-5 text-sm leading-normal">
          Already have an account?{" "}
          <Link to="/login" className="text-black no-underline">
            Log in
          </Link>
        </p>
      </main>
    </div>
  );
}
