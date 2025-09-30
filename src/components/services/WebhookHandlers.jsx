/* WebhookHandlers (backend-intended logic)
   Note: Real Stripe webhooks must be handled on the backend, secured with STRIPE_WEBHOOK_SECRET.
   These helpers encapsulate the entity updates that should occur when corresponding events are received.
   Use them from your serverless/express webhook endpoint.

   Events mapping:
   - payment_intent.succeeded: LeadCharge.status = "paid"; AuditLog "LeadPaid"; JobInterest.status = "won"
   - payment_intent.payment_failed: LeadCharge.status = "failed"
   - charge.refunded: LeadCharge.status = "refunded"
*/

import { LeadCharge } from "@/api/entities";
import { AuditLog } from "@/api/entities";
import { JobInterest } from "@/api/entities";

/**
 * Given a PaymentIntent id, set the associated LeadCharge status and unlock interest.
 * Expects you saved stripePaymentIntentId on LeadCharge at creation time (backend).
 */
export async function onPaymentIntentSucceeded({ paymentIntentId, listingId, proId }) {
  // Prefer lookup by PI id; fall back to (listingId, proId) if provided.
  let charges = [];
  if (paymentIntentId) {
    charges = await LeadCharge.filter({ stripePaymentIntentId: paymentIntentId }).catch(() => []);
  }
  if ((!charges || charges.length === 0) && listingId && proId) {
    charges = await LeadCharge.filter({ listingId, proId, status: "pending" }).catch(() => []);
  }
  const charge = Array.isArray(charges) && charges[0] ? charges[0] : null;
  if (!charge) return;

  await LeadCharge.update(charge.id, { status: "paid" });

  // Unlock interest
  const ints = await JobInterest.filter({ listingId: charge.listingId, proId: charge.proId }).catch(() => []);
  if (Array.isArray(ints) && ints[0]) {
    await JobInterest.update(ints[0].id, { status: "won" });
  }

  await AuditLog.create({
    actorUserId: charge.proId,
    action: "LeadPaid",
    contextJson: { listingId: charge.listingId, proId: charge.proId, leadChargeId: charge.id },
  });
}

export async function onPaymentIntentFailed({ paymentIntentId, listingId, proId }) {
  let charges = [];
  if (paymentIntentId) {
    charges = await LeadCharge.filter({ stripePaymentIntentId: paymentIntentId }).catch(() => []);
  }
  if ((!charges || charges.length === 0) && listingId && proId) {
    charges = await LeadCharge.filter({ listingId, proId, status: "pending" }).catch(() => []);
  }
  const charge = Array.isArray(charges) && charges[0] ? charges[0] : null;
  if (!charge) return;
  await LeadCharge.update(charge.id, { status: "failed" });
}

export async function onChargeRefunded({ paymentIntentId, listingId, proId }) {
  let charges = [];
  if (paymentIntentId) {
    charges = await LeadCharge.filter({ stripePaymentIntentId: paymentIntentId }).catch(() => []);
  }
  if ((!charges || charges.length === 0) && listingId && proId) {
    charges = await LeadCharge.filter({ listingId, proId, status: "paid" }).catch(() => []);
  }
  const charge = Array.isArray(charges) && charges[0] ? charges[0] : null;
  if (!charge) return;
  await LeadCharge.update(charge.id, { status: "refunded" });

  await AuditLog.create({
    actorUserId: charge.proId,
    action: "LeadRefunded",
    contextJson: { listingId: charge.listingId, proId: charge.proId, leadChargeId: charge.id },
  });
}