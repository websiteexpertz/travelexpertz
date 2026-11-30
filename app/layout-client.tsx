"use client";

import { usePathname } from "next/navigation";
import Footer from "./components/Footer";
import CookieConsent from "./components/CookieConsent";
import GoogleAnalytics from "./components/GoogleAnalytics";
import WhatsAppChat from "./components/WhatsAppChat";

export default function RootLayoutClient({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const isBookingReviewPage = pathname === "/booking/review";
  const isAdminPage = pathname?.startsWith("/admin");
  const isOwnerPage = pathname?.startsWith("/owner");
  const isAuthPage = pathname?.startsWith("/auth");

  // Hero pages that should NOT have top spacing (navbar overlays content)
  const heroPages = ["/", "/home", "/hotels", "/homestays", "/packages"];
  const isHeroPage = heroPages.includes(pathname || "");

  // Apply navbar spacing to all non-hero public pages (exclude admin and owner dashboards)
  const shouldApplySpacing = !isHeroPage && !isAdminPage && !isOwnerPage;

  if (isBookingReviewPage) {
    return <>{children}</>;
  }

  return (
    <>
      <GoogleAnalytics />
      <CookieConsent />
      {!isAdminPage && !isOwnerPage && !isAuthPage && <WhatsAppChat />}

      <div className={shouldApplySpacing ? "navbar-spacing-wrapper" : ""}>
        {children}
      </div>

      {!isAdminPage && !isOwnerPage && !isAuthPage && <Footer />}
    </>
  );
}
