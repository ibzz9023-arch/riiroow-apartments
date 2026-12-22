import PDFDocumentKit from 'pdfkit';
import { PDFDocument } from 'pdf-lib';
import { readFileSync } from 'node:fs';
import { drawRiiroowStampBehindText } from './riiroowDocumentStamp.js';

const RIIROOW_LOGO = readFileSync(new URL('../../frontend/public/riiroow-logo.png', import.meta.url));
// Match the shared PDF watermark policy: subtle, centered, and background-like.
const WATERMARK_OPACITY = 0.035;
const WATERMARK_SIZE = 2.6 * 72;

export const addRiiroowWatermarkToCustomPdf = async (input) => {
  const pdf = await PDFDocument.load(Buffer.isBuffer(input) ? input : Buffer.from(input || []), { updateMetadata: false });
  const logo = await pdf.embedPng(RIIROOW_LOGO);
  for (const page of pdf.getPages()) {
    const { width, height } = page.getSize();
    const drawWidth = Math.min(WATERMARK_SIZE, width - 72);
    const drawHeight = drawWidth * (logo.height / logo.width);
    page.drawImage(logo, {
      x: (width - drawWidth) / 2,
      y: (height - drawHeight) / 2,
      width: drawWidth,
      height: drawHeight,
      opacity: WATERMARK_OPACITY,
    });
  }
  return Buffer.from(await pdf.save({ useObjectStreams: false }));
};

const MAX_SOURCE_BYTES = 9 * 1024 * 1024;
const MAX_SOURCE_PAGES = 100;
const PAGE_WIDTH = 595.28;
const MARGIN = 51.02;

const signingDate = (value) => new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'long',
  timeStyle: 'short',
  timeZone: 'Africa/Mogadishu',
}).format(new Date(value));

const makeExecutionPage = ({
  tenantSignature,
  managerSignature,
  tenantSignedAt,
  managerSignedAt,
  tenantName,
  managerName,
  leaseId,
  sessionId,
  sourceDocumentSha256,
  qrBuffer,
}) => new Promise((resolve, reject) => {
  try {
    const doc = new PDFDocumentKit({
      size: 'A4',
      bufferPages: true,
      margins: { top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN },
      info: {
        Title: 'Riiroow Custom Lease Execution Page',
        Author: 'Riiroow Apartments',
        Subject: 'Execution page for lease ' + leaseId,
        CreationDate: new Date(managerSignedAt),
      },
    });
    drawRiiroowStampBehindText(doc);
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('error', reject);
    doc.on('end', () => resolve(Buffer.concat(chunks)));

    const width = PAGE_WIDTH - MARGIN * 2;
    let y = MARGIN;
    doc.font('Helvetica-Bold').fontSize(18).fillColor('#202020')
      .text('RIIROOW APARTMENTS', MARGIN, y, { width, align: 'center' });
    y += 34;
    doc.font('Helvetica-Bold').fontSize(14).fillColor('#202020')
      .text('LEASE EXECUTION PAGE', MARGIN, y, { width, align: 'center' });
    y += 32;
    doc.font('Helvetica').fontSize(10).fillColor('#333333')
      .text('This execution page is attached to and forms part of the custom lease document immediately preceding it. The parties confirm that they reviewed and approved that document version and that the signatures below apply to it.', MARGIN, y, { width, align: 'left', lineGap: 4 });
    y += 95;
    doc.font('Helvetica-Bold').fontSize(10).text('Lease reference', MARGIN, y);
    doc.font('Helvetica').fontSize(9).text(String(leaseId), MARGIN, y + 16, { width });
    y += 42;
    doc.font('Helvetica-Bold').fontSize(10).text('Signing session', MARGIN, y);
    doc.font('Helvetica').fontSize(9).text(String(sessionId), MARGIN, y + 16, { width });
    y += 42;
    doc.font('Helvetica-Bold').fontSize(9).text('Approved source PDF SHA-256', MARGIN, y);
    doc.font('Helvetica').fontSize(7.5).text(String(sourceDocumentSha256), MARGIN, y + 15, { width, lineBreak: false });
    y += 48;
    doc.moveTo(MARGIN, y).lineTo(PAGE_WIDTH - MARGIN, y).strokeColor('#999999').lineWidth(0.75).stroke();
    y += 20;
    const gap = 24;
    const colWidth = (width - gap) / 2;
    const leftX = MARGIN;
    const rightX = MARGIN + colWidth + gap;
    const boxY = y + 24;
    const boxHeight = 75;
    [leftX, rightX].forEach((x) => doc.rect(x, boxY, colWidth, boxHeight).lineWidth(0.75).strokeColor('#777777').stroke());
    const imageWidth = 162;
    const imageHeight = 35.28;
    if (tenantSignature) {
      doc.image(tenantSignature, leftX + (colWidth - imageWidth) / 2, boxY + (boxHeight - imageHeight) / 2, { width: imageWidth, height: imageHeight });
    }
    if (managerSignature) {
      doc.image(managerSignature, rightX + (colWidth - imageWidth) / 2, boxY + (boxHeight - imageHeight) / 2, { width: imageWidth, height: imageHeight });
    }
    doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#202020')
      .text('TENANT', leftX, y, { width: colWidth, align: 'center' })
      .text('LANDLORD / AUTHORISED MANAGER', rightX, y, { width: colWidth, align: 'center' });
    doc.font('Helvetica').fontSize(9).fillColor('#333333')
      .text('Name: ' + String(tenantName || '—'), leftX, boxY + boxHeight + 12, { width: colWidth })
      .text('Name: ' + String(managerName || '—'), rightX, boxY + boxHeight + 12, { width: colWidth });
    doc.font('Helvetica').fontSize(8.5)
      .text('Date signed: ' + signingDate(tenantSignedAt) + ' EAT', leftX, boxY + boxHeight + 32, { width: colWidth })
      .text('Date signed: ' + signingDate(managerSignedAt) + ' EAT', rightX, boxY + boxHeight + 32, { width: colWidth });
    y = boxY + boxHeight + 76;
    doc.moveTo(MARGIN, y).lineTo(PAGE_WIDTH - MARGIN, y).strokeColor('#cccccc').lineWidth(0.75).stroke();
    y += 14;
    doc.font('Helvetica').fontSize(8).fillColor('#666666')
      .text('The source PDF is preserved unchanged. Its SHA-256 fingerprint above identifies the exact file reviewed by both signers.', MARGIN, y, { width, align: 'center' });
    if (qrBuffer) {
      y += 28;
      doc.font('Helvetica').fontSize(8).fillColor('#555555')
        .text('Scan to open the archived signed lease', MARGIN, y, { width, align: 'center' });
      doc.image(qrBuffer, (PAGE_WIDTH - 72) / 2, y + 16, { width: 72, height: 72 });
    }
    doc.end();
  } catch (error) {
    reject(error);
  }
});

