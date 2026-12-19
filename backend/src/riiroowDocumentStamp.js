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

// Preserve the existing first-page watermark behavior used by lease PDFs.
export const drawRiiroowStampBehindText = (doc) => {
  drawLogoWatermarkOnCurrentPage(doc);
};

// Non-lease PDFs get the logo watermark on the current page and every page
// subsequently created by PDFKit. The watermark is drawn as a fixed-position
// background image; it does not participate in text flow or alter layout.
const docsWithPageWatermarks = new WeakSet();
export const drawRiiroowWatermarkOnEveryPage = (doc) => {
  if (!docsWithPageWatermarks.has(doc)) {
    docsWithPageWatermarks.add(doc);
    doc.on('pageAdded', () => drawLogoWatermarkOnCurrentPage(doc));
  }
  drawLogoWatermarkOnCurrentPage(doc);
};

// Apply the all-pages Riiroow logo watermark and a small, clearly visible
// property-identification stamp on the first page only.
const PROPERTY_SEAL = readFileSync(new URL('../../frontend/public/riiroow-apartment-stamp.png', import.meta.url));
export const RIIROOW_PROPERTY_SEAL_WIDTH = 0.75 * 72;

export const drawRiiroowDocumentBranding = (doc) => {
  drawRiiroowWatermarkOnEveryPage(doc);
  const page = doc.page;
  const width = RIIROOW_PROPERTY_SEAL_WIDTH;
  const x = page.width - 48 - width;
  const y = 36;
  // Keep the seal separate from the watermark and preserve its aspect ratio.
  // Position it in the top-right header area, away from the body and signatures.
  doc.image(PROPERTY_SEAL, x, y, { width });
};
