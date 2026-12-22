import test from 'node:test';
import assert from 'node:assert/strict';
import PDFDocument from 'pdfkit';
import { configureArabicPdfText, shapeArabicPdfText } from '../src/arabicPdfText.js';
const pdfBuffer = () => new Promise((resolve,reject) => {
 const doc=new PDFDocument({size:'A4'}), chunks=[];
 doc.on('data',c=>chunks.push(c)); doc.on('error',reject);
 doc.on('end',()=>resolve(Buffer.concat(chunks)));
 configureArabicPdfText(doc,'ar');
 doc.font('Helvetica-Bold').fontSize(16).text('اتفاقية إيجار سكني');
 doc.font('Helvetica').fontSize(11).text('رقم الوحدة: 101 — Lease ID (A-12)',{width:480});
 doc.end();
});
test('Arabic shaping keeps embedded Latin IDs and numbers readable',()=>{
 const out=shapeArabicPdfText('رقم الوحدة: 101 — Lease ID (A-12)');
 assert.match(out,/101/); assert.match(out,/A-12/); assert.match(out,/[\uFB50-\uFEFF]/u);
});
test('Arabic PDFs embed Noto Naskh and a Unicode character map',async()=>{
 const raw=(await pdfBuffer()).toString('latin1');
 assert.match(raw,/NotoNaskhArabic/); assert.match(raw,/\/FontFile2/); assert.match(raw,/\/ToUnicode/);
});
test('Arabic document layout mirrors manually positioned columns for RTL reading order', () => {
  const calls = [];
  const doc = {
    page: { width: 595, margins: { left: 52, right: 52 } },
    x: 52,
    registerFont() {},
    font() { return this; },
    text(...args) { calls.push(args); return this; },
    heightOfString() { return 12; },
    widthOfString() { return 12; },
  };
  configureArabicPdfText(doc, 'ar');
  doc.text('اسم المستأجر', 52, 100, { width: 138 });
  doc.text('رقم الوحدة', 405, 100, { width: 138 });
  assert.equal(calls[0][1], 405);
  assert.equal(calls[1][1], 52);
  assert.equal(calls[0][3].align, 'right');
});
