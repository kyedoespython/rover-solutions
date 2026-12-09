// Contact section for the home page, styled after a clean editorial contact
// layout: a large centered heading, an email line, then a minimal form.
//
// The standalone /contact page was removed; this section lives on the home page
// as its own centred section and posts to the same /api/contact endpoint.
import { useState, type FormEvent } from "react";

import { useAuth } from "../../contexts/auth";
import { useFlash } from "../../contexts/flash";
import { postForm } from "../../lib/api";

// Keep client-side limits aligned with the backend validation.
const SUBJECT_MAX_LENGTH = 200;
const MESSAGE_MAX_LENGTH = 5000;

// Public contact address shown under the heading.
const CONTACT_EMAIL = "hello@rover-solutions.com";

// Public GitHub profile/repo link shown in the contact footer.
const GITHUB_URL = "https://github.com/kyedoespython/rover-solutions";

// Current year for the copyright line (evaluated once at module load).
const CURRENT_YEAR = new Date().getFullYear();

// Minimal editorial field: transparent with a hairline bottom border.
const fieldClass =
  "w-full border-0 border-b border-white/30 bg-transparent px-0 py-2 text-[15px] text-white placeholder:text-white/40 outline-none transition-colors focus:border-white";

// Contact section rendered further down on the home page.
export function ContactSection() {
  const { user } = useAuth();
  const { pushFlash } = useFlash();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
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
    <section className="mx-auto w-full max-w-[720px] px-6 pb-20 pt-4 text-center sm:px-8">
      {/* Hero heading: split across three lines like the reference layout. */}
      <h2 className="text-[40px] font-semibold leading-[1.05] tracking-tight sm:text-[56px]">
        Hello.
        <br />
        Let&apos;s work together
        <br />
        on your next project.
      </h2>

      {/* Email-first call to action. */}
      <p className="mt-10 text-[15px] text-white/60">
        For questions and project inquiries, please email:
      </p>
      <a
        href={`mailto:${CONTACT_EMAIL}`}
        className="mt-2 inline-block text-[24px] font-semibold text-white underline-offset-4 hover:underline sm:text-[30px]"
      >
        {CONTACT_EMAIL}
      </a>
      <p className="mt-6 text-[15px] text-white/60">
        or send a message via this form
      </p>

      {/* Contact form. */}
      <h3 className="mt-14 text-[13px] font-semibold uppercase tracking-[0.16em] text-white/60">
        Contact
      </h3>
      <form
        className="mt-6 flex flex-col gap-7 text-left"
        onSubmit={handleSubmit}
      >
        <div className="grid grid-cols-1 gap-7 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-[13px] text-white/60">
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
          <label className="flex flex-col gap-1 text-[13px] text-white/60">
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

        <label className="flex flex-col gap-1 text-[13px] text-white/60">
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

        <label className="flex flex-col gap-1 text-[13px] text-white/60">
          Write a message
          <textarea
            className={`${fieldClass} min-h-[120px] resize-y`}
            name="message"
            maxLength={MESSAGE_MAX_LENGTH}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            required
          />
        </label>

        <button
          className="mx-auto rounded-full bg-white px-10 py-3.5 text-sm font-semibold text-black transition-opacity hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-50"
          type="submit"
          disabled={submitting}
        >
          {submitting ? "Sending…" : "Submit"}
        </button>
      </form>

      {/* Inline confirmation shown once the message has been accepted. */}
      {submitted && (
        <p className="mt-8 text-[15px] font-semibold text-white">
          Thanks for submitting!
        </p>
      )}

      {/* Follow-along links and copyright footer for the contact section. */}
      <div className="mt-16 flex flex-col items-center gap-4">
        <p className="text-[13px] text-white/40">
          Follow along for the latest updates.
        </p>
        <a
          href={GITHUB_URL}
          target="_blank"
          rel="noreferrer noopener"
          aria-label="Festre on GitHub"
          className="text-white/50 transition-colors hover:text-white"
        >
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="h-6 w-6 fill-current"
          >
            <path d="M12 .5a12 12 0 0 0-3.79 23.39c.6.11.82-.26.82-.58v-2.03c-3.34.73-4.04-1.61-4.04-1.61-.55-1.39-1.33-1.76-1.33-1.76-1.09-.74.08-.73.08-.73 1.2.08 1.84 1.24 1.84 1.24 1.07 1.83 2.8 1.3 3.49 1 .11-.78.42-1.31.76-1.61-2.67-.31-5.47-1.34-5.47-5.95 0-1.31.47-2.39 1.24-3.23-.13-.31-.54-1.55.12-3.22 0 0 1.01-.32 3.3 1.23a11.5 11.5 0 0 1 6.01 0c2.29-1.55 3.3-1.23 3.3-1.23.66 1.67.25 2.91.12 3.22.77.84 1.23 1.92 1.23 3.23 0 4.62-2.8 5.63-5.48 5.93.43.37.81 1.1.81 2.22v3.29c0 .32.22.69.83.58A12 12 0 0 0 12 .5Z" />
          </svg>
        </a>
        <p className="mt-2 text-[12px] text-white/35">
          &copy; {CURRENT_YEAR} Festre. All rights reserved.
        </p>
      </div>
    </section>
  );
}
