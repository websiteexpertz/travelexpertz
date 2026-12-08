"use client";

import dynamic from "next/dynamic";
import Header from "../../components/Header";

const TrainListingPage = dynamic(
  () => import("../../components/railways/TrainListingPage"),
  { ssr: false }
);

export default function ListingContent() {
  return (
    <>
      <Header solidHeader={true} />
      <TrainListingPage />
    </>
  );
}
