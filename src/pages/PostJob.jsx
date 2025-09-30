import React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function PostJob() {
  return (
    <div className="min-h-screen p-6">
      <div className="max-w-2xl mx-auto space-y-4">
        <h1 className="text-2xl font-bold">Post a Job</h1>
        <p className="text-gray-600">Start a new service request. This is a basic placeholder screen.</p>
        <div className="grid gap-3">
          <Input placeholder="Job title" />
          <Input placeholder="Category" />
          <Input placeholder="City" />
          <Input placeholder="Region/State" />
          <Button>Create Job</Button>
        </div>
      </div>
    </div>
  );
}