import React from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ArrowLeft, Mail, HelpCircle, Info } from "lucide-react";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";

export default function About() {
  return (
    <div className="min-h-screen p-6">
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center gap-4 mb-8">
          <Button variant="outline" size="icon" onClick={() => window.history.back()}>
            <ArrowLeft className="w-4 h-4" />
          </Button>
          <div>
            <h1 className="text-3xl font-bold text-gray-900">About & FAQ</h1>
            <p className="text-gray-600">Learn more about Mickanic and get answers to common questions</p>
          </div>
        </div>

        <div className="space-y-8">
          {/* About Us Section */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Info className="w-5 h-5" />
                About Us
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-gray-700 leading-relaxed">
                Mickanic was started because getting work done on cars and equipment is often slow and expensive. 
                Many people struggle to find a mechanic they can trust, while others can't afford shop prices. 
                At the same time, there are skilled mechanics working from home or on the side who never get seen by customers. 
                We built Mickanic to bring the two together in one place. Customers can post what they need done for free, 
                and local pros can quickly offer their services at fair prices. This makes it easier to find help, 
                cheaper to get work done, and faster than waiting weeks at a shop.
              </p>
            </CardContent>
          </Card>

          {/* FAQ Section */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <HelpCircle className="w-5 h-5" />
                Frequently Asked Questions (FAQ)
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-6">
                <div>
                  <h3 className="font-semibold text-gray-900 mb-2">What is Mickanic?</h3>
                  <p className="text-gray-700">
                    A marketplace to find local mechanics and service pros for automotive and equipment jobs.
                  </p>
                </div>

                <div>
                  <h3 className="font-semibold text-gray-900 mb-2">How much does it cost?</h3>
                  <p className="text-gray-700">
                    Free for customers to post. Pros pay a small fee per lead.
                  </p>
                </div>

                <div>
                  <h3 className="font-semibold text-gray-900 mb-2">What services are available?</h3>
                  <p className="text-gray-700">
                    Oil changes, tires, welding and fabrication, bodywork, paint protection and restoration, 
                    detailing, electrical, suspension, small engine, ATVs and UTVs, and more.
                  </p>
                </div>

                <div>
                  <h3 className="font-semibold text-gray-900 mb-2">Are mechanics licensed?</h3>
                  <p className="text-gray-700">
                    Some are, some are not. Check each pro's profile, ratings, reviews, and photos before hiring.
                  </p>
                </div>

                <div>
                  <h3 className="font-semibold text-gray-900 mb-2">How do reviews work?</h3>
                  <p className="text-gray-700">
                    After the job is done, customers leave a review on the pro's profile to help others choose.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Support Section */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Mail className="w-5 h-5" />
                Support
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-gray-700 mb-3">
                Need help or have questions? Contact our support team:
              </p>
              <a 
                href="mailto:mickanicinfo@gmail.com"
                className="inline-flex items-center gap-2 text-blue-600 hover:text-blue-800 underline"
              >
                <Mail className="w-4 h-4" />
                mickanicinfo@gmail.com
              </a>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}