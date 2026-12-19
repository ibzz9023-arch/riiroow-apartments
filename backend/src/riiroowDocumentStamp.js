import { readFileSync } from 'node:fs';

// The apartment seal remains a separate property-identification stamp.
// The document watermark uses the Riiroow brand logo instead.
const LOGO = readFileSync(new URL('../../frontend/public/riiroow-logo.png', import.meta.url));
export const RIIROOW_WATERMARK_WIDTH = 3.5 * 72;
export const RIIROOW_WATERMARK_HEIGHT = 3.5 * 72;
export const RIIROOW_WATERMARK_OPACITY = 0.08;

const drawLogoWatermarkOnCurrentPage = (doc) => {
  const page = doc.page;
  const x = (page.width - RIIROOW_WATERMARK_WIDTH) / 2;
  const y = (page.height - RIIROOW_WATERMARK_HEIGHT) / 2;
  doc.save();
  doc.opacity(RIIROOW_WATERMARK_OPACITY);
  doc.image(LOGO, x, y, {
    fit: [RIIROOW_WATERMARK_WIDTH, RIIROOW_WATERMARK_HEIGHT],
    align: 'center',
    valign: 'center',
  });
  doc.restore();
};

// The property-identification stamp is separate from the faint logo watermark.
// It is applied in the foreground after all page content has been drawn.
const DEFAULT_PROPERTY_SEAL = readFileSync(new URL('../../frontend/public/riiroow-apartment-stamp.png', import.meta.url));
let propertySealBuffer = DEFAULT_PROPERTY_SEAL;
let propertySealWidth = 0.75 * 72;
let propertySealHeight = 0.75 * 72;
let propertySealMaintainAspectRatio = true;
let managerCompanyStampBuffer = null;
let managerCompanyStampWidth = 0.75 * 72;
let managerCompanyStampHeight = 0.75 * 72;
let managerCompanyStampMaintainAspectRatio = true;

export const configureManagerCompanyStamp = ({ buffer, widthInches, heightInches, maintainAspectRatio = true } = {}) => {
  managerCompanyStampBuffer = Buffer.isBuffer(buffer) && buffer.length ? buffer : null;
  if (Number.isFinite(Number(widthInches))) managerCompanyStampWidth = Math.min(3.5, Math.max(0.1, Number(widthInches))) * 72;
  if (Number.isFinite(Number(heightInches))) managerCompanyStampHeight = Math.min(3.5, Math.max(0.1, Number(heightInches))) * 72;
  managerCompanyStampMaintainAspectRatio = Boolean(maintainAspectRatio);
};

export const configureRiiroowPropertyStamp = ({ buffer, widthInches, heightInches, maintainAspectRatio = true } = {}) => {
  if (Buffer.isBuffer(buffer) && buffer.length) propertySealBuffer = buffer;
  if (Number.isFinite(Number(widthInches))) propertySealWidth = Math.min(3.5, Math.max(0.1, Number(widthInches))) * 72;
  if (Number.isFinite(Number(heightInches))) propertySealHeight = Math.min(3.5, Math.max(0.1, Number(heightInches))) * 72;
  propertySealMaintainAspectRatio = Boolean(maintainAspectRatio);
};
export const RIIROOW_PROPERTY_SEAL_WIDTH = 0.75 * 72;
const docsWithPropertySeal = new WeakSet();
const drawPropertySealOnFirstPage = (doc) => {
  if (docsWithPropertySeal.has(doc)) return;
  docsWithPropertySeal.add(doc);
  const page = doc.page;
  const width = propertySealWidth;
  const height = propertySealHeight;
  const x = page.width - 48 - width;
  const y = 36;
  doc.save();
  doc.image(propertySealBuffer, x, y, propertySealMaintainAspectRatio ? { fit: [width, height] } : { width, height });
  doc.restore();
};

// Every PDF using the shared branding entry point gets the same foreground stamp,
// regardless of which feature generated it. Buffering lets us return to page one
// immediately before PDFKit finalizes the document.
const docsWithManagerStamp = new WeakSet();
const drawManagerCompanyStampOnLastPage = (doc) => {
  if (!managerCompanyStampBuffer || docsWithManagerStamp.has(doc)) return;
  docsWithManagerStamp.add(doc);
  const page = doc.page;
  const width = managerCompanyStampWidth;
  const height = managerCompanyStampHeight;
  // Center the Manager's company stamp on the final page of each generated PDF.
  const x = (page.width - width) / 2;
  const y = (page.height - height) / 2;
  doc.save();
  doc.image(managerCompanyStampBuffer, x, y, managerCompanyStampMaintainAspectRatio ? { fit: [width, height] } : { width, height });
  doc.restore();
};

const docsWithStampFinalizer = new WeakSet();
const installPropertyStampFinalizer = (doc) => {
  if (docsWithStampFinalizer.has(doc)) return;
  docsWithStampFinalizer.add(doc);
  const originalEnd = doc.end.bind(doc);
  doc.end = (...args) => {
    const range = doc.bufferedPageRange();
    if (range.count > 0) {
      doc.switchToPage(range.start);
      drawPropertySealOnFirstPage(doc);
      doc.switchToPage(range.start + range.count - 1);
      drawManagerCompanyStampOnLastPage(doc);
    }
    return originalEnd(...args);
  };
};

// Logo watermark on every page; fixed-position drawing does not participate
// in text flow, so it cannot wrap or displace document content.
const docsWithPageWatermarks = new WeakSet();
export const drawRiiroowWatermarkOnEveryPage = (doc) => {
  if (!docsWithPageWatermarks.has(doc)) {
    docsWithPageWatermarks.add(doc);
    doc.on('pageAdded', () => drawLogoWatermarkOnCurrentPage(doc));
  }
  drawLogoWatermarkOnCurrentPage(doc);
};

// Shared branding entry point for lease and non-lease PDFs.
export const drawRiiroowStampBehindText = (doc) => {
  drawRiiroowWatermarkOnEveryPage(doc);
  installPropertyStampFinalizer(doc);
};

export const drawRiiroowDocumentBranding = (doc) => {
  drawRiiroowStampBehindText(doc);
};

