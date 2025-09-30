
import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { RefreshCw } from "lucide-react";
import { fillOntarioLeadPrices } from "@/api/functions";
import { resetFlatLeadPrices } from "@/api/functions";

export default function AdminPricing() {
  const [fillResult, setFillResult] = useState(null);
  const [filling, setFilling] = useState(false);

  const handleFillOntario = async () => {
    setFilling(true);
    const { data, status } = await fillOntarioLeadPrices({});
    setFillResult(status >= 200 && status < 300 ? data : { ok: false, reason: "request_failed" });
    setFilling(false);
  };

  const handleResetFlat = async () => {
    setFilling(true);
    const { data, status } = await resetFlatLeadPrices({});
    setFillResult(status >= 200 && status < 300 ? data : { ok: false, reason: "request_failed" });
    setFilling(false);
  };

  return (
    <div className="min-h-screen p-6">
      {/* Existing header and pricing UI would be here if they were provided in the original full code,
          but based on the outline, they are meant to be preserved unchanged. */}
      <div className="max-w-5xl mx-auto mt-4">
        <div className="flex items-center justify-between p-3 rounded-md border bg-white">
          <div>
            <div className="font-medium">Apply Ontario Lead Fee Schedule</div>
            <div className="text-sm text-gray-600">Creates or updates an ON rule for every service category using the new job-type-based fees.</div>
          </div>
          <Button onClick={handleFillOntario} disabled={filling} className="bg-blue-600 hover:bg-blue-700">
            <RefreshCw className={`w-4 h-4 mr-2 ${filling ? "animate-spin" : ""}`} />
            {filling ? "Applying..." : "Apply Schedule"}
          </Button>
        </div>
        {fillResult && (
          <div className={`mt-3 text-sm ${fillResult.ok ? "text-green-700" : "text-amber-700"}`}>
            {fillResult.ok
              ? `Applied schedule. Created ${fillResult.created_count || 0}, updated ${fillResult.updated_count || 0}.`
              : `Unable to apply: ${fillResult.reason || "error"}`}
          </div>
        )}
      </div>

      <div className="max-w-5xl mx-auto mt-4">
        <div className="flex items-center justify-between p-3 rounded-md border bg-white">
          <div>
            <div className="font-medium">Reset flat lead fees (no province)</div>
            <div className="text-sm text-gray-600">
              Deletes all existing pricing rules and recreates one flat fee per job type from your schedule.
            </div>
          </div>
          <Button onClick={handleResetFlat} disabled={filling} className="bg-blue-600 hover:bg-blue-700">
            <RefreshCw className={`w-4 h-4 mr-2 ${filling ? "animate-spin" : ""}`} />
            {filling ? "Resetting..." : "Reset Flat Fees"}
          </Button>
        </div>
        {fillResult && (
          <div className={`mt-3 text-sm ${fillResult.ok ? "text-green-700" : "text-amber-700"}`}>
            {fillResult.ok
              ? `Reset complete. Deleted ${fillResult.deleted_count || 0}, created ${fillResult.created_count || 0}.`
              : `Unable to reset: ${fillResult.reason || "error"}`}
          </div>
        )}
      </div>
      {/* Any other existing code at the end of the component would be here,
          but based on the outline, they are meant to be preserved unchanged. */}
    </div>
  );
}
