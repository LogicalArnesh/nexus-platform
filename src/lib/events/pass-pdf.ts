import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import QRCode from "qrcode";

export type PassPdfInput = {
  token: string;
  publicId: string;
  attendeeName: string;
  attendeeEmail?: string;
  attendeePhone?: string;
  organization?: string;
  designation?: string;
  city?: string;
  eventName: string;
  venue?: string;
  startsAt?: string;
  endsAt?: string;
  category?: string;
  paymentAmount?: string;
  paymentReference?: string;
  paymentUtr?: string;
};

function clean(value?: string | null, fallback = "Not provided") {
  return (value || fallback).replace(/\s+/g, " ").normalize("NFKD").replace(/[^\x20-\x7E]/g, "?").trim().slice(0, 110);
}

export async function generatePassPdf(input: PassPdfInput): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`NEXUS Event Pass - ${input.publicId}`);
  pdf.setAuthor("NEXUS");
  pdf.setSubject(`Admission pass for ${input.eventName}`);

  const page = pdf.addPage([612, 792]);
  const { width, height } = page.getSize();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.08, 0.11, 0.18);
  const muted = rgb(0.39, 0.45, 0.54);
  const accent = rgb(0.34, 0.28, 0.84);
  const pale = rgb(0.94, 0.95, 1);

  page.drawRectangle({ x: 0, y: 0, width, height, color: rgb(0.97, 0.98, 1) });
  page.drawRectangle({ x: 28, y: 28, width: width - 56, height: height - 56, borderColor: rgb(0.82, 0.85, 0.91), borderWidth: 1, color: rgb(1, 1, 1) });
  page.drawRectangle({ x: 28, y: height - 142, width: width - 56, height: 114, color: ink });
  page.drawRectangle({ x: 28, y: height - 32, width: width - 56, height: 4, color: accent });

  page.drawText("NEXUS", { x: 52, y: height - 66, size: 12, font: bold, color: rgb(0.49, 0.88, 0.96) });
  page.drawText("DIGITAL ACCESS PASS", { x: 52, y: height - 98, size: 22, font: bold, color: rgb(1, 1, 1) });
  page.drawText("Present this pass at the event entrance.", { x: 52, y: height - 121, size: 9, font: regular, color: rgb(0.76, 0.81, 0.89) });

  page.drawText(clean(input.eventName, "Event"), { x: 52, y: height - 184, size: 20, font: bold, color: ink, maxWidth: 500 });
  page.drawText("ATTENDEE", { x: 52, y: height - 222, size: 8, font: bold, color: muted });
  page.drawText(clean(input.attendeeName), { x: 52, y: height - 246, size: 16, font: bold, color: ink });

  const leftX = 52;
  const rightX = 310;
  const labelSize = 7;
  const valueSize = 10;
  const detailRows: Array<[string, string, number, number]> = [
    ["EMAIL", clean(input.attendeeEmail), leftX, height - 286],
    ["PHONE", clean(input.attendeePhone), rightX, height - 286],
    ["ORGANIZATION", clean(input.organization), leftX, height - 336],
    ["ROLE / DESIGNATION", clean(input.designation), rightX, height - 336],
    ["CITY", clean(input.city), leftX, height - 386],
    ["TICKET CATEGORY", clean(input.category, "General"), rightX, height - 386],
    ["VENUE", clean(input.venue), leftX, height - 436],
    ["STARTS", clean(input.startsAt), rightX, height - 436],
    ["ENDS", clean(input.endsAt), leftX, height - 486],
    ["PASS ID", clean(input.publicId), rightX, height - 486],
  ];
  for (const [label, value, x, y] of detailRows) {
    page.drawText(label, { x, y, size: labelSize, font: bold, color: muted });
    page.drawText(value, { x, y: y - 17, size: valueSize, font: regular, color: ink, maxWidth: 230 });
    page.drawLine({ start: { x, y: y - 25 }, end: { x: x + 218, y: y - 25 }, thickness: 0.6, color: rgb(0.88, 0.9, 0.94) });
  }

  if (input.paymentReference) {
    page.drawText(`PAYMENT VERIFIED · INR ${clean(input.paymentAmount, "0.00")}`, {
      x: 52, y: 252, size: 8, font: bold, color: rgb(0.08, 0.48, 0.34), maxWidth: 508,
    });
    page.drawText(`PAYMENT REF: ${clean(input.paymentReference)} · UTR: ${clean(input.paymentUtr)}`, {
      x: 52, y: 237, size: 7, font: regular, color: muted, maxWidth: 508,
    });
  }

  page.drawRectangle({ x: 52, y: 82, width: 508, height: 142, color: pale, borderColor: rgb(0.87, 0.88, 0.95), borderWidth: 1 });
  const qr = await QRCode.toBuffer(input.token, { type: "png", errorCorrectionLevel: "Q", width: 360, margin: 1 });
  const qrImage = await pdf.embedPng(qr);
  page.drawImage(qrImage, { x: 70, y: 97, width: 112, height: 112 });
  page.drawText("ENTRY VERIFICATION", { x: 204, y: 190, size: 9, font: bold, color: accent });
  page.drawText("This QR code is linked to one registered attendee.", { x: 204, y: 165, size: 9, font: regular, color: ink });
  page.drawText("Keep this pass private. Do not share its QR code.", { x: 204, y: 148, size: 9, font: regular, color: muted });
  page.drawText(`Reference: ${clean(input.publicId)}`, { x: 204, y: 126, size: 8, font: regular, color: muted });

  page.drawText("NEXUS | Secure event registration", { x: 52, y: 48, size: 8, font: regular, color: muted });
  page.drawText("VALID ONLY FOR THE EVENT SHOWN ABOVE", { x: 560, y: 48, size: 7, font: bold, color: muted });
  return pdf.save();
}
