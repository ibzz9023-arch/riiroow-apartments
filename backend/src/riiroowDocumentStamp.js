import { readFileSync } from 'node:fs';

const STAMP = readFileSync(new URL('../../frontend/public/riiroow-apartment-stamp.png', import.meta.url));
export const RIIROOW_STAMP_WIDTH = 2.12 * 72;
export const RIIROOW_STAMP_HEIGHT = 1.41 * 72;

// Called once immediately after creating each PDF. PDFKit paints in call order,
// so the seal is underneath the document text and only appears on page one.
export const drawRiiroowStampBehindText = (doc) => {
  const page = doc.page;
  const x = Math.max(8, page.width - 20 - RIIROOW_STAMP_WIDTH);
  const y = 16;
  doc.save();
  doc.opacity(0.9);
  doc.image(STAMP, x, y, {
    fit: [RIIROOW_STAMP_WIDTH, RIIROOW_STAMP_HEIGHT],
    align: 'center',
    valign: 'center',
  });
  doc.restore();
};
