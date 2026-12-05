import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IntakeError, hasImageMetadata, prepareFile, sniff, stripImageMetadata } from '../src/lib/intake.ts';

const seg = (marker: number, body: Buffer) => { const h = Buffer.alloc(4); h[0] = 0xff; h[1] = marker; h.writeUInt16BE(body.length + 2, 2); return Buffer.concat([h, body]); };
const jpegWithExif = () => Buffer.concat([
  Buffer.from([0xff, 0xd8]),
  seg(0xe0, Buffer.from('JFIF\0\x01\x01\0\0\x01\0\x01\0\0', 'latin1')),
  seg(0xe1, Buffer.from('Exif\0\0MM\0*GPSLatitude 38.7223 N', 'latin1')),
  seg(0xe1, Buffer.from('http://ns.adobe.com/xap/1.0/\0<x:xmpmeta>Creator</x:xmpmeta>', 'latin1')),
  seg(0xed, Buffer.from('Photoshop 3.0\0IPTC', 'latin1')),
  seg(0xfe, Buffer.from('secret comment', 'latin1')),
  seg(0xdb, Buffer.alloc(65, 1)),
  seg(0xda, Buffer.from([0x01, 0x01, 0x00, 0x00, 0x3f, 0x00])),
  Buffer.from([0x12, 0x34, 0xff, 0x00, 0x56, 0xff, 0xd9]),
]);
const chunk = (type: string, body: Buffer) => { const h = Buffer.alloc(8); h.writeUInt32BE(body.length, 0); h.write(type, 4, 'latin1'); return Buffer.concat([h, body, Buffer.alloc(4)]); };
const pngWithText = () => Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', Buffer.alloc(13, 1)), chunk('tEXt', Buffer.from('Author\0Someone', 'latin1')), chunk('eXIf', Buffer.from('MM\0*', 'latin1')),
  chunk('IDAT', Buffer.alloc(20, 2)), chunk('IEND', Buffer.alloc(0)),
]);
const riff = (type: string, body: Buffer) => { const h = Buffer.alloc(8); h.write(type, 0, 'latin1'); h.writeUInt32LE(body.length, 4); return Buffer.concat([h, body, body.length % 2 ? Buffer.alloc(1) : Buffer.alloc(0)]); };
const webpWithExif = () => {
  const vp8x = Buffer.alloc(10); vp8x[0] = 0x08 | 0x04;
  const body = Buffer.concat([riff('VP8X', vp8x), riff('VP8 ', Buffer.alloc(11, 3)), riff('EXIF', Buffer.from('MM\0*GPS', 'latin1')), riff('XMP ', Buffer.from('<x/>', 'latin1'))]);
  const h = Buffer.alloc(12); h.write('RIFF', 0, 'latin1'); h.writeUInt32LE(body.length + 4, 4); h.write('WEBP', 8, 'latin1');
  return Buffer.concat([h, body]);
};
/** Minimal one-page PDF with a text layer (xref offsets computed so strict parsers accept it). */
function pdfWithText(text: string) {
  const content = `BT /F1 18 Tf 40 760 Td (${text}) Tj ET`;
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let out = '%PDF-1.4\n'; const offs: number[] = [];
  objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

test('sniff identifies files by magic bytes, not by name', () => {
  assert.equal(sniff(jpegWithExif()), 'image/jpeg');
  assert.equal(sniff(pngWithText()), 'image/png');
  assert.equal(sniff(webpWithExif()), 'image/webp');
  assert.equal(sniff(pdfWithText('x')), 'application/pdf');
  assert.equal(sniff(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')), null);
  assert.equal(sniff(Buffer.from('GIF89a......')), null);
});

test('JPEG: EXIF/GPS, XMP, IPTC and comments are removed; image data kept', () => {
  const src = jpegWithExif(); assert.ok(hasImageMetadata(src, 'image/jpeg'));
  const out = stripImageMetadata(src, 'image/jpeg');
  assert.equal(hasImageMetadata(out, 'image/jpeg'), false);
  const s = out.toString('latin1');
  for (const leak of ['GPSLatitude', 'xmpmeta', 'Photoshop', 'secret comment']) assert.ok(!s.includes(leak), leak);
  assert.ok(s.includes('JFIF')); assert.deepEqual([...out.subarray(-7)], [0x12, 0x34, 0xff, 0x00, 0x56, 0xff, 0xd9]);
});

test('PNG and WebP metadata chunks are removed and containers stay valid', () => {
  const png = stripImageMetadata(pngWithText(), 'image/png');
  assert.equal(hasImageMetadata(png, 'image/png'), false); assert.ok(png.toString('latin1').includes('IDAT')); assert.ok(png.toString('latin1').endsWith('IEND\0\0\0\0'));
  const webp = stripImageMetadata(webpWithExif(), 'image/webp');
  assert.equal(hasImageMetadata(webp, 'image/webp'), false);
  assert.equal(webp.readUInt32LE(4), webp.length - 8);
  assert.equal(webp[20] & 0x0c, 0); // VP8X EXIF/XMP flags cleared
});

test('prepareFile: strips images, reads PDF text, rejects bad input with stable codes', async () => {
  const img = await prepareFile('image/jpeg', jpegWithExif().toString('base64'));
  assert.equal(img.kind, 'image');
  if (img.kind === 'image') { assert.equal(img.metadataRemoved, true); assert.equal(img.image.mime, 'image/jpeg'); assert.ok(!Buffer.from(img.image.data_base64, 'base64').toString('latin1').includes('GPS')); }
  const pdf = await prepareFile('application/pdf', pdfWithText('Lisbon Pride Picnic 12 June 2027 at 15:00 Jardim da Estrela').toString('base64'));
  assert.equal(pdf.kind, 'pdf');
  if (pdf.kind === 'pdf') { assert.match(pdf.text, /Lisbon Pride Picnic/); assert.equal(pdf.pages, 1); }
  const code = async (mime: string, b: Buffer) => { try { await prepareFile(mime, b.toString('base64')); return 'ok'; } catch (e) { assert.ok(e instanceof IntakeError); return (e as Error).message; } };
  assert.equal(await code('application/pdf', pdfWithText('')), 'pdf_no_text');
  assert.equal(await code('image/png', jpegWithExif()), 'type_mismatch');
  assert.equal(await code('image/svg+xml', Buffer.from('<svg/>')), 'unsupported_type');
  assert.equal(await code('image/jpeg', Buffer.alloc(0)), 'empty_file');
  assert.equal(await code('image/jpeg', Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(1_500_000)])), 'file_too_large');
  assert.equal(await code('image/jpeg', Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0xff, 0xff, 0])), 'corrupt_image');
});
