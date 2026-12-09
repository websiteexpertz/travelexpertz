/**
 * Yatra Expertz — Cab Booking Voucher & Invoice PDF Generators
 * Generates branded A4 PDFs in-memory using PDFKit. Documents are produced
 * on demand from the authoritative cabBookings record, so repeated downloads
 * never create duplicate persisted documents.
 */

import PDFDocument from "pdfkit";

export interface CabDocumentData {
  bookingReference: string;
  status: string;
  paymentStatus: string;
  paymentMethod: string;
  paidAt?: Date | string | null;
  cashfreeOrderId: string;
  paymentId: string;
  tripType: string;
  vehicleModel: string;
  vehicleCategory: string;
  vehicleFuelType: string;
  vehicleColor: string;
  vehicleRegistration: string;
  driverName: string;
  driverPhone: string;
  pickupLocation: string;
  dropoffLocation: string;
  stops: string[];
  pickupAt: Date | string;
  returnAt?: Date | string | null;
  rentalPackage: string;
  passengers: number;
  luggage: number;
  distanceKm: number;
  fareBase: number;
  farePerKm: number;
  fareSubtotal?: number | null;
  driverAllowance: number;
  roofCarrierFare: number;
  governmentTax: number;
  governmentTaxPercent: number;
  estimatedFare: number;
  fullName: string;
  email: string;
  phone: string;
  pickupAddress: string;
  dropAddress: string;
  specialRequests: string;
  createdAt: Date | string;
}

const NAVY = "#0f172a";
const BLUE = "#005FCC";
const GRAY = "#475467";
const LIGHT = "#f8fafc";
const BORDER = "#e2e8f0";
const GREEN = "#166534";
const AMBER = "#92400e";

const inr = (n: number) => `Rs. ${Number(n || 0).toLocaleString("en-IN")}`;

function fmtDateTime(value?: Date | string | null): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

const TRIP_LABELS: Record<string, string> = {
  "one-way": "Outstation One-Way",
  "round-trip": "Outstation Round Trip",
  "airport-transfer": "Airport Transfer",
  "hourly-rental": "Hourly Rental",
};

function buildPdf(
  title: string,
  subtitle: string,
  docNumber: string,
  drawBody: (doc: PDFKit.PDFDocument, y: number) => number,
): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 40,
      info: { Title: `Yatra Expertz ${title} - ${docNumber}`, Author: "Yatra Expertz" },
    });
    const chunks: Buffer[] = [];
    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const pageWidth = 595.28;
    const margin = 40;
    const contentWidth = pageWidth - margin * 2;

    doc.rect(margin, 25, contentWidth, 4).fill(BLUE);
    doc.fillColor(NAVY).font("Helvetica-Bold").fontSize(20).text("YATRA EXPERTZ", margin, 40);
    doc.fillColor(GRAY).font("Helvetica").fontSize(8.5).text("Har Yatra Banaye Yadgaar", margin, 62);
    doc.fillColor(GRAY).fontSize(8).text("https://www.yatraexpertz.com | support@yatraexpertz.com", margin, 73);
    doc.fillColor(BLUE).font("Helvetica-Bold").fontSize(12).text(title, margin, 42, {
      align: "right",
      width: contentWidth,
    });
    doc.fillColor(NAVY).font("Helvetica-Bold").fontSize(10).text(`${subtitle}: ${docNumber}`, margin, 58, {
      align: "right",
      width: contentWidth,
    });
    doc.moveTo(margin, 92).lineTo(margin + contentWidth, 92).strokeColor(BORDER).lineWidth(1).stroke();

    const endY = drawBody(doc, 104);

    const footerY = Math.max(endY + 16, 720);
    doc.moveTo(margin, footerY).lineTo(margin + contentWidth, footerY).strokeColor(BORDER).lineWidth(1).stroke();
    doc.fillColor(GRAY).font("Helvetica").fontSize(7.5).text(
      "Need help? 24x7 Customer Support: support@yatraexpertz.com",
      margin,
      footerY + 8,
      { align: "center", width: contentWidth },
    );
    doc.text(
      "This is an electronically generated document and does not require a physical signature. Powered by Yatra Expertz.",
      margin,
      footerY + 20,
      { align: "center", width: contentWidth },
    );

    doc.end();
  });
}

function sectionTitle(doc: PDFKit.PDFDocument, x: number, y: number, text: string) {
  doc.fillColor(BLUE).font("Helvetica-Bold").fontSize(9).text(text, x, y);
}

function field(doc: PDFKit.PDFDocument, x: number, y: number, label: string, value: string, width = 240) {
  doc.fillColor(GRAY).font("Helvetica").fontSize(7.5).text(label, x, y, { width });
  doc.fillColor(NAVY).font("Helvetica-Bold").fontSize(9).text(value || "—", x, y + 10, { width });
}

