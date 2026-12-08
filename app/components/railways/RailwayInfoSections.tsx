"use client";

import { useRef, useState } from "react";
import type { RailwayStation } from "@/lib/railways/railway-types";
import {
  EXPLORE_DESTINATIONS,
  POPULAR_ROUTES,
  RAILWAY_SERVICES,
  TRAIN_CATEGORIES,
  TRAVEL_CLASSES,
} from "@/lib/railways/railway-stations";
import { RAILWAY_LINKS } from "@/lib/railways/railway-links";

const SERVICE_ACTION_URLS: Record<string, string> = {
  pnr: RAILWAY_LINKS.pnrEnquiry,
  live: "/railways/live-status",
  schedule: RAILWAY_LINKS.ntesTrainSchedule,
  seats: RAILWAY_LINKS.ntesSeatAvailability,
  fare: RAILWAY_LINKS.ntesFareEnquiry,
  tatkal: RAILWAY_LINKS.irctcTrainSearch,
  ptatkal: RAILWAY_LINKS.irctcTrainSearch,
  between: RAILWAY_LINKS.ntesTrainsBetweenStations,
  cancel: RAILWAY_LINKS.irctcTrainSearch,
  refund: RAILWAY_LINKS.irctcTrainSearch,
  bookings: RAILWAY_LINKS.irctcLogin,
  cancelled: RAILWAY_LINKS.ntesCancelledTrains,
  rescheduled: RAILWAY_LINKS.ntesRescheduledTrains,
  diverted: RAILWAY_LINKS.ntesDivertedTrains,
  station: RAILWAY_LINKS.ntesStationEnquiry,
};

const CAROUSEL_CARDS = [
  { icon: "⚡", title: "Tatkal Train Booking", desc: "Book Tatkal tickets quickly through the official IRCTC portal.", action: "tatkal" },
  { icon: "📡", title: "Live Train Tracking", desc: "Track running trains, delays and journey progress live.", action: "live" },
  { icon: "🕒", title: "Train Schedule", desc: "Check schedules, halts and running days on NTES.", action: "schedule" },
  { icon: "💺", title: "Seat Availability", desc: "Enquire berth availability on the official portal.", action: "seats" },
  { icon: "🧾", title: "PNR Status", desc: "Check your reservation status instantly on IRCTC enquiry.", action: "pnr" },
  { icon: "🔀", title: "Alternative Routes", desc: "Discover other trains between the same stations.", action: "between" },
  { icon: "🚄", title: "Premium Trains", desc: "Explore Vande Bharat, Rajdhani, Shatabdi and more.", action: "categories" },
];

const FAQS = [
  { q: "How do I book train tickets through Yatra Expertz?", a: "Plan your journey on this page — select From, To, date, class and quota — then click 'Search Trains on IRCTC' to continue on the official IRCTC website where you complete the booking." },
  { q: "Is train booking completed on IRCTC?", a: "Yes. All reservations, payments and tickets are completed on the official IRCTC website. Yatra Expertz only helps you plan and redirects you there." },
  { q: "How do I track a train live?", a: "Open the dedicated Live Train Status page, enter a train number or name and journey start date, then click Track Train. Live data comes from an authorised railway telemetry provider when configured; otherwise use the official NTES link." },
  { q: "How can I check my PNR status?", a: "Use the PNR Status tab to open the official Indian Railways PNR enquiry, where you enter your 10-digit PNR." },
  { q: "Can I check cancelled trains?", a: "Yes — use the Cancelled Trains service card to open the official NTES list of cancelled trains." },
  { q: "Can I check rescheduled trains?", a: "Yes — use the Rescheduled Trains service card for the official NTES list." },
  { q: "How do I find train schedules?", a: "Use the Train Schedule service to open NTES train enquiry, or search a train in Live Train Status for its route timeline." },
  { q: "Can I book Tatkal tickets?", a: "Yes — select Tatkal quota in the booking form, then continue to IRCTC where Tatkal booking opens during the notified window." },
  { q: "Do I need an IRCTC account?", a: "Yes, an IRCTC account is required to book tickets — create one on the official IRCTC website." },
  { q: "How can I cancel my train ticket?", a: "Tickets are booked on IRCTC, so cancellation is done through your IRCTC account or the 'Cancel Tickets' service link." },
  { q: "How can I check my refund status?", a: "Check refund status through your IRCTC account under booking history." },
  { q: "Does Yatra Expertz collect railway ticket payments?", a: "No. Yatra Expertz never collects railway ticket payments, issues tickets, or generates PNR numbers." },
  { q: "Is live train tracking free?", a: "Yes — live tracking on this page uses a free-tier authorised data provider with official NTES as fallback. No payment is involved." },
  { q: "What happens if live tracking is unavailable?", a: "If the data provider is unreachable or not configured, an official NTES fallback link is shown so you can check status on the government portal." },
  { q: "Why might I need to re-enter journey details on IRCTC?", a: "IRCTC does not publish a stable deep-link format for prefilling the search form, so details are entered again there. Use 'Copy Journey Details' to paste them quickly." },
];

