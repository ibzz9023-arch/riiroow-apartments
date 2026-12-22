import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import { PDFDocument } from 'pdf-lib';
import { addRiiroowWatermarkToCustomPdf, createSignedCustomLeasePdf } from '../src/customLeasePdf.js';
import { RIIROOW_WATERMARK_OPACITY, RIIROOW_WATERMARK_WIDTH } from '../src/riiroowDocumentStamp.js';

const crc32 = (buffer) => {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
};
const pngChunk = (type, data) => {
  const typeBuffer = Buffer.from(type);
  const length = Buffer.alloc(4); length.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4); checksum.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])));
  return Buffer.concat([length, typeBuffer, data, checksum]);
};
const validPng = () => {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(1, 0); header.writeUInt32BE(1, 4); header[8] = 8; header[9] = 6;
  const compressed = deflateSync(Buffer.from([0, 20, 20, 20, 255]));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', header), pngChunk('IDAT', compressed), pngChunk('IEND', Buffer.alloc(0)),
  ]);
};

test('shared watermark policy stays faint and compact to prevent picture-like logo branding', () => {\n  assert.equal(RIIROOW_WATERMARK_OPACITY, 0.035);\n  assert.equal(RIIROOW_WATERMARK_WIDTH, 2.6 * 72);\n});\n\ntest('custom uploaded PDF watermark uses the same low-opacity layer in its exported PDF', async () => {\n  const source = await PDFDocument.create();\n  source.addPage([595.28, 841.89]);\n  const watermarked = await addRiiroowWatermarkToCustomPdf(Buffer.from(await source.save()));\n  const serialized = watermarked.toString('latin1');\n  assert.match(serialized, /\\/ca 0\\.035/);\n  const pdf = await PDFDocument.load(watermarked);\n  assert.equal(pdf.getPageCount(), 1);\n});\n\ntest('custom lease signing preserves every uploaded page and appends an execution page', async () => {
  const source = await PDFDocument.create();
  source.addPage([595.28, 841.89]);
  source.addPage([595.28, 841.89]);
  const sourceBytes = Buffer.from(await source.save());
  const hash = 'a'.repeat(64);
  const signature = validPng();
  const result = await createSignedCustomLeasePdf({
    sourcePdf: sourceBytes,
    tenantSignature: signature,
    managerSignature: signature,
    tenantSignedAt: '2026-12-22T08:00:00.000Z',
    managerSignedAt: '2026-12-22T09:00:00.000Z',
    tenantName: 'Test Tenant',
    managerName: 'Test Manager',
    leaseId: 'lease-test',
    sessionId: 'session-test',
    sourceDocumentSha256: hash,
  });
  const signed = await PDFDocument.load(result);
  assert.equal(signed.getPageCount(), 3);
  assert.equal(signed.getTitle(), 'Riiroow Signed Custom Lease Agreement');
});

test('custom lease signing rejects non-PDF and invalid source fingerprints', async () => {
  await assert.rejects(() => createSignedCustomLeasePdf({
    sourcePdf: Buffer.from('not a pdf'),
    sourceDocumentSha256: 'a'.repeat(64),
  }), /valid PDF/);
  const source = await PDFDocument.create();
  source.addPage();
  const sourceBytes = Buffer.from(await source.save());
  await assert.rejects(() => createSignedCustomLeasePdf({
    sourcePdf: sourceBytes,
    sourceDocumentSha256: 'invalid',
  }), /fingerprint/);
});
