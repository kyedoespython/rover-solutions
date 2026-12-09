import { useState, type FormEvent } from "react";

import { HomeNavigation } from "../../components/navigation/HomeNavigation";
import { useAuth } from "../../contexts/auth";
import { useFlash } from "../../contexts/flash";
import { postForm } from "../../lib/api";

// Keep client-side limits aligned with the backend validation.
const SUBJECT_MAX_LENGTH = 200;
const MESSAGE_MAX_LENGTH = 5000;

// Dark-on-black field styling for the contact page.
const fieldClass =
  "w-full rounded-lg border border-white bg-black px-4 py-3.5 text-center font-[inherit] text-[15px] text-white placeholder:text-[#888] focus:outline-none focus:ring-1 focus:ring-white";

export default function ContactPage() {
  const { user } = useAuth();
  const { pushFlash } = useFlash();
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);

    try {
      const result = await postForm("/api/contact", {
        subject,
        message,
        // Signed-in visitors always send from their account address.
        email: user?.email ?? email,
      });

      if (result.ok) {
        // Clear the form once the message has been accepted.
        pushFlash(
          result.message ?? "Thank you! Your message has been received.",
          "success",
        );
        setSubject("");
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
    <div className="flex min-h-viewport flex-col bg-black font-sans leading-normal text-white">
      <HomeNavigation />

      <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 sm:p-12">
        <h2 className="mb-6 text-center text-[32px] font-extrabold tracking-[-0.02em] sm:text-[40px]">
          Contact us
        </h2>
        <form className="flex w-full max-w-[560px] flex-col gap-5" onSubmit={handleSubmit}>
          <input
            className={fieldClass}
            type="email"
            name="email"
            placeholder="Email (optional)"
            autoComplete="email"
            value={user?.email ?? email}
            onChange={(event) => setEmail(event.target.value)}
            readOnly={Boolean(user)}
          />
          <input
            className={fieldClass}
            type="text"
            name="subject"
            placeholder="Subject"
            maxLength={SUBJECT_MAX_LENGTH}
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
            required
          />
          <textarea
            className={`${fieldClass} min-h-[180px] resize-y`}
            name="message"
            placeholder="Your message"
            maxLength={MESSAGE_MAX_LENGTH}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            required
          />
          <button
            className="self-center rounded-lg border-0 bg-white px-7 py-3.5 text-base font-semibold text-black transition-colors hover:bg-gray-200 disabled:cursor-not-allowed disabled:opacity-[0.65]"
            type="submit"
            disabled={submitting}
          >
            {submitting ? "Sending…" : "Send message"}
          </button>
        </form>
      </div>
    </div>
  );
}
