import test from 'node:test';
import assert from 'node:assert/strict';
import PDFDocument from 'pdfkit';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { PDFDocument as ReadablePdf } from 'pdf-lib';
import {
  drawRiiroowDocumentBranding,
  RIIROOW_WATERMARK_OPACITY,
  RIIROOW_WATERMARK_WIDTH,
} from '../src/riiroowDocumentStamp.js';

const renderPdf = () => new Promise((resolve, reject) => {
  const doc = new PDFDocument({ size: 'A4', bufferPages: true, compress: false });
  const chunks = [];
  doc.on('data', (chunk) => chunks.push(chunk));
  doc.on('error', reject);
  doc.on('end', () => resolve(Buffer.concat(chunks)));
  drawRiiroowDocumentBranding(doc);
  doc.fontSize(12).text('First page content remains readable over the faint watermark.');
  doc.addPage();
  doc.text('Second page content remains readable over the faint watermark.');
  doc.end();
});

test('shared watermark stays subtle and compact', () => {
  assert.equal(RIIROOW_WATERMARK_OPACITY, 0.015);
  assert.equal(RIIROOW_WATERMARK_WIDTH, 2.3 * 72);
});

test('PDFKit branding creates valid multi-page PDFs with watermark state', async () => {
  const bytes = await renderPdf();
  const pdf = await ReadablePdf.load(bytes);
  assert.equal(pdf.getPageCount(), 2);
  assert.ok(bytes.toString('latin1').includes('0.015'));
});

test('handover and property inspection PDF generators both apply the shared watermark', async () => {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const [handover, inspection] = await Promise.all([
    readFile(resolve(root, 'src/handoverRoutes.js'), 'utf8'),
    readFile(resolve(root, 'src/propertyInspectionRoutes.js'), 'utf8'),
  ]);
  assert.match(handover, /drawRiiroowDocumentBranding\(pdf\)/);
  assert.match(inspection, /drawRiiroowDocumentBranding\(doc\)/);
});
