import { readFileSync } from 'node:fs';

const STAMP = readFileSync(new URL('../../frontend/public/riiroow-apartment-stamp.png', import.meta.url));
export const RIIROOW_STAMP_WIDTH = 2.12 * 72;
export const RIIROOW_STAMP_HEIGHT = 1.41 * 72;
export const RIIROOW_STAMP_OPACITY = 0.10;

// Draw the property identity seal as a subtle first-page watermark.
// Call before document content so all text, tables, and signatures remain legible
// above the watermark. The same shared helper is used by generated lease and
// handover PDFs to keep property branding consistent.
export const drawRiiroowStampBehindText = (doc) => {
  const page = doc.page;
  const x = (page.width - RIIROOW_STAMP_WIDTH) / 2;
  const y = (page.height - RIIROOW_STAMP_HEIGHT) / 2;
  doc.save();
  doc.opacity(RIIROOW_STAMP_OPACITY);
  doc.image(STAMP, x, y, {
    width: RIIROOW_STAMP_WIDTH,
    height: RIIROOW_STAMP_HEIGHT,
  });
  doc.restore();
};
