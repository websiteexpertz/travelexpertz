import type { Metadata } from "next";
import { CalendarX } from "lucide-react";
import PolicyLayout from "../components/PolicyLayout";
import PolicyContent, { PolicyNote } from "../components/PolicyContent";

export const metadata: Metadata = {
  title: "Cancellation Policy | YatraExpertz",
  description:
    "Official Yatra Expertz Cancellation Policy — cancellation charges, conditions, refunds and special conditions applicable to eligible bookings.",
};

export default function CancellationPolicyPage() {
  return (
    <PolicyLayout title="Cancellation Policy" icon={CalendarX}>
      <PolicyContent>
        <h2>Cancellation &amp; Refund Policy</h2>
        <p>
          At Yatra Expertz, we understand that travel plans may change. We aim to
          make the cancellation process transparent and straightforward for our
          customers.
        </p>

        <h3>1. Cancellation Charges</h3>
        <p>The following cancellation charges will apply to eligible bookings:</p>
        <table>
          <thead>
            <tr>
              <th>Cancellation Time</th>
              <th>Cancellation Charges</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Before 24 hours of Check-In</td>
              <td>100% of Booking Charges</td>
            </tr>
            <tr>
              <td>Within 24 hours of Check-In</td>
              <td>50% of Booking Charges</td>
            </tr>
          </tbody>
        </table>

        <h3>2. Cancellation Conditions</h3>
        <ul>
          <li>
            Cancellations are permitted only before the scheduled Check-In Time.
          </li>
          <li>
            No cancellation requests will be accepted after the Check-In Time.
          </li>
          <li>
            Cancellation requests must be submitted through the official Yatra
            Expertz website or customer support channels.
          </li>
          <li>
            The cancellation time will be calculated based on the scheduled
            Check-In Time mentioned in the booking confirmation.
          </li>
          <li>
            Once a cancellation is confirmed, applicable refunds will be
            processed according to the refund policy.
          </li>
        </ul>

        <h3>3. Refund Policy</h3>
        <ul>
          <li>
            Eligible refunds will be initiated to the original mode of payment.
          </li>
          <li>
            Refund processing time may vary depending on the payment gateway and
            the customer&apos;s bank.
          </li>
          <li>
            Any non-refundable charges, taxes or third-party service fees, where
            applicable and disclosed at the time of booking, may be excluded from
            the refund.
          </li>
        </ul>

        <h3>4. Special Conditions</h3>
        <ul>
          <li>
            Certain hotels, homestays, holiday packages and other travel services
            may have separate cancellation terms.
          </li>
          <li>
            Where supplier-specific cancellation conditions apply, those
            conditions will be displayed at the time of booking and will prevail
            for the relevant service.
          </li>
          <li>
            In case of cancellations by the service provider, Yatra Expertz will
            assist customers in accordance with the applicable supplier policy.
          </li>
        </ul>

        <h3>5. Contact Us</h3>
        <p>
          For cancellation requests or refund-related assistance, please contact:
        </p>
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

        <PolicyNote>
          Yatra Expertz reserves the right to update this policy from time to
          time. The cancellation terms applicable at the time of booking will
          govern the relevant reservation.
        </PolicyNote>
      </PolicyContent>
    </PolicyLayout>
  );
}
