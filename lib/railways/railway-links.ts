/**
 * Verified official railway external destinations.
 *
 * Only fixed, allowlisted HTTPS URLs live here — no unrestricted redirect
 * endpoint exists. All booking is completed on the official IRCTC website;
 * Yatra Expertz never processes railway payments or issues tickets.
 */

export const RAILWAY_LINKS = {
  /** Official IRCTC train search — primary booking destination. */
  irctcTrainSearch: "https://www.irctc.co.in/nget/train-search",
  /** Official Indian Railways PNR enquiry. */
  pnrEnquiry:
    "https://www.indianrail.gov.in/enquiry/PNR/PnrEnquiry.html?locale=en",
  /** Official National Train Enquiry System — live running status. */
  ntes: "https://enquiry.indianrail.gov.in/ntes/",
  /** Official NTES — check trains between two stations. */
  ntesTrainsBetweenStations: "https://enquiry.indianrail.gov.in/ntes/station-between-enquiry.html",
  /** Official NTES — cancelled trains. */
  ntesCancelledTrains: "https://enquiry.indianrail.gov.in/ntes/CancelledTrains.html",
  /** Official NTES — rescheduled trains. */
  ntesRescheduledTrains: "https://enquiry.indianrail.gov.in/ntes/RescheduledTrains.html",
  /** Official NTES — diverted trains. */
  ntesDivertedTrains: "https://enquiry.indianrail.gov.in/ntes/DivertedTrains.html",
  /** Official NTES — live station / arrivals-departures board. */
  ntesStationEnquiry: "https://enquiry.indianrail.gov.in/ntes/station-enquiry.html",
  /** Official NTES — train schedule enquiry. */
  ntesTrainSchedule: "https://enquiry.indianrail.gov.in/ntes/train-enquiry.html",
  /** Official NTES — seat availability enquiry. */
  ntesSeatAvailability: "https://enquiry.indianrail.gov.in/ntes/seat-availability.html",
  /** Official NTES — fare enquiry. */
  ntesFareEnquiry: "https://enquiry.indianrail.gov.in/ntes/fare-enquiry.html",
  /** Official IRCTC — traveller login / bookings. */
  irctcLogin: "https://www.irctc.co.in/nget/user-registration",
} as const;

export function buildIrctcTrainSearchUrl(input: {
  fromCode?: string;
  toCode?: string;
  journeyDate?: string;
}): string {
  // Only the fixed official base URL is used. IRCTC does not publish a stable
  // documented deep-link parameter contract for prefilling the search form,
  // so journey details are NOT appended as invented parameters — the traveller
  // re-enters them on IRCTC (communicated in the UI).
  void input;
  return RAILWAY_LINKS.irctcTrainSearch;
}
