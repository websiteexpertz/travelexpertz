import type { Metadata } from "next";
import AboutUsClient from "./AboutUsClient";

export const metadata: Metadata = {
  title: "About Us | Yatra Expertz – Your Journey, Our Passion",
  description:
    "Discover the story, mission and vision of Yatra Expertz, an India-focused travel platform dedicated to meaningful journeys, local hospitality and transforming the Indian travel experience.",
  alternates: {
    canonical: "https://www.yatraexpertz.com/about-us",
  },
};

export default function AboutUsPage() {
  return <AboutUsClient />;
}
