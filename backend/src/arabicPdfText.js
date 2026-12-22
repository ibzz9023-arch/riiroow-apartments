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
    if (typeof value !== 'string' || !ARABIC_SCRIPT.test(value)) return text.call(this, value, ...args);
    const shaped = shapeArabicPdfText(value);
    if (args[0] && typeof args[0] === 'object') return text.call(this, shaped, opts(args[0]));
    const next = [...args]; while (next.length < 3) next.push(undefined);
    next[2] = opts(next[2] || {});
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