function fareRows(doc: PDFKit.PDFDocument, x: number, startY: number, w: number, d: CabDocumentData) {
  const rows: [string, number][] = [
    ["Base Fare", Number(d.fareBase) || 0],
    [`Distance Charge (${Number(d.distanceKm || 0)} km × ${inr(Number(d.farePerKm) || 0)}/km)`, Math.max(0, Math.round((Number(d.distanceKm) || 0) * (Number(d.farePerKm) || 0)))],
  ];
  if (Number(d.driverAllowance) > 0) rows.push(["Driver Allowance", Number(d.driverAllowance)]);
  if (Number(d.roofCarrierFare) > 0) rows.push(["Roof Carrier", Number(d.roofCarrierFare)]);
  rows.push([`Taxes & Fees${d.governmentTaxPercent ? ` (${d.governmentTaxPercent}%)` : ""}`, Number(d.governmentTax) || 0]);

  let y = startY;
  doc.rect(x, y, w, 18).fill("#f1f5f9");
  doc.fillColor(NAVY).font("Helvetica-Bold").fontSize(8).text("DESCRIPTION", x + 10, y + 5);
  doc.text("AMOUNT (INR)", x + w - 110, y + 5, { align: "right", width: 100 });
  y += 22;

  for (const [label, amount] of rows) {
    doc.fillColor(NAVY).font("Helvetica").fontSize(8.5).text(label, x + 10, y, { width: w - 130 });
    doc.text(inr(amount), x + w - 110, y, { align: "right", width: 100 });
    y += 15;
  }
  doc.moveTo(x, y).lineTo(x + w, y).strokeColor(BORDER).lineWidth(0.5).stroke();
  y += 6;
  doc.fillColor(NAVY).font("Helvetica-Bold").fontSize(9).text("Total Amount", x + 10, y);
  doc.text(inr(d.estimatedFare), x + w - 110, y, { align: "right", width: 100 });
  return y + 16;
}

function paymentRows(doc: PDFKit.PDFDocument, x: number, startY: number, w: number, d: CabDocumentData) {
  let y = startY;
  const paid = d.paymentStatus === "paid";
  const lines: [string, string][] = [
    ["Booking Amount", inr(d.estimatedFare)],
    ["Amount Paid", paid ? inr(d.estimatedFare) : inr(0)],
    ["Remaining Balance", paid ? "Rs. 0 (Fully Paid)" : inr(d.estimatedFare)],
    ["Payment Method", d.paymentMethod || (paid ? "Cashfree" : "—")],
    ["Payment Date & Time", fmtDateTime(d.paidAt)],
    ["Cashfree Order ID", d.cashfreeOrderId || "—"],
    ["Transaction Reference", d.paymentId || d.cashfreeOrderId || "—"],
    ["Payment Status", paid ? "PAID (Verified)" : String(d.paymentStatus || "unpaid").toUpperCase()],
  ];
  for (const [label, value] of lines) {
    doc.fillColor(GRAY).font("Helvetica").fontSize(8).text(label, x, y, { width: w * 0.45 });
    doc.fillColor(NAVY).font("Helvetica-Bold").fontSize(8.5).text(value, x + w * 0.48, y, { width: w * 0.5 });
    y += 15;
  }
  return y;
}

