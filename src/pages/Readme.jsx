import React from "react";

export default function Readme() {
  return (
    <div className="min-h-screen p-6">
      <div className="max-w-3xl mx-auto space-y-6">
        <div>
          <h1 className="text-3xl font-bold">Mickanic – QA, Metrics, and Test Mode</h1>
          <p className="text-gray-600">Reference guide for testing flows, metrics, and environment setup.</p>
        </div>

        <section className="space-y-2">
          <h2 className="text-xl font-semibold">What’s included</h2>
          <ul className="list-disc ml-6 space-y-1 text-gray-700">
            <li>Seeded data: Service categories and active lead pricing rules for ON/BC.</li>
            <li>Admin metrics: interested/shortlisted/paid, conversion, refund rate, and revenue by category/region (Admin page).</li>
            <li>Test-mode checkout: Use “Simulate Payment (Test Mode)” on pro checkout to complete flows without Stripe backend.</li>
            <li>Stripe status widget: shows keys loaded and a $1 test intent stub (enable backend to activate).</li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-xl font-semibold">Limitations of seeding</h2>
          <ul className="list-disc ml-6 space-y-1 text-gray-700">
            <li>Users and Listings cannot be pre-seeded via this tool. Invite two customer accounts and three pro accounts (one “new pro” to test promo). Create a few listings across categories/regions from the customer side.</li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-xl font-semibold">Test flows</h2>
          <ol className="list-decimal ml-6 space-y-2 text-gray-700">
            <li>
              Happy path:
              <ul className="list-disc ml-6">
                <li>Pro clicks “Express Interest” → Customer shortlists → Pro uses checkout → Simulate Payment → Contact unlocks → Chat enabled.</li>
              </ul>
            </li>
            <li>
              Edge cases:
              <ul className="list-disc ml-6">
                <li>Promo expired: set ProPromo endDate to a past date in Data admin.</li>
                <li>Refund: mark in Admin Lead Charges or implement backend refund; metrics will reflect.</li>
                <li>Terms not accepted: checkout requires acceptance for first payment.</li>
              </ul>
            </li>
          </ol>
        </section>

        <section className="space-y-2">
          <h2 className="text-xl font-semibold">Environment variables (no secrets in FE)</h2>
          <div className="rounded-md border p-3 bg-gray-50 text-sm">
            <div>STRIPE_PUBLIC_KEY</div>
            <div>STRIPE_SECRET_KEY (backend only)</div>
            <div>STRIPE_WEBHOOK_SECRET (backend only)</div>
            <div>PLATFORM_CURRENCY=CAD</div>
            <div>PLATFORM_COUNTRY=CA</div>
          </div>
        </section>

        <section className="space-y-2">
          <h2 className="text-xl font-semibold">Going live with Stripe</h2>
          <ul className="list-disc ml-6 space-y-1 text-gray-700">
            <li>Enable backend/server functions and set STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET there.</li>
            <li>Implement backend endpoints:
              <ul className="list-disc ml-6">
                <li>Create customer (if missing) and PaymentIntents with idempotency key lead-{`{listingId}`}-{`{proId}`}</li>
                <li>Save paymentIntent.id to LeadCharge.stripePaymentIntentId</li>
              </ul>
            </li>
            <li>Webhooks (secured with STRIPE_WEBHOOK_SECRET):
              <ul className="list-disc ml-6">
                <li>payment_intent.succeeded → LeadCharge.status=paid; JobInterest.status=won; AuditLog “LeadPaid”</li>
                <li>payment_intent.payment_failed → status=failed</li>
                <li>charge.refunded → status=refunded</li>
              </ul>
            </li>
            <li>Replace the test-mode simulate button by redirecting to Stripe Checkout or using Elements.</li>
          </ul>
        </section>
      </div>
    </div>
  );
}