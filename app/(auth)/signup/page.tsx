import type { Metadata } from "next";
import { Suspense } from "react";
import { SignupForm } from "@/components/auth/auth-forms";

export const metadata: Metadata = {
  title: "Create account",
  description: "Register as a Bhopal citizen on CiviTrack to report potholes, garbage, lighting and water issues.",
};

export default function SignupPage() {
  return (
    <Suspense fallback={<div className="skeleton h-[32rem] w-full rounded-2xl" />}>
      <SignupForm />
    </Suspense>
  );
}
