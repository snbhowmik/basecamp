import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import QRCode from "qrcode";

export type LetterData = {
  code: string; issued: string; name: string; regNo: string | null; unit: string;
  title: string; category: string; from: string; to: string; days: number;
  fields: { label: string; value: string }[];
  approvals: { role: string; name: string; unit: string; at: string }[];
  url: string;
};

// The standard PDF fonts only cover Latin-1; anything else is replaced rather than crashing the letter.
const safe = (s: string) => s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, "-").replace(/[^\x20-\x7e\xa0-\xff]/g, "?");

function wrap(text: string, font: PDFFont, size: number, width: number) {
  const lines: string[] = [];
  for (const para of safe(text).split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) > width && line) { lines.push(line); line = word; } else line = next;
    }
    lines.push(line);
  }
  return lines;
}

/** A4 On Duty letter with a QR code that opens the request in BaseCamp, where its status can be checked. */
export async function odLetter(d: LetterData) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`On Duty letter ${d.code}`);
  pdf.setProducer("BaseCamp");
  const page: PDFPage = pdf.addPage([595.28, 841.89]);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const blue = rgb(0.082, 0.267, 0.58);
  const grey = rgb(0.35, 0.35, 0.35);
  const M = 56, W = 595.28 - 2 * M;
  let y = 841.89 - 64;
  const text = (s: string, o: { font?: PDFFont; size?: number; color?: ReturnType<typeof rgb>; gap?: number; x?: number; width?: number } = {}) => {
    const size = o.size ?? 11;
    for (const line of wrap(s, o.font ?? regular, size, o.width ?? W)) {
      page.drawText(line, { x: o.x ?? M, y, size, font: o.font ?? regular, color: o.color ?? rgb(0, 0, 0) });
      y -= size * 1.45;
    }
    y -= o.gap ?? 0;
  };

  text("SRM Institute of Science and Technology", { font: bold, size: 15, color: blue });
  text("Tiruchirappalli Campus", { size: 11, color: grey, gap: 6 });
  page.drawLine({ start: { x: M, y }, end: { x: M + W, y }, thickness: 1.2, color: blue });
  y -= 26;
  text("ON DUTY LETTER", { font: bold, size: 13, gap: 4 });
  text(`Ref. ${d.code}    Issued ${d.issued}`, { size: 10, color: grey, gap: 14 });

  text(`This is to certify that ${d.name}${d.regNo ? ` (${d.regNo})` : ""}, ${d.unit}, is granted On Duty from ${d.from} to ${d.to} (${d.days} ${d.days === 1 ? "day" : "days"}) for the following:`, { gap: 10 });
  text(d.title, { font: bold, size: 12, gap: 2 });
  text(d.category, { size: 10, color: grey, gap: 8 });
  for (const f of d.fields) {
    const lineY = y;
    page.drawText(safe(f.label), { x: M, y: lineY, size: 10, font: bold, color: grey });
    text(f.value, { size: 10, x: M + 130, width: W - 130 });
  }
  y -= 14;
  text("Approved by", { font: bold, size: 12, gap: 4 });
  for (const a of d.approvals) {
    text(`${a.name}, ${a.role}`, { size: 11 });
    text(`${a.unit} · ${a.at}`.replace("·", "-"), { size: 9.5, color: grey, gap: 6 });
  }

  const qr = await pdf.embedPng(await QRCode.toBuffer(d.url, { margin: 1, width: 300 }));
  const q = 96;
  page.drawImage(qr, { x: M + W - q, y: 64, width: q, height: q });
  y = 64 + q - 12;
  text("Check this letter: scan the code or open", { size: 9, color: grey, width: W - q - 16 });
  text(d.url, { size: 9, color: blue, width: W - q - 16 });
  y -= 4;
  text("It is valid only while BaseCamp shows the request as Approved. No signature is needed: every approval above is recorded with the approver's account and time.", { size: 8.5, color: grey, width: W - q - 16 });
  return pdf.save();
}
