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

// The property-identification stamp is a small, separate mark on page one.
// It is drawn before document content, alongside the background logo watermark.
const PROPERTY_SEAL = readFileSync(new URL('../../frontend/public/riiroow-apartment-stamp.png', import.meta.url));
export const RIIROOW_PROPERTY_SEAL_WIDTH = 0.75 * 72;
const docsWithPropertySeal = new WeakSet();
const drawPropertySealOnFirstPage = (doc) => {
  if (docsWithPropertySeal.has(doc)) return;
  docsWithPropertySeal.add(doc);
  const page = doc.page;
  const width = RIIROOW_PROPERTY_SEAL_WIDTH;
  const x = page.width - 48 - width;
  const y = 36;
  doc.image(PROPERTY_SEAL, x, y, { width });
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
  drawPropertySealOnFirstPage(doc);
};

export const drawRiiroowDocumentBranding = (doc) => {
  drawRiiroowStampBehindText(doc);
};

// Draw the property stamp after page content so lease headers and tables cannot cover it.
export const drawRiiroowPropertyStampOnFirstPageForeground = (doc) => {
  const page = doc.page;
  const size = 1.41 * 72;
  const x = page.width - 48 - size;
  const y = 36;
  doc.save();
  doc.image(PROPERTY_SEAL, x, y, { width: size });
  doc.restore();
};
