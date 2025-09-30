
/* PaymentsService (frontend).
   Uses backend functions for Stripe operations.
*/
import { getEnv } from "@/components/utils/env";
import { LeadCharge } from "@/api/entities";
import { createLeadPaymentIntent as fCreateLeadPaymentIntent } from "@/api/functions";
import { refundPaymentIntent as fRefundPaymentIntent } from "@/api/functions";
import { createTestIntentOneDollar as fCreateTestIntent } from "@/api/functions";
import { createLeadCheckoutSession as fCreateLeadCheckoutSession } from "@/api/functions";

export function idempotencyKey(listingId, proId) {
  return `lead-${listingId}-${proId}`;
}

export async function ensureStripeCustomer(proUser) {
  const env = getEnv();
  if (!env.STRIPE_PUBLIC_KEY) {
    return { ok: false, reason: "STRIPE_PUBLIC_KEY not configured" };
  }
  // Customer creation not required for PaymentIntent with automatic_payment_methods
  return { ok: true, reason: "not-required" };
}

export async function createLeadPaymentIntent({ leadChargeId, listingId, proId }) {
  const env = getEnv();
  if (!env.STRIPE_PUBLIC_KEY) {
    return { ok: false, reason: "STRIPE_PUBLIC_KEY not configured" };
  }
  const idem = idempotencyKey(listingId, proId);
  const { data, status } = await fCreateLeadPaymentIntent({ leadChargeId, listingId, proId, idempotencyKey: idem });
  if (status >= 200 && status < 300 && data?.ok) {
    return { ok: true, clientSecret: data.client_secret, paymentIntentId: data.payment_intent_id, alreadyPaid: !!data.already_paid, zero: !!data.zero_amount };
  }
  return { ok: false, reason: data?.reason || "failed" };
}

export async function createRefund({ paymentIntentId, amountCents, leadChargeId }) {
  const env = getEnv();
  if (!env.STRIPE_PUBLIC_KEY) return { ok: false, reason: "Missing STRIPE_PUBLIC_KEY" };
  const { data, status } = await fRefundPaymentIntent({ paymentIntentId, amountCents, leadChargeId });
  if (status >= 200 && status < 300 && data?.ok) return { ok: true, refundId: data.refund_id };
  return { ok: false, reason: data?.reason || "failed" };
}

// Used by Admin page's test button
export async function createTestIntentOneDollar() {
  const env = getEnv();
  if (!env.STRIPE_PUBLIC_KEY) return { ok: false, reason: "STRIPE_PUBLIC_KEY not configured" };
  const { data, status } = await fCreateTestIntent({});
  if (status >= 200 && status < 300 && data?.ok) return { ok: true, paymentIntentId: data.payment_intent_id };
  return { ok: false, reason: data?.reason || "failed" };
}

export async function createLeadCheckoutSession({ leadChargeId, listingId, proId, successUrl, cancelUrl }) {
  const { data, status } = await fCreateLeadCheckoutSession({ leadChargeId, listingId, proId, successUrl, cancelUrl });
  if (status >= 200 && status < 300 && data?.ok) {
    return { ok: true, url: data.url, alreadyPaid: !!data.already_paid, zero: !!data.zero_amount };
  }
  return { ok: false, reason: data?.reason || "failed" };
}
