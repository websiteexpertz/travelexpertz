import type { Metadata } from "next";
import { Wallet } from "lucide-react";
import PolicyLayout from "../components/PolicyLayout";
import PolicyContent, { PolicyNote } from "../components/PolicyContent";

export const metadata: Metadata = {
  title: "Refund Policy | YatraExpertz",
  description:
    "Official Yatra Expertz Refund Policy — eligibility, processing timelines, non-refundable bookings and support for hotel, homestay, flight, train, bus, package and cab bookings.",
};

export default function RefundPolicyPage() {
  return (
    <PolicyLayout title="Refund Policy" icon={Wallet}>
      <PolicyContent>
        <h2>Refund Policy</h2>
        <p>
          At Yatra Expertz, customer satisfaction is our priority. We strive to
          ensure a smooth and transparent booking experience. This Refund Policy
          explains the terms and conditions applicable to refunds for bookings
          made through www.yatraexpertz.com.
        </p>

        <h3>1. Eligibility for Refund</h3>
        <p>
          Refunds will be processed based on the applicable cancellation policy
          and the terms of the selected travel service.
        </p>
        <p>
          For eligible hotel and homestay bookings, the following cancellation
          charges apply:
        </p>
        <table>
          <thead>
            <tr>
              <th>Cancellation Time</th>
              <th>Cancellation Charges</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Before 24 hours of scheduled Check-In</td>
              <td>100% of Booking Charges</td>
            </tr>
            <tr>
              <td>Within 24 hours of scheduled Check-In</td>
              <td>50% of Booking Charges</td>
            </tr>
          </tbody>
        </table>
        <p>
          Cancellations are permitted only before the scheduled Check-In Time. No
          cancellation requests will be accepted after Check-In Time.
        </p>

        <h3>2. Refund Processing</h3>
        <ul>
          <li>
            Approved refunds will be initiated to the original payment method
            used at the time of booking.
          </li>
          <li>
            Refunds will generally be initiated within 7–10 business days after
            cancellation approval.
          </li>
          <li>
            The actual crediting time may vary depending on the bank, payment
            gateway or financial institution.
          </li>
          <li>Customers will be notified once the refund has been initiated.</li>
          <li>
            Any applicable non-refundable service fees, convenience fees or
            third-party charges disclosed during booking may be deducted from the
            refundable amount.
          </li>
        </ul>

        <h3>3. Non-Refundable Bookings</h3>
        <p>The following bookings may not be eligible for refunds:</p>
        <ul>
          <li>Bookings marked as non-refundable at the time of reservation.</li>
          <li>
            Bookings cancelled after the permitted cancellation deadline.
          </li>
          <li>
            No-show bookings where the customer fails to check in or use the
            booked service.
          </li>
          <li>
            Partially used travel services, unless otherwise specified by the
            service provider.
          </li>
        </ul>

        <h3>4. Flight, Train and Bus Ticket Refunds</h3>
        <ul>
          <li>
            Flight ticket refunds will be governed by the respective airline&apos;s
            cancellation and refund rules.
          </li>
          <li>
            Train ticket cancellations will be subject to applicable railway rules
            and cancellation charges.
          </li>
          <li>
            Bus ticket refunds will be governed by the respective bus
            operator&apos;s cancellation policy.
          </li>
          <li>
            Any applicable cancellation penalties, airline or operator charges
            and booking fees may be deducted before processing the refund.
          </li>
        </ul>

        <h3>5. Holiday Packages and Cab Bookings</h3>
        <ul>
          <li>
            Refunds for holiday packages and cab bookings will be subject to the
            cancellation terms communicated at the time of confirmation.
          </li>
          <li>
            Advance payments, hotel reservations, transportation arrangements and
            other third-party commitments may have separate refund conditions.
          </li>
          <li>
            Any non-refundable component will be communicated to the customer
            before booking confirmation.
          </li>
        </ul>

        <h3>6. Cancellation by Service Provider</h3>
        <p>
          If a hotel, homestay, airline, transport operator or other service
          provider cancels a confirmed booking:
        </p>
        <ul>
          <li>
            Yatra Expertz will assist the customer with the available refund or
            alternative arrangements.
          </li>
          <li>
            Refund eligibility and amounts will be determined by the applicable
            supplier terms and relevant regulations.
          </li>
          <li>
            Approved refunds will be initiated through the original payment method
            wherever possible.
          </li>
        </ul>

        <h3>7. Refund Status and Assistance</h3>
        <p>
          Customers can contact our support team to check the status of a refund
          or request assistance with a delayed refund.
        </p>
        <p>
          Please provide your booking ID and registered contact details when
          submitting a refund enquiry.
        </p>

        <h3>8. Contact Information</h3>
        <p>
          <strong>Yatra Expertz</strong>
          <br />
          Website:{" "}
          <a href="https://www.yatraexpertz.com" target="_blank" rel="noreferrer">
            www.yatraexpertz.com
          </a>
          <br />
          Phone / WhatsApp: <a href="tel:9762782223">9762782223</a>
        </p>

        <h3>9. Policy Updates</h3>
        <PolicyNote>
          Yatra Expertz reserves the right to modify or update this Refund Policy
          when required. The policy and service-specific terms applicable at the
          time of booking will govern the reservation, subject to applicable laws
          and regulations.
        </PolicyNote>
      </PolicyContent>
    </PolicyLayout>
  );
}
