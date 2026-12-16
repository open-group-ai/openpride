/**
 * Multimodal intake for organizer event extraction (OP-EVO-2026-12-06-01 §2.3).
 * Files are processed in memory only and never stored. Images are validated by magic bytes and stripped of every
 * metadata segment (EXIF/GPS, XMP, IPTC, comments, text chunks) before they leave this process. PDFs contribute their
 * text layer only (no scripts are run). Limits follow the shared inference gateway contract (≤ 1 MiB per image).
 */

// Upload limit before stripping: the edge proxy caps request bodies at 2 MB, so base64 of 1.4 MiB plus JSON fits.
export const INTAKE_MAX_BYTES = 1_468_000;
export const GATEWAY_IMAGE_MAX = 1024 * 1024; // gateway: ≤ 1 MiB per image
export type IntakeMime = 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf';

export class IntakeError extends Error {}

/** Identify the file by its bytes; the declared MIME type must agree. */
export function sniff(buf: Buffer): IntakeMime | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.length >= 12 && buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  if (buf.length >= 5 && buf.toString('latin1', 0, 5) === '%PDF-') return 'application/pdf';
  return null;
}

/** JPEG: keep only the segments needed to decode (APP0/JFIF, APP14/Adobe colour transform, DQT, SOF, DHT, SOS…). */
function stripJpeg(buf: Buffer): Buffer {
  const out: Buffer[] = [buf.subarray(0, 2)];
  let i = 2;
  while (i + 4 <= buf.length) {
    if (buf[i] !== 0xff) throw new IntakeError('corrupt_image');
    const marker = buf[i + 1];
    if (marker === 0xd9) { out.push(buf.subarray(i, i + 2)); return Buffer.concat(out); }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { out.push(buf.subarray(i, i + 2)); i += 2; continue; }
    const len = buf.readUInt16BE(i + 2);
    if (len < 2 || i + 2 + len > buf.length) throw new IntakeError('corrupt_image');
    const isApp = marker >= 0xe0 && marker <= 0xef;
    const keep = !(marker === 0xfe || (isApp && marker !== 0xe0 && marker !== 0xee)); // drop COM and APP1–APP13/APP15
    if (keep) out.push(buf.subarray(i, i + 2 + len));
    i += 2 + len;
    if (marker === 0xda) { out.push(buf.subarray(i)); return Buffer.concat(out); } // entropy-coded data to the end
  }
  throw new IntakeError('corrupt_image');
}

/** PNG: drop ancillary text/time/EXIF chunks; critical and rendering chunks are kept. */
const PNG_DROP = new Set(['tEXt', 'zTXt', 'iTXt', 'eXIf', 'tIME']);
function stripPng(buf: Buffer): Buffer {
  const out: Buffer[] = [buf.subarray(0, 8)];
  let i = 8;
  while (i + 12 <= buf.length) {
    const len = buf.readUInt32BE(i); const type = buf.toString('latin1', i + 4, i + 8); const end = i + 12 + len;
    if (end > buf.length) throw new IntakeError('corrupt_image');
    if (!PNG_DROP.has(type)) out.push(buf.subarray(i, end));
    i = end;
    if (type === 'IEND') return Buffer.concat(out);
  }
  throw new IntakeError('corrupt_image');
}

/** WebP (RIFF): drop EXIF and XMP chunks and clear their flags in VP8X; fix the RIFF size. */
function stripWebp(buf: Buffer): Buffer {
  const chunks: Buffer[] = [];
  let i = 12;
  while (i + 8 <= buf.length) {
    const type = buf.toString('latin1', i, i + 4); const len = buf.readUInt32LE(i + 4); const end = i + 8 + len + (len % 2);
    if (i + 8 + len > buf.length) throw new IntakeError('corrupt_image');
    if (type !== 'EXIF' && type !== 'XMP ') {
      const c = Buffer.from(buf.subarray(i, Math.min(end, buf.length)));
      if (type === 'VP8X' && c.length > 8) c[8] &= ~(0x08 | 0x04); // EXIF and XMP flags
      chunks.push(c);
    }
    i = end;
  }
  const body = Buffer.concat(chunks);
  const head = Buffer.alloc(12); head.write('RIFF', 0, 'latin1'); head.writeUInt32LE(body.length + 4, 4); head.write('WEBP', 8, 'latin1');
  return Buffer.concat([head, body]);
}

export function stripImageMetadata(buf: Buffer, mime: Exclude<IntakeMime, 'application/pdf'>): Buffer {
  return mime === 'image/jpeg' ? stripJpeg(buf) : mime === 'image/png' ? stripPng(buf) : stripWebp(buf);
}

/** True if any known metadata container is still present (used to verify stripping). */
export function hasImageMetadata(buf: Buffer, mime: IntakeMime): boolean {
  const s = buf.toString('latin1');
  if (mime === 'image/jpeg') return /Exif\0\0|http:\/\/ns\.adobe\.com\/xap|\xff\xed[\s\S]{2}Photoshop/.test(s);
  if (mime === 'image/png') return /(tEXt|zTXt|iTXt|eXIf)/.test(s);
  if (mime === 'image/webp') return /EXIF|XMP /.test(s);
  return false;
}

/** Text layer of a PDF (first pages only). Scanned PDFs without text return '' so the caller can ask for an image. */
export async function pdfText(buf: Buffer, maxChars = 12000): Promise<{ text: string; pages: number }> {
  const { getDocumentProxy, extractText } = await import('unpdf');
  try {
    const doc = await getDocumentProxy(new Uint8Array(buf), { disableFontFace: true, useSystemFonts: false, verbosity: 0 });
    const { totalPages, text } = await extractText(doc, { mergePages: true });
    return { text: text.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, maxChars), pages: totalPages };
  } catch {
    throw new IntakeError('corrupt_pdf');
  }
}

export type PreparedFile =
  | { kind: 'image'; image: { mime: Exclude<IntakeMime, 'application/pdf'>; data_base64: string }; bytesIn: number; bytesOut: number; metadataRemoved: boolean }
  | { kind: 'pdf'; text: string; pages: number; bytesIn: number };

/** Validate and prepare an uploaded file for extraction. Throws IntakeError with a stable code. */
export async function prepareFile(declaredMime: string, dataBase64: string): Promise<PreparedFile> {
  const buf = Buffer.from(dataBase64, 'base64');
  if (!buf.length) throw new IntakeError('empty_file');
  if (buf.length > INTAKE_MAX_BYTES) throw new IntakeError('file_too_large');
  const mime = sniff(buf);
  if (!mime) throw new IntakeError('unsupported_type');
  if (declaredMime !== mime) throw new IntakeError('type_mismatch');
  if (mime === 'application/pdf') {
    const { text, pages } = await pdfText(buf);
    if (text.length < 20) throw new IntakeError('pdf_no_text');
    return { kind: 'pdf', text, pages, bytesIn: buf.length };
  }
  const clean = stripImageMetadata(buf, mime);
  if (clean.length > GATEWAY_IMAGE_MAX) throw new IntakeError('image_too_large');
  return { kind: 'image', image: { mime, data_base64: clean.toString('base64') }, bytesIn: buf.length, bytesOut: clean.length, metadataRemoved: clean.length < buf.length };
}
