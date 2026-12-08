import { Suspense } from "react";
import type { Metadata } from "next";
import ListingContent from "./ListingContent";

/**
 * /railways/listing — Train search results page.
 *
 * Dynamic metadata is generated from the validated URL parameters so each
 * route has a meaningful title without indexing invalid or unlimited filter
 * combinations.
 */
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}): Promise<Metadata> {
  const sp = await searchParams;
  const srcCity  = sp.srcCity  || sp.srcStn  || "";
  const destCity = sp.destCity || sp.destStn || "";

  if (srcCity && destCity) {
    return {
      title: `Trains from ${srcCity} to ${destCity} | Yatra Expertz`,
      description: `Find scheduled trains from ${srcCity} to ${destCity}. Plan your railway journey and book on IRCTC.`,
      robots: { index: false },
    };
  }

  return {
    title: "Train Search Results | Yatra Expertz",
    description: "Find scheduled train services and plan your railway journey. Book on IRCTC.",
    robots: { index: false },
  };
}

export default function RailwayListingPage() {
  return (
    <Suspense fallback={<div style={{ minHeight: "100vh", background: "#F2F4F6" }} />}>
      <ListingContent />
    </Suspense>
  );
}
