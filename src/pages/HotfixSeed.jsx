
import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RefreshCw } from "lucide-react"; // RefreshCw is kept for general "seeding" indication if desired, though not used in outline's loading
import { ServiceCategory } from "@/api/entities";
import { LeadPricingRule } from "@/api/entities";

export default function HotfixSeed() {
  const [log, setLog] = useState([]);
  const [isSeeding, setIsSeeding] = useState(false);
  // NEW: state for pricing rules
  const [pricingLog, setPricingLog] = useState([]);
  const [isPricingSeeding, setIsPricingSeeding] = useState(false);

  // Placeholder for seedCategories functionality.
  // In a real application, this would contain logic to create or update service categories.
  const seedCategories = async () => {
    setIsSeeding(true);
    setLog([]);
    const logMsg = (msg) => setLog((prev) => [...prev, msg]);

    try {
      logMsg("Initiating service category seeding...");
      // This is a placeholder. Real logic would interact with the backend
      // to create or ensure existence of default service categories.
      // Example:
      // await ServiceCategory.create({ name: "Plumbing" });
      // await ServiceCategory.create({ name: "Electrical" });
      // await ServiceCategory.create({ name: "HVAC" });
      logMsg("Service category seeding simulation completed.");
      logMsg("No actual category creation logic was provided in the outline.");
    } catch (e) {
      logMsg(`FATAL ERROR during category seeding: ${e.message}`);
    } finally {
      setIsSeeding(false);
    }
  };

  // NEW: Function to seed placeholder pricing rules
  const seedPricingRules = async () => {
    setIsPricingSeeding(true);
    setPricingLog([]);
    const logMsg = (msg) => setPricingLog((prev) => [...prev, msg]);

    try {
      logMsg("Fetching all service categories...");
      const categories = await ServiceCategory.list();
      if (!categories || categories.length === 0) {
        logMsg("ERROR: No service categories found. Please seed them first.");
        setIsPricingSeeding(false);
        return;
      }
      logMsg(`Found ${categories.length} categories.`);

      const existingRules = await LeadPricingRule.list();
      const existingMap = new Map(existingRules.map((r) => [r.category, r]));
      logMsg(`Found ${existingRules.length} existing pricing rules.`);

      let createdCount = 0;
      for (const cat of categories) {
        if (existingMap.has(cat.id)) {
          logMsg(`- Skipping '${cat.name}': rule already exists.`);
          continue;
        }

        logMsg(`+ Creating rule for '${cat.name}'...`);
        await LeadPricingRule.create({
          category: cat.id,
          name: cat.name,
          priceCents: 1500, // $15.00 placeholder
          isActive: true,
        });
        createdCount++;
      }
      logMsg(`Done. Created ${createdCount} new pricing rules.`);
    } catch (e) {
      logMsg(`FATAL ERROR: ${e.message}`);
    }
    setIsPricingSeeding(false);
  };

  return (
    <div className="p-6 space-y-4">
      <h1 className="text-2xl font-bold">Hotfix & Seed Tools</h1>

      {/* Card for Seed Service Categories */}
      <Card>
        <CardHeader>
          <CardTitle>Seed Service Categories</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-gray-600">
            This will create the initial set of service categories. It is safe to run multiple
            times.
          </p>
          <Button onClick={seedCategories} disabled={isSeeding} className="mt-3">
            {isSeeding ? (
              <>
                <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                Seeding...
              </>
            ) : (
              "Seed Service Categories"
            )}
          </Button>
          {log.length > 0 && (
            <pre className="mt-3 p-3 bg-gray-100 rounded-md text-xs whitespace-pre-wrap max-h-60 overflow-auto">
              {log.join("\n")}
            </pre>
          )}
        </CardContent>
      </Card>

      {/* NEW: Card for pricing rules */}
      <Card>
        <CardHeader>
          <CardTitle>Seed Lead Pricing Rules</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-gray-600">
            This creates placeholder pricing rules ($15.00) for any service category that doesn't
            have one. Safe to run multiple times.
          </p>
          <Button onClick={seedPricingRules} disabled={isPricingSeeding} className="mt-3">
            {isPricingSeeding ? (
              <>
                <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                Seeding...
              </>
            ) : (
              "Seed Pricing Rules"
            )}
          </Button>
          {pricingLog.length > 0 && (
            <pre className="mt-3 p-3 bg-gray-100 rounded-md text-xs whitespace-pre-wrap max-h-60 overflow-auto">
              {pricingLog.join("\n")}
            </pre>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
