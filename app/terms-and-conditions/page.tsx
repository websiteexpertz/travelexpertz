import type { Metadata } from "next";
import { FileText } from "lucide-react";
import PolicyLayout from "../components/PolicyLayout";
import PolicyContent, { PolicyContentStatus } from "../components/PolicyContent";

export const metadata: Metadata = {
  title: "Terms & Conditions | YatraExpertz",
  description:
    "Official Yatra Expertz Terms & Conditions governing the use of our website and travel booking services.",
};

export default function TermsAndConditionsPage() {
  return (
    <PolicyLayout title="Terms & Conditions" icon={FileText}>
      <PolicyContent>
        <PolicyContentStatus title="Terms & Conditions" />
      </PolicyContent>
    </PolicyLayout>
  );
}