export function generateCabVoucherPdf(data: CabDocumentData): Promise<Buffer> {
  return buildPdf(
    "BOOKING VOUCHER",
    "Voucher No",
    data.bookingReference,
    (doc, y) => {
      const margin = 40;
      const w = 515.28;
      const colW = (w - 16) / 2;

      const paid = data.paymentStatus === "paid";
      const bannerBg = paid ? "#f0fdf4" : "#fffbeb";
      const bannerBorder = paid ? "#bbf7d0" : "#fef3c7";
      const bannerText = paid ? GREEN : AMBER;
      doc.roundedRect(margin, y, w, 24, 4).fillAndStroke(bannerBg, bannerBorder);
      doc.fillColor(bannerText).font("Helvetica-Bold").fontSize(8.5).text(
        `STATUS: ${paid ? "PAYMENT SUCCESSFUL" : String(data.status).toUpperCase()}  |  BOOKING REF: ${data.bookingReference}`,
        margin + 12, y + 8,
      );
      y += 36;

      // Journey + vehicle card
      doc.roundedRect(margin, y, w, 150, 6).fillAndStroke(LIGHT, BORDER);
      sectionTitle(doc, margin + 12, y + 10, "JOURNEY DETAILS");
      field(doc, margin + 12, y + 24, "Trip Type", TRIP_LABELS[data.tripType] || data.tripType);
      field(doc, margin + colW + 16, y + 24, "Pickup", data.pickupLocation);
      field(doc, margin + 12, y + 52, "Drop-off", data.dropoffLocation, colW);
      field(doc, margin + colW + 16, y + 52, "Pickup Date & Time", fmtDateTime(data.pickupAt));
      if (data.returnAt) field(doc, margin + 12, y + 80, "Return Date & Time", fmtDateTime(data.returnAt));
      if (data.rentalPackage) field(doc, margin + colW + 16, y + 80, "Rental Package", data.rentalPackage);
      field(doc, margin + 12, y + 108, `Passengers: ${data.passengers}   Luggage: ${data.luggage}   Distance: ${data.distanceKm} km`, "");
      if (data.stops?.length) {
        field(doc, margin + 12, y + 124, `Stops: ${data.stops.join(", ")}`, "", w - 24);
      }

      sectionTitle(doc, margin + 12, y + 138, "VEHICLE");
      const vehicleLine = [
        data.vehicleModel ? `${data.vehicleModel} (${data.vehicleCategory})` : data.vehicleCategory,
        data.vehicleFuelType,
        data.vehicleColor,
        data.vehicleRegistration ? `Reg: ${data.vehicleRegistration}` : "",
        data.driverName ? `Driver: ${data.driverName}${data.driverPhone ? ` (${data.driverPhone})` : ""}` : "",
      ].filter(Boolean).join("  ·  ");
      doc.fillColor(NAVY).font("Helvetica").fontSize(8.5).text(vehicleLine, margin + 12, y + 128, { width: w - 24 });
      y += 166;

      // Traveller card
      doc.roundedRect(margin, y, w, 86, 6).fillAndStroke(LIGHT, BORDER);
      sectionTitle(doc, margin + 12, y + 10, "TRAVELLER DETAILS");
      field(doc, margin + 12, y + 24, "Full Name", data.fullName);
      field(doc, margin + colW + 16, y + 24, "Email", data.email, colW);
      field(doc, margin + 12, y + 50, "Mobile", data.phone);
      field(doc, margin + colW + 16, y + 50, "Booked On", fmtDateTime(data.createdAt));
      if (data.specialRequests) {
        doc.fillColor(GRAY).font("Helvetica").fontSize(7.5).text("Additional Instructions", margin + 12, y + 74, { width: colW });
        doc.fillColor(NAVY).font("Helvetica").fontSize(8.5).text(data.specialRequests, margin + 12, y + 84, { width: w - 24 });
      }
      y += 100;

      // Fare + payment
      sectionTitle(doc, margin, y, "FARE BREAKUP");
      y = fareRows(doc, margin, y + 12, w, data);
      y += 8;
      sectionTitle(doc, margin, y, "PAYMENT DETAILS");
      paymentRows(doc, margin, y + 12, w, data);
      return y + 12 + 8 * 15 + 20;
    },
  );
}

export function generateCabInvoicePdf(data: CabDocumentData): Promise<Buffer> {
  const invoiceNumber = `INV-${String(data.bookingReference).replace(/[^A-Za-z0-9]/g, "")}`;
  return buildPdf(
    "TAX INVOICE",
    "Invoice No",
    invoiceNumber,
    (doc, y) => {
      const margin = 40;
      const w = 515.28;
      const colW = (w - 16) / 2;

      doc.roundedRect(margin, y, w, 96, 6).fillAndStroke(LIGHT, BORDER);
      sectionTitle(doc, margin + 12, y + 10, "BILLED TO");
      doc.fillColor(NAVY).font("Helvetica-Bold").fontSize(11).text(data.fullName || "Traveller", margin + 12, y + 24);
      doc.fillColor(GRAY).font("Helvetica").fontSize(8.5).text(`Email: ${data.email}`, margin + 12, y + 40);
      doc.fillColor(GRAY).fontSize(8.5).text(`Phone: ${data.phone}`, margin + 12, y + 52);

      sectionTitle(doc, margin + colW + 16, y + 10, "SERVICE DETAILS");
      const rightX = margin + colW + 16;
      doc.fillColor(NAVY).font("Helvetica-Bold").fontSize(10).text(
        `${data.vehicleModel || "Cab"} — ${TRIP_LABELS[data.tripType] || data.tripType}`,
        rightX, y + 24, { width: colW - 12 },
      );
      doc.fillColor(GRAY).font("Helvetica").fontSize(8.5).text(
        `${data.pickupLocation} → ${data.dropoffLocation}`,
        rightX, y + 40, { width: colW - 12 },
      );
      doc.fillColor(GRAY).fontSize(8.5).text(
        `Pickup: ${fmtDateTime(data.pickupAt)}${data.returnAt ? ` | Return: ${fmtDateTime(data.returnAt)}` : ""}`,
        rightX, y + 54, { width: colW - 12 },
      );
      y += 112;

      sectionTitle(doc, margin, y, "LINE ITEMS");
      y = fareRows(doc, margin, y + 12, w, data);
      y += 8;
      sectionTitle(doc, margin, y, "TRANSACTION DETAILS");
      paymentRows(doc, margin, y + 12, w, data);
      return y + 12 + 8 * 15 + 24;
    },
  );
}
