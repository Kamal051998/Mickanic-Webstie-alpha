import React, { useMemo, useState } from "react";
import { getEnv, maskKey } from "@/components/utils/env";
import { createTestIntentOneDollar } from "@/components/services/PaymentsService";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { KeyRound, CheckCircle2, AlertTriangle, CreditCard, Wrench } from "lucide-react";
import MetricsOverview from "@/components/admin/MetricsOverview";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";

export default function Admin() {
  const env = useMemo(() => getEnv(), []);
  const [result, setResult] = useState(null);
  const hasPub = !!env.STRIPE_PUBLIC_KEY;
  // We never require secrets in FE; if injected, show masked
  const hasSecret = typeof env.STRIPE_SECRET_KEY === "string" && env.STRIPE_SECRET_KEY.length > 0;
  const hasWebhook = typeof env.STRIPE_WEBHOOK_SECRET === "string" && env.STRIPE_WEBHOOK_SECRET.length > 0;

  const handleTest = async () => {
    setResult({ loading: true });
    const res = await createTestIntentOneDollar();
    setResult({ loading: false, res });
  };

  return (
    <div className="min-h-screen p-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Admin</h1>
          <p className="text-gray-600">Environment status and developer tools</p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <KeyRound className="w-5 h-5" />
              Stripe Status
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid md:grid-cols-2 gap-4">
              <div className="p-3 rounded border bg-white">
                <div className="text-sm text-gray-500 mb-1">Public key</div>
                <div className="flex items-center justify-between">
                  <code className="text-xs">{hasPub ? maskKey(env.STRIPE_PUBLIC_KEY) : "not-set"}</code>
                  {hasPub ? (
                    <Badge className="bg-green-100 text-green-800">Loaded</Badge>
                  ) : (
                    <Badge variant="outline" className="text-red-700 border-red-200">Missing</Badge>
                  )}
                </div>
              </div>
              <div className="p-3 rounded border bg-white">
                <div className="text-sm text-gray-500 mb-1">Secret key (backend)</div>
                <div className="flex items-center justify-between">
                  <code className="text-xs">{hasSecret ? maskKey(env.STRIPE_SECRET_KEY) : "not-visible-in-frontend"}</code>
                  {hasSecret ? (
                    <Badge className="bg-green-100 text-green-800">Detected</Badge>
                  ) : (
                    <Badge variant="outline" className="text-amber-700 border-amber-200">Configure server</Badge>
                  )}
                </div>
              </div>
              <div className="p-3 rounded border bg-white">
                <div className="text-sm text-gray-500 mb-1">Webhook secret (backend)</div>
                <div className="flex items-center justify-between">
                  <code className="text-xs">{hasWebhook ? maskKey(env.STRIPE_WEBHOOK_SECRET) : "not-visible-in-frontend"}</code>
                  {hasWebhook ? (
                    <Badge className="bg-green-100 text-green-800">Detected</Badge>
                  ) : (
                    <Badge variant="outline" className="text-amber-700 border-amber-200">Configure server</Badge>
                  )}
                </div>
              </div>
              <div className="p-3 rounded border bg-white">
                <div className="text-sm text-gray-500 mb-1">Platform</div>
                <div className="flex items-center justify-between">
                  <span className="text-sm">{env.PLATFORM_COUNTRY} / {env.PLATFORM_CURRENCY}</span>
                  <Badge variant="secondary">Config</Badge>
                </div>
              </div>
            </div>

            <div className="pt-2">
              <Button onClick={handleTest} disabled={!!result?.loading} className="bg-blue-600 hover:bg-blue-700">
                <CreditCard className="w-4 h-4 mr-2" />
                Create $1 test intent
              </Button>
              <div className="mt-3 text-sm">
                {result?.loading && <div>Creating test intent...</div>}
                {result?.res && (
                  <div className="flex items-center gap-2">
                    {result.res.ok ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-green-600" />
                        <span className="text-green-700">Test intent created.</span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="w-4 h-4 text-amber-600" />
                        <span className="text-amber-700">
                          {result.res.reason === "backend-required"
                            ? "Backend required: enable server functions and wire Stripe secret/webhook."
                            : result.res.reason || "Failed"}
                        </span>
                      </>
                    )}
                  </div>
                )}
              </div>

            </div>

            <div className="text-xs text-gray-500 mt-2">
              Notes:
              <ul className="list-disc ml-5 mt-1 space-y-1">
                <li>No secrets are stored in the frontend. Public key can be used for client-side Stripe.js only.</li>
                <li>Secret key and webhook secret must be configured on the server.</li>
                <li>LeadCharge.stripePaymentIntentId should be saved after PaymentIntent creation on the backend.</li>
              </ul>
            </div>
          </CardContent>
        </Card>

        {/* Maintenance tools */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Wrench className="w-5 h-5" />
              Maintenance Tools
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-3">
              <Link to={createPageUrl("HotfixSeed")}>
                <Button variant="outline">Open Hotfix Tools</Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Metrics section */}
      <div className="max-w-5xl mx-auto mt-6">
        <Card>
          <CardHeader>
            <CardTitle>Marketplace Metrics</CardTitle>
          </CardHeader>
          <CardContent>
            <MetricsOverview />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}