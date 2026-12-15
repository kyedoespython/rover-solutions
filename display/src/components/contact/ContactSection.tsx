// Contact page content, styled after a clean editorial contact layout: a
// centered heading + email block stacked above a centered form so the whole
// page fits in the viewport without scrolling.
//
// Rendered by the standalone /contact page and posts to /api/contact.
import { useState, type SubmitEvent } from "react";

import { useAuth } from "../../contexts/auth";
import { useFlash } from "../../contexts/flash";
import { postForm } from "../../lib/api";

// Keep client-side limits aligned with the backend validation.
const SUBJECT_MAX_LENGTH = 200;
const MESSAGE_MAX_LENGTH = 5000;

// Public contact address shown above the form.
const CONTACT_EMAIL = "hello@rover-solutions.com";

// Minimal editorial field: transparent with a hairline bottom border.
const fieldClass =
  "w-full border-0 border-b border-white/30 bg-transparent px-0 py-1.5 text-sm text-white placeholder:text-white/40 outline-none transition-colors focus:border-white";

// Centered, stacked contact section sized to fit inside the viewport.
export function ContactSection() {
  const { user } = useAuth();
  const { pushFlash } = useFlash();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);

    // The backend expects a subject; derive one from the visitor's name and
    // fall back to a generic label when both names are left blank.
    const name = [firstName.trim(), lastName.trim()].filter(Boolean).join(" ");
    const subject = name || "Message from the contact form";

    try {
      const result = await postForm("/api/contact", {
        subject,
        message,
        // Signed-in visitors always send from their account address.
        email: user?.email ?? email,
      });

      if (result.ok) {
        // Show the inline confirmation and reset the form.
        setSubmitted(true);
        setFirstName("");
        setLastName("");
        setMessage("");
      } else {
        const errors = result.errors ?? [
          result.message ?? "Unable to send your message. Please try again.",
        ];
        errors.forEach((error) => pushFlash(error, "error"));
      }
    } catch {
      pushFlash("Unable to send your message. Please try again.", "error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="mx-auto w-full max-w-xl text-center text-white">
      {/* Hero heading stacked above the contact details and form. */}
      <h2 className="text-[26px] font-semibold leading-[1.05] tracking-tight sm:text-[32px] lg:text-[38px]">
        Hello.
        <br />
        Let&apos;s work together
        <br />
        on your next project.
      </h2>

      {/* Email-first call to action. */}
      <p className="mt-3 text-xs text-white/60 sm:mt-4 sm:text-sm">
        For questions and project inquiries, please email:
      </p>
      <a
        href={`mailto:${CONTACT_EMAIL}`}
        className="mt-1 inline-block text-lg font-semibold text-white underline-offset-4 hover:underline sm:text-xl lg:text-2xl"
      >
        {CONTACT_EMAIL}
      </a>
      <p className="mt-2 text-xs text-white/60 sm:mt-3 sm:text-sm">
        or send a message via this form
      </p>

      {/* Contact form: centered below the text. */}
      <form
        className="mx-auto mt-4 flex w-full max-w-md flex-col gap-3 text-left sm:mt-5 sm:gap-4"
        onSubmit={handleSubmit}
      >
        <div className="grid grid-cols-2 gap-3 sm:gap-4">
          <label className="flex min-w-0 flex-col gap-1 text-xs text-white/60">
            First Name
            <input
              className={fieldClass}
              type="text"
              name="first_name"
              autoComplete="given-name"
              value={firstName}
              onChange={(event) => setFirstName(event.target.value)}
              maxLength={SUBJECT_MAX_LENGTH}
            />
          </label>
          <label className="flex min-w-0 flex-col gap-1 text-xs text-white/60">
            Last Name
            <input
              className={fieldClass}
              type="text"
              name="last_name"
              autoComplete="family-name"
              value={lastName}
              onChange={(event) => setLastName(event.target.value)}
              maxLength={SUBJECT_MAX_LENGTH}
            />
          </label>
        </div>

        <label className="flex flex-col gap-1 text-xs text-white/60">
          Email
          <input
            className={fieldClass}
            type="email"
            name="email"
            autoComplete="email"
            value={user?.email ?? email}
            onChange={(event) => setEmail(event.target.value)}
            readOnly={Boolean(user)}
          />
        </label>

        <label className="flex flex-col gap-1 text-xs text-white/60">
          Write a message
          <textarea
            className={`${fieldClass} min-h-[72px] resize-none`}
            name="message"
            maxLength={MESSAGE_MAX_LENGTH}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            required
          />
        </label>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            className="rounded-full bg-white px-8 py-2.5 text-sm font-semibold text-black transition-opacity hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-50"
            type="submit"
            disabled={submitting}
          >
            {submitting ? "Sending…" : "Submit"}
          </button>
          {submitted && (
            <p className="text-sm font-semibold text-white">
              Thanks for submitting!
            </p>
          )}
        </div>
      </form>
    </section>
  );
}