export const validateCustomLeasePdf = async (input) => {
  const source = Buffer.isBuffer(input) ? input : Buffer.from(input || []);
  if (!source.length || source.length > MAX_SOURCE_BYTES || source.subarray(0, 5).toString('ascii') !== '%PDF-') {
    throw Object.assign(new Error('The selected custom lease must be a valid PDF no larger than 9 MB.'), { statusCode: 400 });
  }
  let document;
  try {
    document = await PDFDocument.load(source, { updateMetadata: false });
  } catch {
    throw Object.assign(new Error('The uploaded custom lease PDF could not be opened. Please export it again as a standard PDF.'), { statusCode: 400 });
  }
  if (!document.getPageCount() || document.getPageCount() > MAX_SOURCE_PAGES) {
    throw Object.assign(new Error('The custom lease PDF must contain between 1 and 100 pages.'), { statusCode: 400 });
  }
  return { bytes: source, pageCount: document.getPageCount() };
};

export const createSignedCustomLeasePdf = async ({
  sourcePdf,
  tenantSignature,
  managerSignature,
  tenantSignedAt,
  managerSignedAt,
  tenantName,
  managerName,
  leaseId,
  sessionId,
  sourceDocumentSha256,
  qrBuffer,
}) => {
  const validated = await validateCustomLeasePdf(sourcePdf);
  const source = validated.bytes;
  if (!/^[0-9a-f]{64}$/i.test(String(sourceDocumentSha256 || ''))) {
    throw Object.assign(new Error('The selected custom lease fingerprint is missing or invalid.'), { statusCode: 409 });
  }
  const sourceDocument = await PDFDocument.load(await addRiiroowWatermarkToCustomPdf(source), { updateMetadata: false });
  const executionBytes = await makeExecutionPage({
    tenantSignature,
    managerSignature,
    tenantSignedAt,
    managerSignedAt,
    tenantName,
    managerName,
    leaseId,
    sessionId,
    sourceDocumentSha256,
    qrBuffer,
  });
  const executionDocument = await PDFDocument.load(executionBytes);
  const [executionPage] = await sourceDocument.copyPages(executionDocument, [0]);
  sourceDocument.addPage(executionPage);
  sourceDocument.setTitle('Riiroow Signed Custom Lease Agreement');
  sourceDocument.setAuthor('Riiroow Apartments');
  sourceDocument.setSubject('Signed custom lease ' + leaseId);
  sourceDocument.setKeywords(['Riiroow', 'lease', 'signed', 'custom PDF', String(sessionId)]);
  return Buffer.from(await sourceDocument.save({ useObjectStreams: false }));
};
