
import React, { useEffect, useState } from "react";
import { User } from "@/api/entities";
import { ProfessionalProfile } from "@/api/entities";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ArrowLeft, Bell } from "lucide-react";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";

export default function Notifications() {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [enabled, setEnabled] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");

  useEffect(() => {
    const init = async () => {
      const me = await User.me().catch(() => null);
      setUser(me);
      if (!me) return;

      if (me.mickanicRole === "registered_mickanic") {
        const arr = await ProfessionalProfile.filter({ userId: me.id }).catch(() => []);
        const p = Array.isArray(arr) && arr[0] ? arr[0] : null;
        setProfile(p);
        // default to true if undefined (backward compatible)
        const val = p && typeof p.notifyOnMatchingJobs === "boolean" ? p.notifyOnMatchingJobs : true;
        setEnabled(val);
      }
    };
    init();
  }, []);

  const saveToggle = async (val) => {
    if (!user || user.mickanicRole !== "registered_mickanic") return;
    if (!profile) {
      setStatusMsg("Please complete your professional profile first.");
      return;
    }
    setSaving(true);
    setStatusMsg("");
    try {
      await ProfessionalProfile.update(profile.id, { notifyOnMatchingJobs: val });
      setEnabled(val);
      setStatusMsg(val ? "Email notifications enabled." : "Email notifications disabled.");
    } catch (e) {
      setStatusMsg("Could not save your preference. Please try again.");
    }
    setSaving(false);
  };

  // NEW: explicit resubscribe handler
  const handleResubscribe = async () => {
    if (enabled) return; // already on
    await saveToggle(true);
  };

  const dashboardTarget =
    user?.mickanicRole === "registered_mickanic" ? "ProDashboard" : "CustomerDashboard";

  return (
    <div className="min-h-screen p-6">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center gap-4 mb-8">
          <Link to={createPageUrl(dashboardTarget)}>
            <Button variant="outline" size="icon">
              <ArrowLeft className="w-4 h-4" />
            </Button>
          </Link>
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Notifications</h1>
            <p className="text-gray-600">Manage your email notifications</p>
          </div>
        </div>

        {user?.mickanicRole !== "registered_mickanic" ? (
          <Card>
            <CardHeader>
              <CardTitle>Email Notifications</CardTitle>
            </CardHeader>
            <CardContent className="text-gray-600">
              Email notifications for matching jobs are available for professional accounts.
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Bell className="w-5 h-5" />
                Email Notifications
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {!profile ? (
                <div className="rounded-md border p-4 bg-amber-50 border-amber-200 text-amber-800">
                  Complete your professional profile to manage notifications.{" "}
                  <Link to={createPageUrl("EditProfile")} className="underline text-amber-900">
                    Go to Edit Profile
                  </Link>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between">
                    <div>
                      <Label className="font-medium">New jobs matching my specialties</Label>
                      <p className="text-sm text-gray-500">
                        Receive an email when a new listing matches your selected service specialties.
                      </p>
                    </div>
                    <Switch
                      checked={enabled}
                      onCheckedChange={(v) => saveToggle(Boolean(v))}
                      disabled={saving}
                    />
                  </div>

                  {/* NEW: Resubscribe section */}
                  <div className="rounded-md border p-4 bg-gray-50">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <p className="font-medium text-gray-900">Resubscribe to emails</p>
                        <p className="text-sm text-gray-600">
                          If you previously unsubscribed, turn emails back on with one click.
                        </p>
                      </div>
                      <Button
                        onClick={handleResubscribe}
                        disabled={saving || !profile || enabled}
                        className="bg-blue-600 hover:bg-blue-700 w-full sm:w-auto"
                      >
                        {enabled ? "Already Subscribed" : "Resubscribe"}
                      </Button>
                    </div>
                    {enabled && (
                      <p className="text-xs text-green-700 mt-2">Email notifications are currently ON.</p>
                    )}
                  </div>
                </>
              )}

              {statusMsg && (
                <div className="text-sm text-gray-600">{statusMsg}</div>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
