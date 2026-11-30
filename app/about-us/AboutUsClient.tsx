"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

import Link from "next/link";
import Image from "next/image";
import Header from "../components/Header";
import {
  Compass,
  MapPinned,
  HeartHandshake,
  Quote,
  CheckCircle2,
  Hotel,
  Plane,
  Mountain,
  BriefcaseBusiness,
  Target,
  Telescope,
  Layers,
  Heart,
  Wallet,
  Lightbulb,
  Headset,
  Globe,
  Phone,
  MessageCircle,
  ArrowRight,
  type LucideIcon,
} from "lucide-react";
import styles from "./AboutUs.module.css";

const unsplash = (id: string, width = 1600) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=80`;

const FALLBACKS: Record<string, string> = {
  hero: "/hero4.jpeg",
  "meaning-1": "/hero1.jpeg",
  "meaning-2": "/New-images/Luxury%20Properties.jpg",
  "meaning-3": unsplash("photo-1512343879784-a960bf40e7f2"),
  story: "/hero2.jpeg",
  "service-1": "/hotel-hero.jpeg",
  "service-2": "/New-images/Flights.jpg",
  "service-3": "/packages-hero.jpeg",
  "service-4": "/tour-packages.png",
  "homestay-1": "/homestay-hero.jpeg",
  "homestay-2": "/hero3.jpeg",
  "homestay-3": "/New-images/Homestay.jpg",
  "destination-1": unsplash("photo-1626621341517-bbf3d9990a23"),
  "destination-2": unsplash("photo-1582510003544-4d00b7f74220"),
  "destination-3": unsplash("photo-1587474260584-136574528ed5"),
  "destination-4": unsplash("photo-1596895111956-bf1cf0599ce5"),
  "destination-5": unsplash("photo-1605649487212-47bdab064df7"),
  "destination-6": unsplash("photo-1576487246293-e1291136b69b"),
};

const MEANING_SLOTS = [
  { key: "meaning-1", alt: "Himalayan mountains" },
  { key: "meaning-2", alt: "Royal Indian heritage" },
  { key: "meaning-3", alt: "Indian coastline" },
] as const;

function isUsableImageUrl(url: string | undefined): url is string {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.includes("coresg-normal.trae.ai")) return false;
  if (trimmed.includes("text_to_image")) return false;
  return (
    trimmed.startsWith("/") ||
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://")
  );
}

const VISION_POINTS: { icon: LucideIcon; text: string }[] = [
  {
    icon: Compass,
    text: "We believe travel should feel personal — planned around people, places and purpose, not just a price.",
  },
  {
    icon: HeartHandshake,
    text: "Local hosts and communities sit at the centre of every stay, so journeys support the places travellers love.",
  },
  {
    icon: Layers,
    text: "From hotels and homestays to experiences, we bring India’s hospitality together on one trusted platform.",
  },
  {
    icon: Globe,
    text: "Our long-term aim is to make meaningful Indian travel simple, transparent and memorable for every guest.",
  },
];

const SERVICES: {
  title: string;
  icon: LucideIcon;
  imageKey: string;
  items: string[];
  comingSoon?: boolean;
}[] = [
  {
    title: "Accommodation",
    icon: Hotel,
    imageKey: "service-1",
    items: [
      "Handpicked hotels across popular Indian destinations",
      "Verified homestays with genuine local hospitality",
      "Comfort-first stays for families, couples and groups",
    ],
  },
  {
    title: "Travel & Transportation",
    icon: Plane,
    imageKey: "service-2",
    items: ["Flights", "Trains", "Buses", "Cabs"],
    comingSoon: true,
  },
  {
    title: "Holiday & Experiences",
    icon: Mountain,
    imageKey: "service-3",
    items: [
      "Curated holiday packages",
      "Adventure and mountain itineraries",
      "Cultural and heritage experiences",
    ],
  },
  {
    title: "Additional Services",
    icon: BriefcaseBusiness,
    imageKey: "service-4",
    items: [
      "Corporate and group travel support",
      "Custom itinerary planning",
      "Dedicated assistance before and during your trip",
    ],
  },
];

const WHY_CARDS: { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: Layers,
    title: "One platform",
    text: "Discover stays, compare options and book with a consistent experience built for Indian travel.",
  },
  {
    icon: Heart,
    title: "Local hospitality",
    text: "We champion hosts who welcome guests like family — especially through authentic homestays.",
  },
  {
    icon: Wallet,
    title: "Transparent pricing",
    text: "Clear rates and policies so you know what you are paying for, without last-minute surprises.",
  },
  {
    icon: Lightbulb,
    title: "Thoughtful planning",
    text: "Recommendations that respect destination, season and travel style rather than generic listings.",
  },
  {
    icon: Headset,
    title: "Human support",
    text: "A team that stays reachable when plans change, from enquiry through checkout and beyond.",
  },
  {
    icon: Globe,
    title: "India-first growth",
    text: "We are expanding destination by destination, with depth in the regions we know best.",
  },
];

const DESTINATIONS = [
  { key: "destination-1", name: "Uttarakhand" },
  { key: "destination-2", name: "Uttar Pradesh" },
  { key: "destination-3", name: "Delhi NCR" },
  { key: "destination-4", name: "Jammu & Kashmir" },
  { key: "destination-5", name: "Himachal Pradesh" },
  { key: "destination-6", name: "Madhya Pradesh" },
];

function Reveal({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -40px 0px" },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={`${styles.reveal} ${visible ? styles.revealVisible : ""} ${className}`}
    >
      {children}
    </div>
  );
}

function SlotImage({
  src,
  fallback,
  alt,
  sizes,
  priority = false,
}: {
  src: string;
  fallback: string;
  alt: string;
  sizes: string;
  priority?: boolean;
}) {
  const [current, setCurrent] = useState(src);

  useEffect(() => {
    setCurrent(src);
  }, [src]);

  return (
    <Image
      src={current}
      alt={alt}
      fill
      sizes={sizes}
      priority={priority}
      unoptimized
      style={{ objectFit: "cover" }}
      onError={() => {
        if (current !== fallback) setCurrent(fallback);
      }}
    />
  );
}

function FlowImage({
  src,
  fallback,
  alt,
}: {
  src: string;
  fallback: string;
  alt: string;
}) {
  const [current, setCurrent] = useState(src);

  useEffect(() => {
    setCurrent(src);
  }, [src]);

  return (
    <img
      src={current}
      alt={alt}
      onError={() => {
        if (current !== fallback) setCurrent(fallback);
      }}
    />
  );
}

export default function AboutUsClient() {
  const [media, setMedia] = useState<Record<string, string>>({});

  useEffect(() => {
    let cancelled = false;
    fetch("/api/admin/about-us-images", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        const next: Record<string, string> = {};
        const images = data?.images || {};
        for (const key of Object.keys(images)) {
          if (isUsableImageUrl(images[key]?.url)) next[key] = images[key].url.trim();
        }
        setMedia(next);
      })
      .catch(() => {
        /* keep fallback artwork */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const src = (key: string) => {
    const fallback = FALLBACKS[key];
    const override = media[key];
    return isUsableImageUrl(override) ? override : fallback;
  };

  return (
    <div className={styles.page}>
      <Header solidHeader />

      <section className={styles.hero}>
        <div className={styles.heroText}>
          <p className={styles.heroLabel}>About Yatra Expertz</p>
          <h1 className={styles.heroTitle}>
            Your Journey, <span className={styles.blue}>Our Passion</span>
          </h1>
          <p className={styles.heroLead}>
            Yatra Expertz is an India-focused travel platform dedicated to
            meaningful journeys, local hospitality and transforming how guests
            discover stays across the country.
          </p>
          <p className={styles.heroTagline}>Har Yatra Banaye Yadgaar</p>
          <div className={styles.heroUnderline} />
        </div>
        <div className={styles.heroImage}>
          <SlotImage
            src={src("hero")}
            fallback={FALLBACKS.hero}
            alt="Himalayan landscape at sunrise"
            sizes="(max-width: 900px) 100vw, 50vw"
            priority
          />
        </div>
      </section>

      <div className={styles.heroStrip}>
        <div className={styles.heroStripInner}>
          <div className={styles.heroStripItem}>
            <Compass size={28} />
            <span>India-first travel</span>
          </div>
          <div className={styles.heroStripItem}>
            <MapPinned size={28} />
            <span>Destinations with depth</span>
          </div>
          <div className={styles.heroStripItem}>
            <HeartHandshake size={28} />
            <span>Hospitality that feels local</span>
          </div>
        </div>
      </div>

      <section className={`${styles.section} ${styles.sectionLight}`}>
        <div className={styles.container}>
          <Reveal className={styles.center}>
            <p className={styles.label}>Why we exist</p>
            <h2 className={styles.heading}>The meaning of travel</h2>
            <p className={styles.body} style={{ maxWidth: 720 }}>
              Travel is more than movement between places. It is the mountain
              morning, the palace courtyard, the shoreline at dusk — and the
              people who make those moments feel like home.
            </p>
            <span className={styles.underline} />
          </Reveal>
          <Reveal>
            <div className={styles.mosaic}>
              {MEANING_SLOTS.map((slot) => (
                <FlowImage
                  key={slot.key}
                  src={src(slot.key)}
                  fallback={FALLBACKS[slot.key]}
                  alt={slot.alt}
                />
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.container}>
          <div className={styles.storyGrid}>
            <Reveal>
              <div className={styles.storyImage}>
                <FlowImage
                  src={src("story")}
                  fallback={FALLBACKS.story}
                  alt="Heritage town in the Himalayan foothills"
                />
              </div>
            </Reveal>
            <Reveal>
              <p className={styles.label}>Our story</p>
              <h2 className={styles.heading}>
                Built from a love of Indian journeys
              </h2>
              <span className={`${styles.underline} ${styles.underlineLeft}`} />
              <p className={styles.body} style={{ marginTop: 24 }}>
                Yatra Expertz began with a simple idea: travellers should find
                stays they can trust, and hosts should be able to share the
                character of their place with the world.
              </p>
              <p className={styles.body}>
                What started around the hills and heritage towns we know best
                has grown into a platform for hotels, homestays and experiences
                — always with the same promise of care, clarity and connection.
              </p>
            </Reveal>
          </div>
        </div>
      </section>

      <section className={`${styles.section} ${styles.sectionWarm}`}>
        <div className={styles.container}>
          <Reveal className={styles.center}>
            <p className={styles.label}>How we think</p>
            <h2 className={styles.heading}>A vision for better travel</h2>
            <p className={styles.body} style={{ maxWidth: 720 }}>
              We design every listing, policy and conversation around the guest
              experience — and around the communities that make travel in India
              unforgettable.
            </p>
            <span className={styles.underline} />
          </Reveal>
          <Reveal>
            <div className={styles.visionGrid}>
              {VISION_POINTS.map((point, index) => {
                const Icon = point.icon;
                return (
                  <article
                    key={point.text}
                    className={`${styles.visionCard} ${
                      index === VISION_POINTS.length - 1 && VISION_POINTS.length % 2 === 1
                        ? styles.visionCardFull
                        : ""
                    }`}
                  >
                    <div className={styles.visionIcon}>
                      <Icon size={22} />
                    </div>
                    <p>{point.text}</p>
                  </article>
                );
              })}
            </div>
            <div className={styles.quotePanel}>
              <Quote size={72} />
              <p>
                When travel is planned with heart, a stay becomes a story — and
                every yatra becomes yaadgaar.
              </p>
            </div>
          </Reveal>
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.container}>
          <Reveal className={styles.center}>
            <p className={styles.label}>What we offer</p>
            <h2 className={styles.heading}>Everything your journey needs</h2>
            <p className={styles.body} style={{ maxWidth: 720 }}>
              Book trusted stays today, and look ahead to a complete travel
              companion for India — from transport to experiences.
            </p>
            <span className={styles.underline} />
          </Reveal>
          <div className={styles.servicesGrid}>
            {SERVICES.map((service) => {
              const Icon = service.icon;
              return (
                <Reveal key={service.title}>
                  <article className={styles.serviceCard}>
                    <div className={styles.serviceCardImage}>
                      <SlotImage
                        src={src(service.imageKey)}
                        fallback={FALLBACKS[service.imageKey]}
                        alt={service.title}
                        sizes="(max-width: 900px) 100vw, 50vw"
                      />
                    </div>
                    <div className={styles.serviceCardBody}>
                      <div className={styles.serviceCardHead}>
                        <div className={styles.serviceCardIcon}>
                          <Icon size={20} />
                        </div>
                        <h3>
                          {service.title}
                          {service.comingSoon ? (
                            <span className={styles.comingSoon}>Coming soon</span>
                          ) : null}
                        </h3>
                      </div>
                      <ul>
                        {service.items.map((item) => (
                          <li key={item}>
                            <CheckCircle2 size={16} />
                            {item}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </article>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>

      <section className={`${styles.section} ${styles.sectionHomestay}`}>
        <div className={styles.container}>
          <div className={styles.homestayGrid}>
            <Reveal>
              <p className={styles.label}>Homestay culture</p>
              <h2 className={styles.heading}>Stay where India feels personal</h2>
              <span className={`${styles.underline} ${styles.underlineLeft}`} />
              <p className={styles.body} style={{ marginTop: 24 }}>
                Homestays are the soul of Yatra Expertz. They are where guests
                share meals, stories and landscapes with people who belong to
                the place — not just a property.
              </p>
              <p className={styles.body}>
                We work with hosts to present authentic rooms, honest amenities
                and a welcome that cannot be manufactured in a chain hotel.
              </p>
              <Link href="/homestays" className={styles.btnPrimary}>
                Explore homestays
                <ArrowRight size={18} />
              </Link>
            </Reveal>
            <Reveal>
              <div className={styles.homestayMosaic}>
                <div className={styles.big}>
                  <FlowImage
                    src={src("homestay-1")}
                    fallback={FALLBACKS["homestay-1"]}
                    alt="Himalayan homestay"
                  />
                </div>
                <FlowImage
                  src={src("homestay-2")}
                  fallback={FALLBACKS["homestay-2"]}
                  alt="Homestay bedroom"
                />
                <FlowImage
                  src={src("homestay-3")}
                  fallback={FALLBACKS["homestay-3"]}
                  alt="Local Indian cuisine"
                />
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.container}>
          <Reveal className={styles.center}>
            <p className={styles.label}>Purpose</p>
            <h2 className={styles.heading}>Mission &amp; vision</h2>
            <span className={styles.underline} />
          </Reveal>
          <Reveal>
            <div className={styles.mvGrid}>
              <article className={`${styles.mvCard} ${styles.mvMission}`}>
                <div className={styles.mvIcon}>
                  <Target size={28} />
                </div>
                <h3>Our mission</h3>
                <p>
                  To make meaningful Indian travel easy to discover and book —
                  connecting guests with trusted stays and hosts who care about
                  every yatra.
                </p>
              </article>
              <article className={`${styles.mvCard} ${styles.mvVision}`}>
                <div className={styles.mvIcon}>
                  <Telescope size={28} />
                </div>
                <h3>Our vision</h3>
                <p>
                  To become India’s most trusted platform for stays and
                  experiences, where every journey is personal, responsible and
                  unforgettable.
                </p>
              </article>
            </div>
          </Reveal>
        </div>
      </section>

      <section className={`${styles.section} ${styles.sectionLight}`}>
        <div className={styles.container}>
          <Reveal className={styles.center}>
            <p className={styles.label}>Why travellers choose us</p>
            <h2 className={styles.heading}>Why Yatra Expertz</h2>
            <span className={styles.underline} />
          </Reveal>
          <div className={styles.whyGrid}>
            {WHY_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <Reveal key={card.title}>
                  <article className={styles.whyCard}>
                    <div className={styles.whyIcon}>
                      <Icon size={24} />
                    </div>
                    <h3>{card.title}</h3>
                    <p>{card.text}</p>
                  </article>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>

      <section className={`${styles.section} ${styles.sectionDark}`}>
        <div className={styles.container}>
          <Reveal className={styles.center}>
            <p className={styles.label}>Where we go</p>
            <h2 className={styles.heading}>Destinations we are growing in</h2>
            <p className={styles.body} style={{ maxWidth: 720 }}>
              We start with regions we understand deeply, then expand with the
              same standard of stays, hosts and guest care.
            </p>
            <span className={styles.underline} />
          </Reveal>
          <div className={styles.destGrid}>
            {DESTINATIONS.map((destination) => (
              <Reveal key={destination.key}>
                <article className={styles.destCard}>
                  <div className={styles.destImage}>
                    <SlotImage
                      src={src(destination.key)}
                      fallback={FALLBACKS[destination.key]}
                      alt={destination.name}
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    />
                  </div>
                  <h3>{destination.name}</h3>
                </article>
              </Reveal>
            ))}
          </div>
          <p className={styles.destClosing}>
            From the Himalayas to the heart of India — one platform, many
            unforgettable stays.
          </p>
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.container}>
          <Reveal>
            <div className={styles.founders}>
              <div className={styles.founderQuoteIcon}>
                <Quote size={28} />
              </div>
              <blockquote>
                <p>
                  We started Yatra Expertz because we wanted travel in India to
                  feel closer — closer to the land, closer to local hosts, and
                  closer to the reason people leave home in the first place.
                </p>
                <p>
                  If a guest returns with a story they will tell for years, we
                  have done our work.
                </p>
              </blockquote>
              <p className={styles.founderAttr}>The founders, Yatra Expertz</p>
            </div>
          </Reveal>
        </div>
      </section>

      <section className={styles.cta}>
        <div className={styles.container}>
          <h2>Begin your next yatra</h2>
          <p className={styles.ctaTagline}>Your journey, our passion.</p>
          <p className={styles.ctaHindi}>Har Yatra Banaye Yadgaar</p>
          <div className={styles.ctaButtons}>
            <Link href="/homestays" className={styles.btnPrimary}>
              Browse homestays
              <ArrowRight size={18} />
            </Link>
            <Link href="/hotels" className={styles.btnGhost}>
              Explore hotels
            </Link>
          </div>
          <div className={styles.ctaContact}>
            <span className={styles.ctaContactItem}>
              <Phone size={16} />
              <a href="tel:+918923992522">+91 89239 92522</a>
            </span>
            <span className={styles.ctaContactItem}>
              <MessageCircle size={16} />
              <a
                href="https://wa.me/918923992522?text=Hello%20YatraExpertz%2C%20I%20need%20assistance"
                target="_blank"
                rel="noreferrer"
              >
                Chat on WhatsApp
              </a>
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
