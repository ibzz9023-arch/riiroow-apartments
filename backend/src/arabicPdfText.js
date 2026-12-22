import { render as renderBidi } from 'bidi-shaper';
import { readFileSync } from 'node:fs';
const ARABIC_SCRIPT = /[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff\ufb50-\ufdff\ufe70-\ufeff]/u;
const ARABIC_FONT = readFileSync(new URL('../assets/fonts/NotoNaskhArabic[wght].ttf', import.meta.url));
const opts = (o = {}) => ({ ...o, align: o.align || 'right', features: [] });
export const shapeArabicPdfText = (v) => {
  const s = String(v ?? '');
  return ARABIC_SCRIPT.test(s) ? renderBidi(s, { direction: 'auto', paragraphs: 'split' }) : s;
};
export const configureArabicPdfText = (doc, language) => {
  if (language !== 'ar') return doc;
  doc.registerFont('RiiroowArabic', ARABIC_FONT);
  const font = doc.font;
  doc.font = function(name, ...args) {
    const standard = typeof name === 'string' && /^(Helvetica|Times|Courier)(-|$)/.test(name);
    return font.call(this, standard ? 'RiiroowArabic' : name, ...args);
  };
  const text = doc.text;
  doc.text = function(value, ...args) {
    if (typeof value !== 'string') return text.call(this, value, ...args);
    const hasArabic = ARABIC_SCRIPT.test(value);
    const shaped = shapeArabicPdfText(value);
    const page = this.page;
    const rightMargin = page?.margins?.right ?? 48;
    const pageWidth = page?.width;
    if (args[0] && typeof args[0] === 'object') {
      const options = { ...args[0] };
      if (Number.isFinite(options.x) && Number.isFinite(pageWidth)) {
        const width = Number.isFinite(options.width) ? options.width : pageWidth - options.x - rightMargin;
        options.x = pageWidth - options.x - width;
        options.width = width;
      }
      return text.call(this, shaped, { ...opts(options), align: options.align || 'right' });
    }
    const next = [...args];
    const optionsIndex = next.length >= 3 ? 2 : next.length === 2 ? 1 : -1;
    const options = optionsIndex >= 0 && next[optionsIndex] && typeof next[optionsIndex] === 'object'
      ? { ...next[optionsIndex] } : {};
    if (typeof next[0] === 'number' && Number.isFinite(pageWidth)) {
      const width = Number.isFinite(options.width) ? options.width : pageWidth - next[0] - rightMargin;
      next[0] = pageWidth - next[0] - width;
      options.width = width;
    }
    while (next.length < 3) next.push(undefined);
    next[2] = { ...opts(options), align: options.align || 'right' };
    return text.call(this, shaped, ...next);
  };
  for (const method of ['heightOfString','widthOfString']) {
    const measure = doc[method];
    doc[method] = function(value, options = {}) {
      if (typeof value !== 'string' || !ARABIC_SCRIPT.test(value)) return measure.call(this, value, options);
      return measure.call(this, shapeArabicPdfText(value), { ...options, features: [] });
    };
  }
  return doc;
};
