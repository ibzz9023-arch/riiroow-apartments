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
