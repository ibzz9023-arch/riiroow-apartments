import { readFileSync } from 'node:fs';

// Branding policy: the logo is a pale background watermark, never a foreground picture.
// Keep the size and transparency shared by every PDF generator and covered by regression tests.
const LOGO = readFileSync(new URL('../../frontend/public/riiroow-logo.png', import.meta.url));
export const RIIROOW_WATERMARK_WIDTH = 2.6 * 72;
export const RIIROOW_WATERMARK_HEIGHT = 2.6 * 72;
export const RIIROOW_WATERMARK_OPACITY = 0.035;

const drawLogoWatermarkOnCurrentPage = (doc) => {
  const page = doc.page;
  const x = (page.width - RIIROOW_WATERMARK_WIDTH) / 2;
  const y = (page.height - RIIROOW_WATERMARK_HEIGHT) / 2;
  doc.save();
  doc.opacity(RIIROOW_WATERMARK_OPACITY);
  doc.image(LOGO, x, y, { fit: [RIIROOW_WATERMARK_WIDTH, RIIROOW_WATERMARK_HEIGHT], align: 'center', valign: 'center' });
  doc.restore();
};

const DEFAULT_PROPERTY_SEAL = readFileSync(new URL('../../frontend/public/riiroow-apartment-stamp.png', import.meta.url));
let propertySealBuffer = DEFAULT_PROPERTY_SEAL;
let propertySealWidth = 0.75 * 72;
let propertySealHeight = 0.75 * 72;
let propertySealMaintainAspectRatio = true;
let propertySealPage = 'first';
let propertySealHorizontal = 'right';
let propertySealVertical = 'bottom';
let managerCompanyStampBuffer = null;
let managerCompanyStampWidth = 0.75 * 72;
let managerCompanyStampHeight = 0.75 * 72;
let managerCompanyStampMaintainAspectRatio = true;
let managerCompanyStampPage = 'last';
let managerCompanyStampHorizontal = 'center';
let managerCompanyStampVertical = 'center';

const validPage = (value) => ['first', 'last', 'all'].includes(value) ? value : 'first';
const validHorizontal = (value) => ['left', 'center', 'right'].includes(value) ? value : 'center';
const validVertical = (value) => ['top', 'center', 'bottom'].includes(value) ? value : 'center';

export const configureManagerCompanyStamp = ({ buffer, widthInches, heightInches, maintainAspectRatio = true, page = 'last', horizontalPosition = 'center', verticalPosition = 'center' } = {}) => {
  managerCompanyStampBuffer = Buffer.isBuffer(buffer) && buffer.length ? buffer : null;
  if (Number.isFinite(Number(widthInches))) managerCompanyStampWidth = Math.min(3.5, Math.max(0.1, Number(widthInches))) * 72;
  if (Number.isFinite(Number(heightInches))) managerCompanyStampHeight = Math.min(3.5, Math.max(0.1, Number(heightInches))) * 72;
  managerCompanyStampMaintainAspectRatio = Boolean(maintainAspectRatio);
  managerCompanyStampPage = validPage(page);
  managerCompanyStampHorizontal = validHorizontal(horizontalPosition);
  managerCompanyStampVertical = validVertical(verticalPosition);
};

export const configureRiiroowPropertyStamp = ({ buffer, widthInches, heightInches, maintainAspectRatio = true, page = 'first', horizontalPosition = 'right', verticalPosition = 'bottom' } = {}) => {
  propertySealBuffer = Buffer.isBuffer(buffer) && buffer.length ? buffer : DEFAULT_PROPERTY_SEAL;
  if (Number.isFinite(Number(widthInches))) propertySealWidth = Math.min(3.5, Math.max(0.1, Number(widthInches))) * 72;
  if (Number.isFinite(Number(heightInches))) propertySealHeight = Math.min(3.5, Math.max(0.1, Number(heightInches))) * 72;
  propertySealMaintainAspectRatio = Boolean(maintainAspectRatio);
  propertySealPage = validPage(page);
  propertySealHorizontal = validHorizontal(horizontalPosition);
  propertySealVertical = validVertical(verticalPosition);
};
export const RIIROOW_PROPERTY_SEAL_WIDTH = 0.75 * 72;

const positionStamp = (doc, buffer, width, height, maintainAspectRatio, horizontal, vertical) => {
  const page = doc.page;
  const drawWidth = maintainAspectRatio ? Math.min(width, page.width - 72) : width;
  const drawHeight = maintainAspectRatio ? Math.min(height, page.height - 72) : height;
  const x = horizontal === 'left' ? 36 : horizontal === 'right' ? page.width - 36 - drawWidth : (page.width - drawWidth) / 2;
  const y = vertical === 'top' ? 36 : vertical === 'bottom' ? page.height - 36 - drawHeight : (page.height - drawHeight) / 2;
  doc.save();
  doc.image(buffer, x, y, maintainAspectRatio ? { fit: [drawWidth, drawHeight] } : { width: drawWidth, height: drawHeight });
  doc.restore();
};

const pageMatches = (setting, index, count) => setting === 'all' || (setting === 'first' && index === 0) || (setting === 'last' && index === count - 1);
const docsWithStampFinalizer = new WeakSet();
const installStampFinalizer = (doc) => {
  if (docsWithStampFinalizer.has(doc)) return;
  docsWithStampFinalizer.add(doc);
  const originalEnd = doc.end.bind(doc);
  doc.end = (...args) => {
    const range = doc.bufferedPageRange();
    for (let index = 0; index < range.count; index += 1) {
      const pageIndex = range.start + index;
      doc.switchToPage(pageIndex);
      if (pageMatches(propertySealPage, index, range.count)) {
        positionStamp(doc, propertySealBuffer, propertySealWidth, propertySealHeight, propertySealMaintainAspectRatio, propertySealHorizontal, propertySealVertical);
      }
      if (managerCompanyStampBuffer && pageMatches(managerCompanyStampPage, index, range.count)) {
        positionStamp(doc, managerCompanyStampBuffer, managerCompanyStampWidth, managerCompanyStampHeight, managerCompanyStampMaintainAspectRatio, managerCompanyStampHorizontal, managerCompanyStampVertical);
      }
    }
    return originalEnd(...args);
  };
};

const docsWithPageWatermarks = new WeakSet();
export const drawRiiroowWatermarkOnEveryPage = (doc) => {
  if (!docsWithPageWatermarks.has(doc)) {
    docsWithPageWatermarks.add(doc);
    doc.on('pageAdded', () => drawLogoWatermarkOnCurrentPage(doc));
  }
  drawLogoWatermarkOnCurrentPage(doc);
};

export const drawRiiroowStampBehindText = (doc) => {
  drawRiiroowWatermarkOnEveryPage(doc);
  installStampFinalizer(doc);
};
export const drawRiiroowDocumentBranding = (doc) => drawRiiroowStampBehindText(doc);
