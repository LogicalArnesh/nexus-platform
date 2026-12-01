import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export type UsagePdfRow = {
  label: string;
  used: string;
  limit: string;
  percent: string;
};

export type UsagePdfInput = {
  fullName?: string;
  email?: string;
  planLabel: string;
  metricLabel: string;
  used: number | string;
  limit: number | string;
  rows: UsagePdfRow[];
  generatedAt?: Date;
};

/** One-page brief NEXUS usage report PDF */
export async function buildUsageReportPdf(input: UsagePdfInput): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 841.89]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);

  const violet = rgb(0.545, 0.361, 0.965);
  const muted = rgb(0.45, 0.5, 0.58);
  const text = rgb(0.12, 0.14, 0.18);
  const line = rgb(0.88, 0.9, 0.93);

  const margin = 48;
  let y = 800;

  page.drawRectangle({
    x: 0,
    y: 810,
    width: 595.28,
    height: 32,
    color: violet,
  });
  page.drawText("NEXUS", {
    x: margin,
    y: 820,
    size: 12,
    font: fontBold,
    color: rgb(1, 1, 1),
  });
  page.drawText("Usage report", {
    x: 480,
    y: 820,
    size: 10,
    font,
    color: rgb(1, 1, 1),
  });

  y = 760;
  page.drawText("Usage limit notice", {
    x: margin,
    y,
    size: 18,
    font: fontBold,
    color: text,
  });

  y -= 28;
  const who = input.fullName || input.email || "Account holder";
  page.drawText(`Prepared for ${who}`, {
    x: margin,
    y,
    size: 10,
    font,
    color: muted,
  });

  y -= 16;
  const when =
    (input.generatedAt || new Date()).toISOString().slice(0, 16).replace("T", " ") + " UTC";
  page.drawText(`Generated ${when}`, {
    x: margin,
    y,
    size: 9,
    font,
    color: muted,
  });

  y -= 28;
  page.drawText(`Plan: ${input.planLabel}`, {
    x: margin,
    y,
    size: 11,
    font: fontBold,
    color: text,
  });

  y -= 18;
  page.drawText(
    `Triggered by: ${input.metricLabel}  (${input.used} / ${input.limit})`,
    {
      x: margin,
      y,
      size: 10,
      font,
      color: text,
    }
  );

  y -= 28;
  page.drawText("Summary", {
    x: margin,
    y,
    size: 12,
    font: fontBold,
    color: text,
  });

  y -= 8;
  page.drawLine({
    start: { x: margin, y },
    end: { x: 595.28 - margin, y },
    thickness: 1,
    color: line,
  });

  y -= 22;
  page.drawText("Metric", { x: margin, y, size: 9, font: fontBold, color: muted });
  page.drawText("Used", { x: 280, y, size: 9, font: fontBold, color: muted });
  page.drawText("Limit", { x: 360, y, size: 9, font: fontBold, color: muted });
  page.drawText("%", { x: 450, y, size: 9, font: fontBold, color: muted });

  y -= 6;
  page.drawLine({
    start: { x: margin, y },
    end: { x: 595.28 - margin, y },
    thickness: 0.5,
    color: line,
  });

  for (const row of input.rows) {
    y -= 18;
    if (y < 80) break;
    page.drawText(row.label.slice(0, 32), { x: margin, y, size: 10, font, color: text });
    page.drawText(row.used, { x: 280, y, size: 10, font, color: text });
    page.drawText(row.limit, { x: 360, y, size: 10, font, color: text });
    page.drawText(row.percent, { x: 450, y, size: 10, font, color: text });
  }

  y -= 36;
  page.drawLine({
    start: { x: margin, y: y + 12 },
    end: { x: 595.28 - margin, y: y + 12 },
    thickness: 0.5,
    color: line,
  });

  page.drawText(
    "This is an automated notice. Review usage in your NEXUS dashboard.",
    {
      x: margin,
      y: Math.max(y, 60),
      size: 9,
      font,
      color: muted,
    }
  );

  page.drawText("NEXUS \u00b7 Confidential", {
    x: margin,
    y: 36,
    size: 8,
    font,
    color: muted,
  });

  return doc.save();
}