function openService(action: string, onRoute?: (from: RailwayStation, to: RailwayStation) => void) {
  const url = SERVICE_ACTION_URLS[action];
  if (!url) return;
  if (url.startsWith("#")) {
    document.getElementById(url.slice(1))?.scrollIntoView({ behavior: "smooth" });
  } else if (url.startsWith("/")) {
    window.location.assign(url);
  } else {
    window.open(url, "_blank", "noopener,noreferrer");
  }
  void onRoute;
}

export default function RailwayInfoSections({
  onSelectRoute,
}: {
  onSelectRoute?: (from: RailwayStation, to: RailwayStation) => void;
}) {
  const carouselRef = useRef<HTMLDivElement>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const scrollCarousel = (dir: 1 | -1) => {
    carouselRef.current?.scrollBy({ left: dir * 300, behavior: "smooth" });
  };

  return (
    <>
      {/* Railway Services */}
      <section className="rw-section rw-section-alt">
        <h2 className="rw-section-title">Railway Services</h2>
        <p className="rw-section-sub">Quick access to official railway tools</p>
        <div className="rw-services-grid">
          {RAILWAY_SERVICES.map((s) => (
            <button
              key={s.title}
              type="button"
              className="rw-service-card"
              onClick={() => openService(s.action)}
            >
              <span className="rw-service-icon" aria-hidden="true">{s.icon}</span>
              <div className="rw-service-name">{s.title}</div>
              <div className="rw-service-desc">{s.description}</div>
            </button>
          ))}
        </div>
      </section>

      {/* Explore Railway Services carousel */}
      <section className="rw-section">
        <h2 className="rw-section-title">Explore Railway Services</h2>
        <p className="rw-section-sub">Popular tools for planning your train journey</p>
        <div className="rw-carousel-wrap">
          <button
            type="button"
            className="rw-cal-nav"
            style={{ position: "absolute", left: -8, top: "45%", zIndex: 5, background: "#fff", border: "1px solid #e2e8f0", boxShadow: "0 4px 14px rgba(0,0,0,.12)" }}
            aria-label="Scroll left"
            onClick={() => scrollCarousel(-1)}
          >
            ‹
          </button>
          <div className="rw-carousel" ref={carouselRef}>
            {CAROUSEL_CARDS.map((c) => (
              <article key={c.title} className="rw-carousel-card">
                <div className="rw-carousel-img" aria-hidden="true">{c.icon}</div>
                <div className="rw-carousel-body">
                  <h3 className="rw-carousel-title">{c.title}</h3>
                  <p className="rw-carousel-desc">{c.desc}</p>
                  <button
                    type="button"
                    className="rw-carousel-btn"
                    onClick={() => openService(c.action)}
                  >
                    {c.action === "live" ? "Track Now" : "Explore"}
                  </button>
                </div>
              </article>
            ))}
          </div>
          <button
            type="button"
            className="rw-cal-nav"
            style={{ position: "absolute", right: -8, top: "45%", zIndex: 5, background: "#fff", border: "1px solid #e2e8f0", boxShadow: "0 4px 14px rgba(0,0,0,.12)" }}
            aria-label="Scroll right"
            onClick={() => scrollCarousel(1)}
          >
            ›
          </button>
        </div>
      </section>

      {/* Popular Train Routes */}
      <section className="rw-section rw-section-alt">
        <h2 className="rw-section-title">Popular Train Routes</h2>
        <p className="rw-section-sub">Select a route to pre-fill your journey</p>
        <div className="rw-routes-grid">
          {POPULAR_ROUTES.map((r) => (
            <button
              key={`${r.from.code}-${r.to.code}`}
              type="button"
              className="rw-route-card"
              onClick={() => onSelectRoute?.(r.from, r.to)}
            >
              <span className="rw-route-arrow">🚆</span>
              <span>
                <span className="rw-route-names" style={{ display: "block" }}>
                  {r.from.name} → {r.to.name}
                </span>
                <span className="rw-route-codes">
                  {r.from.code} → {r.to.code}
                </span>
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Explore India by Train */}
      <section className="rw-section">
        <h2 className="rw-section-title">Explore India by Train</h2>
        <p className="rw-section-sub">Popular rail destinations across the country</p>
        <div className="rw-dest-grid">
          {EXPLORE_DESTINATIONS.map((d) => (
            <button
              key={d.name}
              type="button"
              className="rw-dest-card"
              onClick={() =>
                onSelectRoute?.(
                  { code: "NDLS", name: "New Delhi" },
                  { code: d.station, name: d.name }
                )
              }
            >
              <div className="rw-dest-img" aria-hidden="true">🚂</div>
              <div className="rw-dest-body">
                <h3 className="rw-dest-name">{d.name}</h3>
                <p className="rw-dest-desc">{d.description} · {d.station}</p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Popular Train Categories */}
      <section className="rw-section rw-section-alt" id="rw-categories">
        <h2 className="rw-section-title">Popular Train Categories</h2>
        <p className="rw-section-sub">Different classes of Indian Railways services</p>
        <div className="rw-cats-grid">
          {TRAIN_CATEGORIES.map((c) => (
            <article key={c.name} className="rw-cat-card">
              <h3 className="rw-cat-name">{c.name}</h3>
              <p className="rw-cat-desc">{c.description}</p>
            </article>
          ))}
        </div>
      </section>

      {/* How to Book */}
      <section className="rw-section">
        <h2 className="rw-section-title">How to Book Train Tickets</h2>
        <p className="rw-section-sub">Three simple steps to your railway reservation</p>
        <div className="rw-steps">
          <div className="rw-step">
            <div className="rw-step-num">1</div>
            <h3 className="rw-step-title">Plan Your Journey</h3>
            <p className="rw-step-desc">
              Select your departure station, destination, travel date and preferred
              class using the booking form above.
            </p>
          </div>
          <div className="rw-step">
            <div className="rw-step-num">2</div>
            <h3 className="rw-step-title">Visit IRCTC</h3>
            <p className="rw-step-desc">
              Click 'Search Trains on IRCTC' to open the official railway booking
              website in a new tab.
            </p>
          </div>
          <div className="rw-step">
            <div className="rw-step-num">3</div>
            <h3 className="rw-step-title">Complete Your Reservation</h3>
            <p className="rw-step-desc">
              Search trains, log in to IRCTC, enter passenger details, complete
              payment and receive your ticket and PNR.
            </p>
          </div>
        </div>
      </section>

      {/* Why Yatra Expertz */}
      <section className="rw-section rw-section-alt">
        <h2 className="rw-section-title">Why Plan Your Journey with Yatra Expertz?</h2>
        <p className="rw-section-sub">Simple tools for smarter rail travel planning</p>
        <div className="rw-benefits">
          {[
            ["🗺️", "Easy Journey Planning", "Search stations, pick dates and classes in one place."],
            ["🔗", "Official IRCTC Booking", "We redirect you to the official booking portal — no middlemen."],
            ["📡", "Live Railway Tracking", "Check train running status, delays and progress."],
            ["📱", "Mobile-Friendly", "Plan and track your journey from any device."],
          ].map(([icon, title, desc]) => (
            <div key={title as string} className="rw-benefit">
              <span className="rw-benefit-icon" aria-hidden="true">{icon}</span>
              <h3 className="rw-benefit-title">{title}</h3>
              <p className="rw-benefit-desc">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Railway Travel Classes */}
      <section className="rw-section">
        <h2 className="rw-section-title">Railway Travel Classes</h2>
        <p className="rw-section-sub">Understand your options before booking on IRCTC</p>
        <div className="rw-cats-grid">
          {TRAVEL_CLASSES.map((c) => (
            <article key={c.code} className="rw-cat-card">
              <h3 className="rw-cat-name">{c.name} <span style={{ color: "#0066cc" }}>({c.code})</span></h3>
              <p className="rw-cat-desc">{c.description}</p>
            </article>
          ))}
        </div>
        <p className="rw-note" style={{ textAlign: "center" }}>
          Class availability varies by train — check on IRCTC during booking.
        </p>
      </section>

      {/* Travel Information */}
      <section className="rw-section rw-section-alt">
        <h2 className="rw-section-title">Train Travel Information</h2>
        <p className="rw-section-sub">Guides and official resources</p>
        <div className="rw-info-grid">
          <div className="rw-info-card">
            <h3 className="rw-info-title">Booking Guides</h3>
            <ul className="rw-info-list">
              <li><a href={RAILWAY_LINKS.irctcTrainSearch} target="_blank" rel="noopener noreferrer">How IRCTC booking works</a></li>
              <li><a href={RAILWAY_LINKS.irctcLogin} target="_blank" rel="noopener noreferrer">Create an IRCTC account</a></li>
              <li><a href={RAILWAY_LINKS.ntesTrainsBetweenStations} target="_blank" rel="noopener noreferrer">Trains between stations</a></li>
            </ul>
          </div>
          <div className="rw-info-card">
            <h3 className="rw-info-title">Status & Enquiries</h3>
            <ul className="rw-info-list">
              <li><a href={RAILWAY_LINKS.pnrEnquiry} target="_blank" rel="noopener noreferrer">PNR status guide</a></li>
              <li><a href={RAILWAY_LINKS.ntes} target="_blank" rel="noopener noreferrer">Live train status (NTES)</a></li>
              <li><a href={RAILWAY_LINKS.ntesSeatAvailability} target="_blank" rel="noopener noreferrer">Seat availability</a></li>
              <li><a href={RAILWAY_LINKS.ntesFareEnquiry} target="_blank" rel="noopener noreferrer">Fare enquiry</a></li>
            </ul>
          </div>
          <div className="rw-info-card">
            <h3 className="rw-info-title">Tatkal & Quotas</h3>
            <ul className="rw-info-list">
              <li><a href={RAILWAY_LINKS.irctcTrainSearch} target="_blank" rel="noopener noreferrer">Tatkal booking on IRCTC</a></li>
              <li><a href={RAILWAY_LINKS.ntesFareEnquiry} target="_blank" rel="noopener noreferrer">Fare rules & quotas</a></li>
              <li>Premium Tatkal opens one hour after regular Tatkal</li>
            </ul>
          </div>
          <div className="rw-info-card">
            <h3 className="rw-info-title">Cancellations & Refunds</h3>
            <ul className="rw-info-list">
              <li>Cancel tickets via your IRCTC account</li>
              <li>Refunds are processed by IRCTC to the original payment method</li>
              <li>Cancellation charges vary by class and timing</li>
            </ul>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="rw-section">
        <h2 className="rw-section-title">Frequently Asked Questions</h2>
        <p className="rw-section-sub">Everything you need to know about train booking</p>
        <div style={{ maxWidth: 860, margin: "0 auto" }}>
          {FAQS.map((f, i) => (
            <div key={f.q} className={`rw-faq-item ${openFaq === i ? "open" : ""}`}>
              <button
                type="button"
                className="rw-faq-q"
                aria-expanded={openFaq === i}
                onClick={() => setOpenFaq(openFaq === i ? null : i)}
              >
                {f.q}
                <span className="rw-faq-icon" aria-hidden="true">+</span>
              </button>
              <div className="rw-faq-a">
                <div className="rw-faq-a-inner">{f.a}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <p className="rw-footer-note">
        Train bookings are completed on the official IRCTC website. Live tracking uses an
        authorised free data provider with official NTES fallback. Yatra Expertz does not
        process railway payments or issue tickets.
      </p>
    </>
  );
}
