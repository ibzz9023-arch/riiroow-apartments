import { readFileSync } from 'node:fs';

// The apartment seal remains a separate property-identification stamp.
// The document watermark uses the Riiroow brand logo instead.
const LOGO = readFileSync(new URL('../../frontend/public/riiroow-logo.png', import.meta.url));
export const RIIROOW_WATERMARK_WIDTH = 3.5 * 72;
export const RIIROOW_WATERMARK_HEIGHT = 3.5 * 72;
export const RIIROOW_WATERMARK_OPACITY = 0.08;

// Draw the Riiroow logo as a subtle centered first-page watermark.
// Call before document content so text, tables, and signatures remain legible
// above it. Shared by generated leases and handover PDFs.
export const drawRiiroowStampBehindText = (doc) => {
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


// Apply the Riiroow logo watermark and the separate property-identification
// seal to non-lease property documents. Both are drawn before document content
// so the watermark stays behind text and the seal remains unobstructed.
const PROPERTY_SEAL = readFileSync(new URL('../../frontend/public/riiroow-apartment-stamp.png', import.meta.url));
export const RIIROOW_PROPERTY_SEAL_SIZE = 1.41 * 72;

export const drawRiiroowDocumentBranding = (doc) => {
  drawRiiroowStampBehindText(doc);
  const page = doc.page;
  const size = RIIROOW_PROPERTY_SEAL_SIZE;
  const x = page.width - 48 - size;
  const y = 28;
  doc.image(PROPERTY_SEAL, x, y, { fit: [size, size], align: 'center', valign: 'center' });
};
