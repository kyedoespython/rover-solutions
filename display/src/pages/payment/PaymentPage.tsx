// Checkout screen; the plan comes from the ?plan= query string set by the pricing cards.
import { useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";

import { useFlash } from "../../contexts/flash";
import { postForm } from "../../lib/api";

// Plan metadata shown on the checkout summary.
const PLANS: Record<string, { name: string; price: string }> = {
  free: { name: "Festre Free", price: "£0" },
  pro: { name: "Festre Pro", price: "£5.99/month" },
};

const inputClass =
  "w-full rounded border border-black bg-white px-3.5 py-[13px] font-[inherit] text-[15px] text-black focus:outline-none focus:ring-1 focus:ring-black";

export default function PaymentPage() {
  const [searchParams] = useSearchParams();
  const { pushFlash } = useFlash();

  // Unknown or missing plan values fall back to the free tier.
  const planKey = searchParams.get("plan") ?? "free";
  const plan = PLANS[planKey] ?? PLANS.free;

  const [cardName, setCardName] = useState("");
  const [cardNumber, setCardNumber] = useState("");
  const [cardExpiry, setCardExpiry] = useState("");
  const [cardCvc, setCardCvc] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);

    try {
      const result = await postForm("/api/payment", {
        plan: planKey,
        card_name: cardName,
        card_number: cardNumber,
        card_expiry: cardExpiry,
        card_cvc: cardCvc,
      });

      // The payment provider is not wired up yet, so show whatever the API returns.
      const errors = result.errors ?? [
        result.message ?? "Payment provider is not configured yet.",
      ];
      errors.forEach((error) =>
        pushFlash(error, result.ok ? "success" : "error"),
      );
    } catch {
      pushFlash("Unable to process your payment. Please try again.", "error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-white font-sans leading-normal text-black">
      <div className="flex flex-1 items-center justify-center p-12">
        <div className="w-full max-w-[480px]">
          <h1 className="text-center text-[32px] font-bold">Checkout</h1>
          <p className="mt-3 text-center text-base text-[#555]">
            Plan: <strong>{plan.name}</strong> — {plan.price}
          </p>

          <div className="mt-8 flex gap-3">
            <div className="flex-1 rounded-md border border-black bg-black p-4 text-center text-sm font-semibold leading-normal text-white">
              Card
            </div>
            <div className="flex-1 rounded-md border border-black p-4 text-center text-sm font-semibold leading-normal">
              PayPal
            </div>
            <div className="flex-1 rounded-md border border-black p-4 text-center text-sm font-semibold leading-normal">
              Bank transfer
            </div>
          </div>

          <form className="mt-6 flex flex-col gap-3.5" onSubmit={handleSubmit}>
            <input
              className={inputClass}
              type="text"
              name="card_name"
              placeholder="Name on card"
              value={cardName}
              onChange={(event) => setCardName(event.target.value)}
            />
            <input
              className={inputClass}
              type="text"
              name="card_number"
              placeholder="Card number"
              value={cardNumber}
              onChange={(event) => setCardNumber(event.target.value)}
            />
            <input
              className={inputClass}
              type="text"
              name="card_expiry"
              placeholder="MM / YY"
              value={cardExpiry}
              onChange={(event) => setCardExpiry(event.target.value)}
            />
            <input
              className={inputClass}
              type="text"
              name="card_cvc"
              placeholder="CVC"
              value={cardCvc}
              onChange={(event) => setCardCvc(event.target.value)}
            />
            <button
              className="mt-2 rounded border border-black bg-black px-6 py-3.5 text-base font-semibold text-white transition-colors duration-200 hover:bg-white hover:text-black disabled:cursor-not-allowed disabled:opacity-[0.65]"
              type="submit"
              disabled={submitting}
            >
              {submitting ? "Processing…" : `Pay ${plan.price}`}
            </button>
          </form>

          <p className="mt-4 text-center text-[13px] text-[#999]">
            Payment provider is not configured yet.
          </p>
        </div>
      </div>
    </div>
  );
}
