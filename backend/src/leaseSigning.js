import crypto from 'node:crypto';
import PDFDocument from 'pdfkit';
import { drawRiiroowStampBehindText } from './riiroowDocumentStamp.js';
import { LEASE_AGREEMENT_CLAUSES, LEASE_RENEWAL_STATEMENT, getLeaseAdditionalNotes, isLeaseRenewal } from '../../shared/leaseAgreementClauses.js';

export const SIGNATURE_PNG_MAX_BYTES = 2 * 1024 * 1024;

const pngCrc32 = (buffer) => {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
};

export const decodeSignaturePng = (dataUrl) => {
  const match = /^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/.exec(String(dataUrl || ''));
  if (!match) throw Object.assign(new Error('Signature must be a PNG image.'), { statusCode: 400 });
  const buffer = Buffer.from(match[1], 'base64');
  const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (
    !buffer.length ||
    buffer.length > SIGNATURE_PNG_MAX_BYTES ||
    buffer.toString('base64') !== match[1] ||
    buffer.length < 45 ||
    !buffer.subarray(0, 8).equals(pngHeader) ||
    buffer.readUInt32BE(16) < 1 ||
    buffer.readUInt32BE(16) > 3000 ||
    buffer.readUInt32BE(20) < 1 ||
    buffer.readUInt32BE(20) > 1200
  ) {
    throw Object.assign(new Error('Signature image is invalid or exceeds 2 MB.'), { statusCode: 400 });
  }

  let offset = 8;
  let sawHeader = false;
  let sawImageData = false;
  let sawEnd = false;
  while (offset + 12 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const typeStart = offset + 4;
    const dataStart = offset + 8;
    const crcOffset = dataStart + length;
    if (length > buffer.length || crcOffset + 4 > buffer.length) break;
    const type = buffer.toString('ascii', typeStart, dataStart);
    const expectedCrc = buffer.readUInt32BE(crcOffset);
    const actualCrc = pngCrc32(buffer.subarray(typeStart, crcOffset));
    if (expectedCrc !== actualCrc) break;

    if (!sawHeader) {
      if (type !== 'IHDR' || length !== 13) break;
      const width = buffer.readUInt32BE(dataStart);
      const height = buffer.readUInt32BE(dataStart + 4);
      const bitDepth = buffer[dataStart + 8];
      const colorType = buffer[dataStart + 9];
      if (width < 1 || width > 3000 || height < 1 || height > 1200 || bitDepth !== 8 || colorType !== 6) break;
      sawHeader = true;
    } else if (type === 'IDAT') {
      sawImageData = true;
    } else if (type === 'IEND') {
      if (length !== 0 || !sawImageData || crcOffset + 4 !== buffer.length) break;
      sawEnd = true;
      offset = crcOffset + 4;
      break;
    }
    offset = crcOffset + 4;
  }

  if (!sawHeader || !sawImageData || !sawEnd || offset !== buffer.length) {
    throw Object.assign(new Error('Signature image is invalid or exceeds 2 MB.'), { statusCode: 400 });
  }
  return buffer;
};

export const hashLeaseSnapshot = (snapshot) =>
  crypto.createHash('sha256').update(JSON.stringify(snapshot)).digest('hex');

const formatSigningDate = (value) => new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'long',
  timeStyle: 'short',
  timeZone: 'Africa/Mogadishu',
}).format(new Date(value));

const formatLeaseDate = (value) => {
  if (!value) return '—';
  const raw = String(value);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(raw)
    ? new Date(`${raw}T12:00:00+03:00`)
    : new Date(raw);
  return Number.isNaN(date.getTime())
    ? raw
    : new Intl.DateTimeFormat('en-GB', {
        dateStyle: 'long',
        timeZone: 'Africa/Mogadishu',
      }).format(date);
};

const DOCUMENT_TEXT = {
  en: { leaseTitle: 'RESIDENTIAL LEASE AGREEMENT', tenantInfo: '1. Tenant Information', leaseTerm: '2. Lease Term', rentDeposit: '3. Rent and Security Deposit', notes: 'Additional Notes', clauses: '4. Agreement Clauses', signatures: 'Signatures and Acknowledgement', tenant: 'Tenant Name', phone: 'Phone', email: 'Email', unit: 'Unit Number', start: 'Start Date', end: 'End Date', status: 'Lease Status', rent: 'Monthly Rent', deposit: 'Security Deposit', noNotes: 'No additional notes.', acknowledgment: 'The parties confirm that they have read, understood and agreed to the terms and conditions of this lease agreement.', tenantRole: 'TENANT', managerRole: 'LANDLORD / AUTHORISED MANAGER', fullName: 'Full name: ', signedDate: 'Date signed: ', footer: 'Riiroow Apartments Management — Residential Lease Agreement', archive: 'Lease Document Archive', scan: 'Scan this code to view scanned documents attached to this specific lease.', access: 'Anyone with this QR code or link can access these documents until management revokes or regenerates the link.' },
  so: { leaseTitle: 'HESHIISKA KIRAYNTA GURIGA', tenantInfo: '1. Macluumaadka Kiraystaha', leaseTerm: '2. Muddada Heshiiska', rentDeposit: '3. Kirada iyo Deebaajiga', notes: 'Faallooyin Dheeraad ah', clauses: '4. Qodobbada Heshiiska', signatures: 'Saxiixyada iyo Xaqiijinta', tenant: 'Magaca Kiraystaha', phone: 'Telefoon', email: 'Iimayl', unit: 'Lambarka Qaybta', start: 'Taariikhda Bilowga', end: 'Taariikhda Dhammaadka', status: 'Xaaladda Heshiiska', rent: 'Kirada Bisha', deposit: 'Deebaajiga', noNotes: 'Faallo dheeraad ah ma jiraan.', acknowledgment: 'Labada dhinac waxay xaqiijinayaan inay akhriyeen, fahmeen, ayna ku heshiiyeen shuruudaha heshiiskan kirada.', tenantRole: 'KIRAYSTE', managerRole: 'MILKIILAHA / MAAMULAHA', fullName: 'Magaca oo buuxa: ', signedDate: 'Taariikhda saxiixa: ', footer: 'Maamulka Riiroow Apartments — Heshiiska Kirada Guriga', archive: 'Kaydka Dukumentiga Heshiiska', scan: 'Sawir koodhkan si aad u aragto dukumentiyada heshiiskan ku lifaaqan.', access: 'Qof kasta oo haysta QR-kan ama xiriirkan wuu heli karaa dukumentiyadan ilaa maamulka ka joojiyo ama dib u sameeyo xiriirka.' },
  ar: { leaseTitle: 'اتفاقية إيجار سكني', tenantInfo: '١. معلومات المستأجر', leaseTerm: '٢. مدة الإيجار', rentDeposit: '٣. الإيجار والتأمين', notes: 'ملاحظات إضافية', clauses: '٤. بنود الاتفاقية', signatures: 'التوقيعات والإقرار', tenant: 'اسم المستأجر', phone: 'الهاتف', email: 'البريد الإلكتروني', unit: 'رقم الوحدة', start: 'تاريخ البداية', end: 'تاريخ النهاية', status: 'حالة العقد', rent: 'الإيجار الشهري', deposit: 'مبلغ التأمين', noNotes: 'لا توجد ملاحظات إضافية.', acknowledgment: 'يؤكد الطرفان أنهما قرآ وفهما ووافقا على شروط وأحكام اتفاقية الإيجار هذه.', tenantRole: 'المستأجر', managerRole: 'المالك / المدير المعتمد', fullName: 'الاسم الكامل: ', signedDate: 'تاريخ التوقيع: ', footer: 'إدارة ريروو للشقق — اتفاقية إيجار سكني', archive: 'أرشيف وثيقة الإيجار', scan: 'امسح الرمز لعرض المستندات المرفقة بهذا العقد.', access: 'يمكن لأي شخص لديه رمز QR أو الرابط الوصول إلى هذه المستندات حتى تقوم الإدارة بإلغاء الرابط أو تجديده.' }
};
const documentText = (snapshot, key) => {
  const language = ['en', 'so', 'ar'].includes(snapshot?.document_language) ? snapshot.document_language : 'en';
  return DOCUMENT_TEXT[language][key] || DOCUMENT_TEXT.en[key] || key;
};
const PAGE = { width: 595.28, height: 841.89, margin: 51.02 };
const LAYOUT = {
  contentWidth: PAGE.width - PAGE.margin * 2,
  logoWidth: 135,
  logoHeight: 58.5,
  photoWidth: 78,
  photoHeight: 93,
  columnGap: 26.25,
  detailRowHeight: 27.375,
  signatureGap: 22.5,
  signatureHeight: 75,
  signatureImageWidth: 2.25 * 72,
  signatureImageHeight: 0.49 * 72,
};

const addPageIfNeeded = (doc, y, requiredHeight, bottom = 51) => {
  if (y + requiredHeight <= PAGE.height - bottom) return y;
  doc.addPage();
  return PAGE.margin;
};

const addSectionHeading = (doc, title, y) => {
  // Values are the original print CSS converted from CSS px to PDF points.
  y += 18.75; // h2 margin-top: 25px
  doc.font('Helvetica').fontSize(12.75).fillColor('#222222')
    .text(title, PAGE.margin, y, {
      width: LAYOUT.contentWidth,
      lineBreak: false,
      height: 19.125,
    });
  const ruleY = y + 23.625; // line box + 6px padding + border
  doc.moveTo(PAGE.margin, ruleY)
    .lineTo(PAGE.width - PAGE.margin, ruleY)
    .strokeColor('#bbbbbb').lineWidth(0.75).stroke();
  return ruleY + 9.75; // padding/border + h2 margin-bottom: 12px
};

const drawDetail = (doc, label, value, x, y, width) => {
  doc.font('Helvetica-Bold').fontSize(9.75).fillColor('#222222')
    .text(label + ':', x, y + 6, { continued: true, lineBreak: false });
  doc.font('Helvetica').fontSize(9.75).fillColor('#222222')
    .text(' ' + String(value ?? '—'), {
      width: width - 8,
      height: 14.625,
      lineBreak: false,
    });
  doc.moveTo(x, y + LAYOUT.detailRowHeight - 0.75)
    .lineTo(x + width, y + LAYOUT.detailRowHeight - 0.75)
    .strokeColor('#eeeeee').lineWidth(0.75).stroke();
};

const drawDetailsGrid = (doc, fields, y) => {
  const columnWidth = (LAYOUT.contentWidth - LAYOUT.columnGap) / 2;
  fields.forEach((field, index) => {
    const column = index % 2;
    const row = Math.floor(index / 2);
    drawDetail(
      doc,
      field[0],
      field[1],
      PAGE.margin + column * (columnWidth + LAYOUT.columnGap),
      y + row * LAYOUT.detailRowHeight,
      columnWidth,
    );
  });
  return y + Math.ceil(fields.length / 2) * LAYOUT.detailRowHeight;
};


const drawSignatureBlock = (doc, {
  y,
  tenantSignature,
  managerSignature,
  tenantName,
  tenantSignedAt,
  managerSignedAt,
  managerName,
  snapshot,
}) => {
  const gap = LAYOUT.signatureGap;
  const columnWidth = (LAYOUT.contentWidth - gap) / 2;
  const leftX = PAGE.margin;
  const rightX = leftX + columnWidth + gap;
  const top = y + 41.25; // signatures margin-top: 55px
  const signatureBoxTop = top + 23;
  const signatureBoxHeight = 42;
  const blockBottom = top + 125;

  doc.font('Helvetica-Bold').fontSize(9.75).fillColor('#222222')
    .text(documentText(snapshot, 'tenantRole'), leftX, top + 5, { width: columnWidth, lineBreak: false });
  doc.font('Helvetica-Bold').fontSize(9.75).fillColor('#222222')
    .text(documentText(snapshot, 'managerRole'), rightX, top + 5, { width: columnWidth, lineBreak: false });

  // Both tenant and manager signature images use the requested exact print size:
  // 2.25 inches wide × 0.49 inches high (162 × 35.28 PDF points).
  [leftX, rightX].forEach((x) => {
    doc.rect(x, signatureBoxTop, columnWidth, signatureBoxHeight)
      .lineWidth(0.75).strokeColor('#888888').stroke();
  });
  const signatureImageX = (x) => x + (columnWidth - LAYOUT.signatureImageWidth) / 2;
  const signatureImageY = signatureBoxTop + (signatureBoxHeight - LAYOUT.signatureImageHeight) / 2;
  doc.image(tenantSignature, signatureImageX(leftX), signatureImageY, {
    width: LAYOUT.signatureImageWidth,
    height: LAYOUT.signatureImageHeight,
  });
  doc.image(managerSignature, signatureImageX(rightX), signatureImageY, {
    width: LAYOUT.signatureImageWidth,
    height: LAYOUT.signatureImageHeight,
  });

  doc.font('Helvetica').fontSize(9.25).fillColor('#222222')
    .text(documentText(snapshot, 'fullName') + String(tenantName || '—'), leftX, top + 73, {
      width: columnWidth,
      lineBreak: false,
    });
  doc.font('Helvetica').fontSize(9.25).fillColor('#222222')
    .text(documentText(snapshot, 'fullName') + String(managerName || '—'), rightX, top + 73, {
      width: columnWidth,
      lineBreak: false,
    });
  doc.font('Helvetica').fontSize(8.25).fillColor('#222222')
    .text(documentText(snapshot, 'signedDate') + formatSigningDate(tenantSignedAt) + ' EAT', leftX, top + 92, {
      width: columnWidth,
      lineBreak: false,
    });
  doc.font('Helvetica').fontSize(8.25).fillColor('#222222')
    .text(documentText(snapshot, 'signedDate') + formatSigningDate(managerSignedAt) + ' EAT', rightX, top + 92, {
      width: columnWidth,
      lineBreak: false,
    });
  return blockBottom;
};

export const createSignedLeasePdf = ({
  snapshot,
  tenantSignature,
  managerSignature,
  tenantSignedAt,
  managerSignedAt,
  tenantName,
  managerName,
  sessionId,
  qrBuffer,
  tenantPhoto,
}) => new Promise(async (resolve, reject) => {
  try {
    const doc = new PDFDocument({
      size: 'A4',
      margins: {
        top: PAGE.margin,
        bottom: PAGE.margin,
        left: PAGE.margin,
        right: PAGE.margin,
      },
      bufferPages: true,
      info: {
        Title: 'Riiroow Signed Lease Agreement',
        Author: 'Riiroow Apartments',
        Subject: 'Signed lease ' + snapshot.id,
        CreationDate: new Date(managerSignedAt),
      },
    });
    drawRiiroowStampBehindText(doc);
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('error', reject);
    doc.on('end', () => resolve(Buffer.concat(chunks)));

    let y = PAGE.margin;

    // Match the unsigned HTML/CSS header: fixed 180x78px logo frame,
    // centered brand, subtitle, lease ID, 3px divider and 20px bottom gap.
    const logoPath = new URL('../../frontend/public/riiroow-logo.png', import.meta.url);
    const { readFile } = await import('node:fs/promises');
    const logo = await readFile(logoPath);
    doc.image(logo, (PAGE.width - LAYOUT.logoWidth) / 2, y, {
      fit: [LAYOUT.logoWidth, LAYOUT.logoHeight],
      align: 'center',
      valign: 'center',
    });
    y += LAYOUT.logoHeight + 4.5;
    doc.font('Helvetica-Bold').fontSize(16.5).fillColor('#222222')
      .text('RIIROOW APARTMENTS', PAGE.margin, y, {
        width: LAYOUT.contentWidth,
        align: 'center',
        lineBreak: false,
      });
    y += 28.5;
    doc.font('Helvetica-Bold').fontSize(13.5).fillColor('#222222')
      .text(documentText(snapshot, 'leaseTitle'), PAGE.margin, y, {
        width: LAYOUT.contentWidth,
        align: 'center',
        lineBreak: false,
      });
    y += 23.25;
    if (isLeaseRenewal(snapshot)) {
      doc.font('Helvetica-Bold').fontSize(9).fillColor('#222222')
        .text(LEASE_RENEWAL_STATEMENT, PAGE.margin, y, {
          width: LAYOUT.contentWidth,
          align: 'center',
        });
      y += 16;
    }
    doc.font('Helvetica').fontSize(9).fillColor('#666666')
      .text('Lease ID: ' + String(snapshot.id || '—'), PAGE.margin, y, {
        width: LAYOUT.contentWidth,
        align: 'center',
        lineBreak: false,
      });
    y += 23.25;
    doc.moveTo(PAGE.margin, y).lineTo(PAGE.width - PAGE.margin, y)
      .strokeColor('#222222').lineWidth(2.25).stroke();
    y += 17.25; // header margin-bottom: 20px

    // The original template places the tenant-information heading before
    // the photo. The photo uses the same 104x124px CSS dimensions.
    y = addSectionHeading(doc, documentText(snapshot, 'tenantInfo'), y);
    if (tenantPhoto) {
      y = addPageIfNeeded(doc, y, LAYOUT.photoHeight + 10.5);
      doc.image(tenantPhoto, PAGE.margin, y, {
        fit: [LAYOUT.photoWidth, LAYOUT.photoHeight],
        align: 'left',
        valign: 'center',
      });
      y += LAYOUT.photoHeight + 10.5; // photo wrapper bottom margin: 14px
    }
    y = drawDetailsGrid(doc, [
      [documentText(snapshot, 'tenant'), snapshot.tenant_name || tenantName],
      [documentText(snapshot, 'phone'), snapshot.tenant_phone],
      [documentText(snapshot, 'email'), snapshot.tenant_email],
      [documentText(snapshot, 'unit'), snapshot.unit_number ?? snapshot.unit_id],
    ], y);

    y = addSectionHeading(doc, documentText(snapshot, 'leaseTerm'), y);
    y = drawDetailsGrid(doc, [
      [documentText(snapshot, 'start'), formatLeaseDate(snapshot.start_date)],
      [documentText(snapshot, 'end'), snapshot.end_date ? formatLeaseDate(snapshot.end_date) : 'Not specified'],
      [documentText(snapshot, 'status'), snapshot.status],
    ], y);

    y = addSectionHeading(doc, documentText(snapshot, 'rentDeposit'), y);
    y = drawDetailsGrid(doc, [
      [documentText(snapshot, 'rent'), '

    y = addSectionHeading(doc, documentText(snapshot, 'notes'), y);
    const notesHeight = 72.5; // 70px min-height + 2px border + 24px padding
    y = addPageIfNeeded(doc, y, notesHeight + 41.25 + LAYOUT.signatureHeight + 50);
    doc.rect(PAGE.margin, y, LAYOUT.contentWidth, notesHeight)
      .lineWidth(0.75).strokeColor('#cccccc').stroke();
    doc.font('Helvetica').fontSize(9.75).fillColor('#222222')
      .text(String(getLeaseAdditionalNotes(snapshot) || documentText(snapshot, 'noNotes')), PAGE.margin + 9,
        y + 9, {
          width: LAYOUT.contentWidth - 18,
          height: notesHeight - 18,
          lineBreak: true,
        });
    y += notesHeight;

    const firstClause = LEASE_AGREEMENT_CLAUSES[0];
    const firstClauseTitleHeight = doc.font('Helvetica-Bold').fontSize(9.5)
      .heightOfString(firstClause.title, { width: LAYOUT.contentWidth });
    const firstClauseBodyHeight = doc.font('Helvetica').fontSize(9.5)
      .heightOfString(firstClause.body, { width: LAYOUT.contentWidth, lineGap: 1.5 });
    const agreementHeadingHeight = 18.75 + 23.625 + 9.75;
    y = addPageIfNeeded(
      doc,
      y,
      agreementHeadingHeight + firstClauseTitleHeight + firstClauseBodyHeight + 12,
    );
    y = addSectionHeading(doc, documentText(snapshot, 'clauses'), y);
    const agreementClauses = Array.isArray(snapshot.agreement_clauses) && snapshot.agreement_clauses.length ? snapshot.agreement_clauses : LEASE_AGREEMENT_CLAUSES;
    for (const clause of agreementClauses) {
      const titleHeight = doc.font('Helvetica-Bold').fontSize(9.5)
        .heightOfString(clause.title, { width: LAYOUT.contentWidth });
      const bodyHeight = doc.font('Helvetica').fontSize(9.5)
        .heightOfString(clause.body, { width: LAYOUT.contentWidth, lineGap: 1.5 });
      y = addPageIfNeeded(doc, y, titleHeight + bodyHeight + 12);
      doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#222222')
        .text(clause.title, PAGE.margin, y, {
          width: LAYOUT.contentWidth,
        });
      y += titleHeight + 2;
      doc.font('Helvetica').fontSize(9.5).fillColor('#222222')
        .text(clause.body, PAGE.margin, y, {
          width: LAYOUT.contentWidth,
          lineGap: 1.5,
        });
      y += bodyHeight + 9;
    }

    // Keep the acknowledgement heading, text, and both signature boxes together.
    const acknowledgement = documentText(snapshot, 'acknowledgment');
    const acknowledgementHeight = doc.font('Helvetica').fontSize(9).heightOfString(
      acknowledgement,
      { width: LAYOUT.contentWidth },
    );
    y = addPageIfNeeded(doc, y, 52.125 + acknowledgementHeight + 12 + 41.25 + 125 + 12);
    y = addSectionHeading(doc, documentText(snapshot, 'signatures'), y);
    doc.font('Helvetica').fontSize(9).fillColor('#333333')
      .text(acknowledgement, PAGE.margin, y, { width: LAYOUT.contentWidth });
    y += acknowledgementHeight + 12;

    // Keep both signature blocks together, after all agreement clauses.
    y = addPageIfNeeded(doc, y, 41.25 + 125 + 12);
    y = drawSignatureBlock(doc, {
      y,
      tenantSignature,
      managerSignature,
      tenantName: tenantName || snapshot.tenant_name,
      managerName,
      tenantSignedAt,
      managerSignedAt,
      snapshot,
    });

    // Match the unsigned footer and QR archive margins/sizing. Keep the
    // archive together on one page as required by the original CSS.
    y += 33.75;
    doc.moveTo(PAGE.margin, y).lineTo(PAGE.width - PAGE.margin, y)
      .strokeColor('#cccccc').lineWidth(0.75).stroke();
    y += 9;
    doc.font('Helvetica').fontSize(8.25).fillColor('#666666')
      .text(documentText(snapshot, 'footer'),
        PAGE.margin, y, {
          width: LAYOUT.contentWidth,
          align: 'center',
          lineBreak: false,
        });
    y += 32.5; // footer line box + QR section margin-top
    const archiveHeight = 13.5 + 18.75 + 23.625 + 9 + 8 + 127.5 + 12;
    y = addPageIfNeeded(doc, y, archiveHeight);
    doc.moveTo(PAGE.margin, y).lineTo(PAGE.width - PAGE.margin, y)
      .strokeColor('#cccccc').lineWidth(0.75).stroke();
    y += 13.5;
    doc.font('Helvetica-Bold').fontSize(12.75).fillColor('#222222')
      .text(documentText(snapshot, 'archive'), PAGE.margin, y, {
        width: LAYOUT.contentWidth,
        align: 'center',
        lineBreak: false,
      });
    y += 28;
    doc.font('Helvetica').fontSize(8.25).fillColor('#555555')
      .text(documentText(snapshot, 'scan'),
        PAGE.margin + 10, y, {
          width: LAYOUT.contentWidth - 20,
          align: 'center',
        });
    y += 23;
    doc.font('Helvetica').fontSize(8.25).fillColor('#555555')
      .text(documentText(snapshot, 'access'),
        PAGE.margin + 10, y, {
          width: LAYOUT.contentWidth - 20,
          align: 'center',
        });
    y += 24;
    if (qrBuffer) {
      doc.image(qrBuffer, (PAGE.width - 127.5) / 2, y, {
        fit: [127.5, 127.5],
        align: 'center',
        valign: 'center',
      });
    }

    const range = doc.bufferedPageRange();
    for (let index = range.start; index < range.start + range.count; index += 1) {
      doc.switchToPage(index);
      doc.font('Helvetica').fontSize(8).fillColor('#777777')
        .text('Page ' + (index + 1) + ' of ' + range.count,
          PAGE.margin, 775, {
            width: LAYOUT.contentWidth,
            align: 'right',
            lineBreak: false,
          });
    }
    doc.end();
  } catch (error) {
    reject(error);
  }
});
 + Number(snapshot.monthly_rent || 0).toFixed(2)],
      ['Security Deposit', '$' + Number(snapshot.security_deposit || 0).toFixed(2)],
    ], y);

    y = addSectionHeading(doc, 'Additional Notes', y);
    const notesHeight = 72.5; // 70px min-height + 2px border + 24px padding
    y = addPageIfNeeded(doc, y, notesHeight + 41.25 + LAYOUT.signatureHeight + 50);
    doc.rect(PAGE.margin, y, LAYOUT.contentWidth, notesHeight)
      .lineWidth(0.75).strokeColor('#cccccc').stroke();
    doc.font('Helvetica').fontSize(9.75).fillColor('#222222')
      .text(String(getLeaseAdditionalNotes(snapshot) || 'No additional notes.'), PAGE.margin + 9,
        y + 9, {
          width: LAYOUT.contentWidth - 18,
          height: notesHeight - 18,
          lineBreak: true,
        });
    y += notesHeight;

    const firstClause = LEASE_AGREEMENT_CLAUSES[0];
    const firstClauseTitleHeight = doc.font('Helvetica-Bold').fontSize(9.5)
      .heightOfString(firstClause.title, { width: LAYOUT.contentWidth });
    const firstClauseBodyHeight = doc.font('Helvetica').fontSize(9.5)
      .heightOfString(firstClause.body, { width: LAYOUT.contentWidth, lineGap: 1.5 });
    const agreementHeadingHeight = 18.75 + 23.625 + 9.75;
    y = addPageIfNeeded(
      doc,
      y,
      agreementHeadingHeight + firstClauseTitleHeight + firstClauseBodyHeight + 12,
    );
    y = addSectionHeading(doc, '4. Agreement Clauses', y);
    const agreementClauses = Array.isArray(snapshot.agreement_clauses) && snapshot.agreement_clauses.length ? snapshot.agreement_clauses : LEASE_AGREEMENT_CLAUSES;
    for (const clause of agreementClauses) {
      const titleHeight = doc.font('Helvetica-Bold').fontSize(9.5)
        .heightOfString(clause.title, { width: LAYOUT.contentWidth });
      const bodyHeight = doc.font('Helvetica').fontSize(9.5)
        .heightOfString(clause.body, { width: LAYOUT.contentWidth, lineGap: 1.5 });
      y = addPageIfNeeded(doc, y, titleHeight + bodyHeight + 12);
      doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#222222')
        .text(clause.title, PAGE.margin, y, {
          width: LAYOUT.contentWidth,
        });
      y += titleHeight + 2;
      doc.font('Helvetica').fontSize(9.5).fillColor('#222222')
        .text(clause.body, PAGE.margin, y, {
          width: LAYOUT.contentWidth,
          lineGap: 1.5,
        });
      y += bodyHeight + 9;
    }

    // Keep the acknowledgement heading, text, and both signature boxes together.
    const acknowledgement = 'The parties confirm that they have read, understood and agreed to the terms and conditions of this lease agreement.';
    const acknowledgementHeight = doc.font('Helvetica').fontSize(9).heightOfString(
      acknowledgement,
      { width: LAYOUT.contentWidth },
    );
    y = addPageIfNeeded(doc, y, 52.125 + acknowledgementHeight + 12 + 41.25 + 125 + 12);
    y = addSectionHeading(doc, 'Signatures and Acknowledgement', y);
    doc.font('Helvetica').fontSize(9).fillColor('#333333')
      .text(acknowledgement, PAGE.margin, y, { width: LAYOUT.contentWidth });
    y += acknowledgementHeight + 12;

    // Keep both signature blocks together, after all agreement clauses.
    y = addPageIfNeeded(doc, y, 41.25 + 125 + 12);
    y = drawSignatureBlock(doc, {
      y,
      tenantSignature,
      managerSignature,
      tenantName: tenantName || snapshot.tenant_name,
      managerName,
      tenantSignedAt,
      managerSignedAt,
    });

    // Match the unsigned footer and QR archive margins/sizing. Keep the
    // archive together on one page as required by the original CSS.
    y += 33.75;
    doc.moveTo(PAGE.margin, y).lineTo(PAGE.width - PAGE.margin, y)
      .strokeColor('#cccccc').lineWidth(0.75).stroke();
    y += 9;
    doc.font('Helvetica').fontSize(8.25).fillColor('#666666')
      .text('Riiroow Apartments Management — Residential Lease Agreement',
        PAGE.margin, y, {
          width: LAYOUT.contentWidth,
          align: 'center',
          lineBreak: false,
        });
    y += 32.5; // footer line box + QR section margin-top
    const archiveHeight = 13.5 + 18.75 + 23.625 + 9 + 8 + 127.5 + 12;
    y = addPageIfNeeded(doc, y, archiveHeight);
    doc.moveTo(PAGE.margin, y).lineTo(PAGE.width - PAGE.margin, y)
      .strokeColor('#cccccc').lineWidth(0.75).stroke();
    y += 13.5;
    doc.font('Helvetica-Bold').fontSize(12.75).fillColor('#222222')
      .text('Lease Document Archive', PAGE.margin, y, {
        width: LAYOUT.contentWidth,
        align: 'center',
        lineBreak: false,
      });
    y += 28;
    doc.font('Helvetica').fontSize(8.25).fillColor('#555555')
      .text('Scan this code to view scanned documents attached to this specific lease.',
        PAGE.margin + 10, y, {
          width: LAYOUT.contentWidth - 20,
          align: 'center',
        });
    y += 23;
    doc.font('Helvetica').fontSize(8.25).fillColor('#555555')
      .text('Anyone with this QR code or link can access these documents until management revokes or regenerates the link.',
        PAGE.margin + 10, y, {
          width: LAYOUT.contentWidth - 20,
          align: 'center',
        });
    y += 24;
    if (qrBuffer) {
      doc.image(qrBuffer, (PAGE.width - 127.5) / 2, y, {
        fit: [127.5, 127.5],
        align: 'center',
        valign: 'center',
      });
    }

    const range = doc.bufferedPageRange();
    for (let index = range.start; index < range.start + range.count; index += 1) {
      doc.switchToPage(index);
      doc.font('Helvetica').fontSize(8).fillColor('#777777')
        .text('Page ' + (index + 1) + ' of ' + range.count,
          PAGE.margin, 775, {
            width: LAYOUT.contentWidth,
            align: 'right',
            lineBreak: false,
          });
    }
    doc.end();
  } catch (error) {
    reject(error);
  }
});
 + Number(snapshot.security_deposit || 0).toFixed(2)],
    ], y);

    y = addSectionHeading(doc, 'Additional Notes', y);
    const notesHeight = 72.5; // 70px min-height + 2px border + 24px padding
    y = addPageIfNeeded(doc, y, notesHeight + 41.25 + LAYOUT.signatureHeight + 50);
    doc.rect(PAGE.margin, y, LAYOUT.contentWidth, notesHeight)
      .lineWidth(0.75).strokeColor('#cccccc').stroke();
    doc.font('Helvetica').fontSize(9.75).fillColor('#222222')
      .text(String(getLeaseAdditionalNotes(snapshot) || 'No additional notes.'), PAGE.margin + 9,
        y + 9, {
          width: LAYOUT.contentWidth - 18,
          height: notesHeight - 18,
          lineBreak: true,
        });
    y += notesHeight;

    const firstClause = LEASE_AGREEMENT_CLAUSES[0];
    const firstClauseTitleHeight = doc.font('Helvetica-Bold').fontSize(9.5)
      .heightOfString(firstClause.title, { width: LAYOUT.contentWidth });
    const firstClauseBodyHeight = doc.font('Helvetica').fontSize(9.5)
      .heightOfString(firstClause.body, { width: LAYOUT.contentWidth, lineGap: 1.5 });
    const agreementHeadingHeight = 18.75 + 23.625 + 9.75;
    y = addPageIfNeeded(
      doc,
      y,
      agreementHeadingHeight + firstClauseTitleHeight + firstClauseBodyHeight + 12,
    );
    y = addSectionHeading(doc, '4. Agreement Clauses', y);
    const agreementClauses = Array.isArray(snapshot.agreement_clauses) && snapshot.agreement_clauses.length ? snapshot.agreement_clauses : LEASE_AGREEMENT_CLAUSES;
    for (const clause of agreementClauses) {
      const titleHeight = doc.font('Helvetica-Bold').fontSize(9.5)
        .heightOfString(clause.title, { width: LAYOUT.contentWidth });
      const bodyHeight = doc.font('Helvetica').fontSize(9.5)
        .heightOfString(clause.body, { width: LAYOUT.contentWidth, lineGap: 1.5 });
      y = addPageIfNeeded(doc, y, titleHeight + bodyHeight + 12);
      doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#222222')
        .text(clause.title, PAGE.margin, y, {
          width: LAYOUT.contentWidth,
        });
      y += titleHeight + 2;
      doc.font('Helvetica').fontSize(9.5).fillColor('#222222')
        .text(clause.body, PAGE.margin, y, {
          width: LAYOUT.contentWidth,
          lineGap: 1.5,
        });
      y += bodyHeight + 9;
    }

    // Keep the acknowledgement heading, text, and both signature boxes together.
    const acknowledgement = 'The parties confirm that they have read, understood and agreed to the terms and conditions of this lease agreement.';
    const acknowledgementHeight = doc.font('Helvetica').fontSize(9).heightOfString(
      acknowledgement,
      { width: LAYOUT.contentWidth },
    );
    y = addPageIfNeeded(doc, y, 52.125 + acknowledgementHeight + 12 + 41.25 + 125 + 12);
    y = addSectionHeading(doc, 'Signatures and Acknowledgement', y);
    doc.font('Helvetica').fontSize(9).fillColor('#333333')
      .text(acknowledgement, PAGE.margin, y, { width: LAYOUT.contentWidth });
    y += acknowledgementHeight + 12;

    // Keep both signature blocks together, after all agreement clauses.
    y = addPageIfNeeded(doc, y, 41.25 + 125 + 12);
    y = drawSignatureBlock(doc, {
      y,
      tenantSignature,
      managerSignature,
      tenantName: tenantName || snapshot.tenant_name,
      managerName,
      tenantSignedAt,
      managerSignedAt,
    });

    // Match the unsigned footer and QR archive margins/sizing. Keep the
    // archive together on one page as required by the original CSS.
    y += 33.75;
    doc.moveTo(PAGE.margin, y).lineTo(PAGE.width - PAGE.margin, y)
      .strokeColor('#cccccc').lineWidth(0.75).stroke();
    y += 9;
    doc.font('Helvetica').fontSize(8.25).fillColor('#666666')
      .text('Riiroow Apartments Management — Residential Lease Agreement',
        PAGE.margin, y, {
          width: LAYOUT.contentWidth,
          align: 'center',
          lineBreak: false,
        });
    y += 32.5; // footer line box + QR section margin-top
    const archiveHeight = 13.5 + 18.75 + 23.625 + 9 + 8 + 127.5 + 12;
    y = addPageIfNeeded(doc, y, archiveHeight);
    doc.moveTo(PAGE.margin, y).lineTo(PAGE.width - PAGE.margin, y)
      .strokeColor('#cccccc').lineWidth(0.75).stroke();
    y += 13.5;
    doc.font('Helvetica-Bold').fontSize(12.75).fillColor('#222222')
      .text('Lease Document Archive', PAGE.margin, y, {
        width: LAYOUT.contentWidth,
        align: 'center',
        lineBreak: false,
      });
    y += 28;
    doc.font('Helvetica').fontSize(8.25).fillColor('#555555')
      .text('Scan this code to view scanned documents attached to this specific lease.',
        PAGE.margin + 10, y, {
          width: LAYOUT.contentWidth - 20,
          align: 'center',
        });
    y += 23;
    doc.font('Helvetica').fontSize(8.25).fillColor('#555555')
      .text('Anyone with this QR code or link can access these documents until management revokes or regenerates the link.',
        PAGE.margin + 10, y, {
          width: LAYOUT.contentWidth - 20,
          align: 'center',
        });
    y += 24;
    if (qrBuffer) {
      doc.image(qrBuffer, (PAGE.width - 127.5) / 2, y, {
        fit: [127.5, 127.5],
        align: 'center',
        valign: 'center',
      });
    }

    const range = doc.bufferedPageRange();
    for (let index = range.start; index < range.start + range.count; index += 1) {
      doc.switchToPage(index);
      doc.font('Helvetica').fontSize(8).fillColor('#777777')
        .text('Page ' + (index + 1) + ' of ' + range.count,
          PAGE.margin, 775, {
            width: LAYOUT.contentWidth,
            align: 'right',
            lineBreak: false,
          });
    }
    doc.end();
  } catch (error) {
    reject(error);
  }
});
 + Number(snapshot.monthly_rent || 0).toFixed(2)],
      ['Security Deposit', '$' + Number(snapshot.security_deposit || 0).toFixed(2)],
    ], y);

    y = addSectionHeading(doc, 'Additional Notes', y);
    const notesHeight = 72.5; // 70px min-height + 2px border + 24px padding
    y = addPageIfNeeded(doc, y, notesHeight + 41.25 + LAYOUT.signatureHeight + 50);
    doc.rect(PAGE.margin, y, LAYOUT.contentWidth, notesHeight)
      .lineWidth(0.75).strokeColor('#cccccc').stroke();
    doc.font('Helvetica').fontSize(9.75).fillColor('#222222')
      .text(String(getLeaseAdditionalNotes(snapshot) || 'No additional notes.'), PAGE.margin + 9,
        y + 9, {
          width: LAYOUT.contentWidth - 18,
          height: notesHeight - 18,
          lineBreak: true,
        });
    y += notesHeight;

    const firstClause = LEASE_AGREEMENT_CLAUSES[0];
    const firstClauseTitleHeight = doc.font('Helvetica-Bold').fontSize(9.5)
      .heightOfString(firstClause.title, { width: LAYOUT.contentWidth });
    const firstClauseBodyHeight = doc.font('Helvetica').fontSize(9.5)
      .heightOfString(firstClause.body, { width: LAYOUT.contentWidth, lineGap: 1.5 });
    const agreementHeadingHeight = 18.75 + 23.625 + 9.75;
    y = addPageIfNeeded(
      doc,
      y,
      agreementHeadingHeight + firstClauseTitleHeight + firstClauseBodyHeight + 12,
    );
    y = addSectionHeading(doc, '4. Agreement Clauses', y);
    const agreementClauses = Array.isArray(snapshot.agreement_clauses) && snapshot.agreement_clauses.length ? snapshot.agreement_clauses : LEASE_AGREEMENT_CLAUSES;
    for (const clause of agreementClauses) {
      const titleHeight = doc.font('Helvetica-Bold').fontSize(9.5)
        .heightOfString(clause.title, { width: LAYOUT.contentWidth });
      const bodyHeight = doc.font('Helvetica').fontSize(9.5)
        .heightOfString(clause.body, { width: LAYOUT.contentWidth, lineGap: 1.5 });
      y = addPageIfNeeded(doc, y, titleHeight + bodyHeight + 12);
      doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#222222')
        .text(clause.title, PAGE.margin, y, {
          width: LAYOUT.contentWidth,
        });
      y += titleHeight + 2;
      doc.font('Helvetica').fontSize(9.5).fillColor('#222222')
        .text(clause.body, PAGE.margin, y, {
          width: LAYOUT.contentWidth,
          lineGap: 1.5,
        });
      y += bodyHeight + 9;
    }

    // Keep the acknowledgement heading, text, and both signature boxes together.
    const acknowledgement = 'The parties confirm that they have read, understood and agreed to the terms and conditions of this lease agreement.';
    const acknowledgementHeight = doc.font('Helvetica').fontSize(9).heightOfString(
      acknowledgement,
      { width: LAYOUT.contentWidth },
    );
    y = addPageIfNeeded(doc, y, 52.125 + acknowledgementHeight + 12 + 41.25 + 125 + 12);
    y = addSectionHeading(doc, 'Signatures and Acknowledgement', y);
    doc.font('Helvetica').fontSize(9).fillColor('#333333')
      .text(acknowledgement, PAGE.margin, y, { width: LAYOUT.contentWidth });
    y += acknowledgementHeight + 12;

    // Keep both signature blocks together, after all agreement clauses.
    y = addPageIfNeeded(doc, y, 41.25 + 125 + 12);
    y = drawSignatureBlock(doc, {
      y,
      tenantSignature,
      managerSignature,
      tenantName: tenantName || snapshot.tenant_name,
      managerName,
      tenantSignedAt,
      managerSignedAt,
    });

    // Match the unsigned footer and QR archive margins/sizing. Keep the
    // archive together on one page as required by the original CSS.
    y += 33.75;
    doc.moveTo(PAGE.margin, y).lineTo(PAGE.width - PAGE.margin, y)
      .strokeColor('#cccccc').lineWidth(0.75).stroke();
    y += 9;
    doc.font('Helvetica').fontSize(8.25).fillColor('#666666')
      .text('Riiroow Apartments Management — Residential Lease Agreement',
        PAGE.margin, y, {
          width: LAYOUT.contentWidth,
          align: 'center',
          lineBreak: false,
        });
    y += 32.5; // footer line box + QR section margin-top
    const archiveHeight = 13.5 + 18.75 + 23.625 + 9 + 8 + 127.5 + 12;
    y = addPageIfNeeded(doc, y, archiveHeight);
    doc.moveTo(PAGE.margin, y).lineTo(PAGE.width - PAGE.margin, y)
      .strokeColor('#cccccc').lineWidth(0.75).stroke();
    y += 13.5;
    doc.font('Helvetica-Bold').fontSize(12.75).fillColor('#222222')
      .text('Lease Document Archive', PAGE.margin, y, {
        width: LAYOUT.contentWidth,
        align: 'center',
        lineBreak: false,
      });
    y += 28;
    doc.font('Helvetica').fontSize(8.25).fillColor('#555555')
      .text('Scan this code to view scanned documents attached to this specific lease.',
        PAGE.margin + 10, y, {
          width: LAYOUT.contentWidth - 20,
          align: 'center',
        });
    y += 23;
    doc.font('Helvetica').fontSize(8.25).fillColor('#555555')
      .text('Anyone with this QR code or link can access these documents until management revokes or regenerates the link.',
        PAGE.margin + 10, y, {
          width: LAYOUT.contentWidth - 20,
          align: 'center',
        });
    y += 24;
    if (qrBuffer) {
      doc.image(qrBuffer, (PAGE.width - 127.5) / 2, y, {
        fit: [127.5, 127.5],
        align: 'center',
        valign: 'center',
      });
    }

    const range = doc.bufferedPageRange();
    for (let index = range.start; index < range.start + range.count; index += 1) {
      doc.switchToPage(index);
      doc.font('Helvetica').fontSize(8).fillColor('#777777')
        .text('Page ' + (index + 1) + ' of ' + range.count,
          PAGE.margin, 775, {
            width: LAYOUT.contentWidth,
            align: 'right',
            lineBreak: false,
          });
    }
    doc.end();
  } catch (error) {
    reject(error);
  }
});
 + Number(snapshot.monthly_rent || 0).toFixed(2)],
      [documentText(snapshot, 'deposit'), '

    y = addSectionHeading(doc, documentText(snapshot, 'notes'), y);
    const notesHeight = 72.5; // 70px min-height + 2px border + 24px padding
    y = addPageIfNeeded(doc, y, notesHeight + 41.25 + LAYOUT.signatureHeight + 50);
    doc.rect(PAGE.margin, y, LAYOUT.contentWidth, notesHeight)
      .lineWidth(0.75).strokeColor('#cccccc').stroke();
    doc.font('Helvetica').fontSize(9.75).fillColor('#222222')
      .text(String(getLeaseAdditionalNotes(snapshot) || documentText(snapshot, 'noNotes')), PAGE.margin + 9,
        y + 9, {
          width: LAYOUT.contentWidth - 18,
          height: notesHeight - 18,
          lineBreak: true,
        });
    y += notesHeight;

    const firstClause = LEASE_AGREEMENT_CLAUSES[0];
    const firstClauseTitleHeight = doc.font('Helvetica-Bold').fontSize(9.5)
      .heightOfString(firstClause.title, { width: LAYOUT.contentWidth });
    const firstClauseBodyHeight = doc.font('Helvetica').fontSize(9.5)
      .heightOfString(firstClause.body, { width: LAYOUT.contentWidth, lineGap: 1.5 });
    const agreementHeadingHeight = 18.75 + 23.625 + 9.75;
    y = addPageIfNeeded(
      doc,
      y,
      agreementHeadingHeight + firstClauseTitleHeight + firstClauseBodyHeight + 12,
    );
    y = addSectionHeading(doc, documentText(snapshot, 'clauses'), y);
    const agreementClauses = Array.isArray(snapshot.agreement_clauses) && snapshot.agreement_clauses.length ? snapshot.agreement_clauses : LEASE_AGREEMENT_CLAUSES;
    for (const clause of agreementClauses) {
      const titleHeight = doc.font('Helvetica-Bold').fontSize(9.5)
        .heightOfString(clause.title, { width: LAYOUT.contentWidth });
      const bodyHeight = doc.font('Helvetica').fontSize(9.5)
        .heightOfString(clause.body, { width: LAYOUT.contentWidth, lineGap: 1.5 });
      y = addPageIfNeeded(doc, y, titleHeight + bodyHeight + 12);
      doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#222222')
        .text(clause.title, PAGE.margin, y, {
          width: LAYOUT.contentWidth,
        });
      y += titleHeight + 2;
      doc.font('Helvetica').fontSize(9.5).fillColor('#222222')
        .text(clause.body, PAGE.margin, y, {
          width: LAYOUT.contentWidth,
          lineGap: 1.5,
        });
      y += bodyHeight + 9;
    }

    // Keep the acknowledgement heading, text, and both signature boxes together.
    const acknowledgement = documentText(snapshot, 'acknowledgment');
    const acknowledgementHeight = doc.font('Helvetica').fontSize(9).heightOfString(
      acknowledgement,
      { width: LAYOUT.contentWidth },
    );
    y = addPageIfNeeded(doc, y, 52.125 + acknowledgementHeight + 12 + 41.25 + 125 + 12);
    y = addSectionHeading(doc, documentText(snapshot, 'signatures'), y);
    doc.font('Helvetica').fontSize(9).fillColor('#333333')
      .text(acknowledgement, PAGE.margin, y, { width: LAYOUT.contentWidth });
    y += acknowledgementHeight + 12;

    // Keep both signature blocks together, after all agreement clauses.
    y = addPageIfNeeded(doc, y, 41.25 + 125 + 12);
    y = drawSignatureBlock(doc, {
      y,
      tenantSignature,
      managerSignature,
      tenantName: tenantName || snapshot.tenant_name,
      managerName,
      tenantSignedAt,
      managerSignedAt,
      snapshot,
    });

    // Match the unsigned footer and QR archive margins/sizing. Keep the
    // archive together on one page as required by the original CSS.
    y += 33.75;
    doc.moveTo(PAGE.margin, y).lineTo(PAGE.width - PAGE.margin, y)
      .strokeColor('#cccccc').lineWidth(0.75).stroke();
    y += 9;
    doc.font('Helvetica').fontSize(8.25).fillColor('#666666')
      .text(documentText(snapshot, 'footer'),
        PAGE.margin, y, {
          width: LAYOUT.contentWidth,
          align: 'center',
          lineBreak: false,
        });
    y += 32.5; // footer line box + QR section margin-top
    const archiveHeight = 13.5 + 18.75 + 23.625 + 9 + 8 + 127.5 + 12;
    y = addPageIfNeeded(doc, y, archiveHeight);
    doc.moveTo(PAGE.margin, y).lineTo(PAGE.width - PAGE.margin, y)
      .strokeColor('#cccccc').lineWidth(0.75).stroke();
    y += 13.5;
    doc.font('Helvetica-Bold').fontSize(12.75).fillColor('#222222')
      .text(documentText(snapshot, 'archive'), PAGE.margin, y, {
        width: LAYOUT.contentWidth,
        align: 'center',
        lineBreak: false,
      });
    y += 28;
    doc.font('Helvetica').fontSize(8.25).fillColor('#555555')
      .text(documentText(snapshot, 'scan'),
        PAGE.margin + 10, y, {
          width: LAYOUT.contentWidth - 20,
          align: 'center',
        });
    y += 23;
    doc.font('Helvetica').fontSize(8.25).fillColor('#555555')
      .text(documentText(snapshot, 'access'),
        PAGE.margin + 10, y, {
          width: LAYOUT.contentWidth - 20,
          align: 'center',
        });
    y += 24;
    if (qrBuffer) {
      doc.image(qrBuffer, (PAGE.width - 127.5) / 2, y, {
        fit: [127.5, 127.5],
        align: 'center',
        valign: 'center',
      });
    }

    const range = doc.bufferedPageRange();
    for (let index = range.start; index < range.start + range.count; index += 1) {
      doc.switchToPage(index);
      doc.font('Helvetica').fontSize(8).fillColor('#777777')
        .text('Page ' + (index + 1) + ' of ' + range.count,
          PAGE.margin, 775, {
            width: LAYOUT.contentWidth,
            align: 'right',
            lineBreak: false,
          });
    }
    doc.end();
  } catch (error) {
    reject(error);
  }
});
 + Number(snapshot.monthly_rent || 0).toFixed(2)],
      ['Security Deposit', '$' + Number(snapshot.security_deposit || 0).toFixed(2)],
    ], y);

    y = addSectionHeading(doc, 'Additional Notes', y);
    const notesHeight = 72.5; // 70px min-height + 2px border + 24px padding
    y = addPageIfNeeded(doc, y, notesHeight + 41.25 + LAYOUT.signatureHeight + 50);
    doc.rect(PAGE.margin, y, LAYOUT.contentWidth, notesHeight)
      .lineWidth(0.75).strokeColor('#cccccc').stroke();
    doc.font('Helvetica').fontSize(9.75).fillColor('#222222')
      .text(String(getLeaseAdditionalNotes(snapshot) || 'No additional notes.'), PAGE.margin + 9,
        y + 9, {
          width: LAYOUT.contentWidth - 18,
          height: notesHeight - 18,
          lineBreak: true,
        });
    y += notesHeight;

    const firstClause = LEASE_AGREEMENT_CLAUSES[0];
    const firstClauseTitleHeight = doc.font('Helvetica-Bold').fontSize(9.5)
      .heightOfString(firstClause.title, { width: LAYOUT.contentWidth });
    const firstClauseBodyHeight = doc.font('Helvetica').fontSize(9.5)
      .heightOfString(firstClause.body, { width: LAYOUT.contentWidth, lineGap: 1.5 });
    const agreementHeadingHeight = 18.75 + 23.625 + 9.75;
    y = addPageIfNeeded(
      doc,
      y,
      agreementHeadingHeight + firstClauseTitleHeight + firstClauseBodyHeight + 12,
    );
    y = addSectionHeading(doc, '4. Agreement Clauses', y);
    const agreementClauses = Array.isArray(snapshot.agreement_clauses) && snapshot.agreement_clauses.length ? snapshot.agreement_clauses : LEASE_AGREEMENT_CLAUSES;
    for (const clause of agreementClauses) {
      const titleHeight = doc.font('Helvetica-Bold').fontSize(9.5)
        .heightOfString(clause.title, { width: LAYOUT.contentWidth });
      const bodyHeight = doc.font('Helvetica').fontSize(9.5)
        .heightOfString(clause.body, { width: LAYOUT.contentWidth, lineGap: 1.5 });
      y = addPageIfNeeded(doc, y, titleHeight + bodyHeight + 12);
      doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#222222')
        .text(clause.title, PAGE.margin, y, {
          width: LAYOUT.contentWidth,
        });
      y += titleHeight + 2;
      doc.font('Helvetica').fontSize(9.5).fillColor('#222222')
        .text(clause.body, PAGE.margin, y, {
          width: LAYOUT.contentWidth,
          lineGap: 1.5,
        });
      y += bodyHeight + 9;
    }

    // Keep the acknowledgement heading, text, and both signature boxes together.
    const acknowledgement = 'The parties confirm that they have read, understood and agreed to the terms and conditions of this lease agreement.';
    const acknowledgementHeight = doc.font('Helvetica').fontSize(9).heightOfString(
      acknowledgement,
      { width: LAYOUT.contentWidth },
    );
    y = addPageIfNeeded(doc, y, 52.125 + acknowledgementHeight + 12 + 41.25 + 125 + 12);
    y = addSectionHeading(doc, 'Signatures and Acknowledgement', y);
    doc.font('Helvetica').fontSize(9).fillColor('#333333')
      .text(acknowledgement, PAGE.margin, y, { width: LAYOUT.contentWidth });
    y += acknowledgementHeight + 12;

    // Keep both signature blocks together, after all agreement clauses.
    y = addPageIfNeeded(doc, y, 41.25 + 125 + 12);
    y = drawSignatureBlock(doc, {
      y,
      tenantSignature,
      managerSignature,
      tenantName: tenantName || snapshot.tenant_name,
      managerName,
      tenantSignedAt,
      managerSignedAt,
    });

    // Match the unsigned footer and QR archive margins/sizing. Keep the
    // archive together on one page as required by the original CSS.
    y += 33.75;
    doc.moveTo(PAGE.margin, y).lineTo(PAGE.width - PAGE.margin, y)
      .strokeColor('#cccccc').lineWidth(0.75).stroke();
    y += 9;
    doc.font('Helvetica').fontSize(8.25).fillColor('#666666')
      .text('Riiroow Apartments Management — Residential Lease Agreement',
        PAGE.margin, y, {
          width: LAYOUT.contentWidth,
          align: 'center',
          lineBreak: false,
        });
    y += 32.5; // footer line box + QR section margin-top
    const archiveHeight = 13.5 + 18.75 + 23.625 + 9 + 8 + 127.5 + 12;
    y = addPageIfNeeded(doc, y, archiveHeight);
    doc.moveTo(PAGE.margin, y).lineTo(PAGE.width - PAGE.margin, y)
      .strokeColor('#cccccc').lineWidth(0.75).stroke();
    y += 13.5;
    doc.font('Helvetica-Bold').fontSize(12.75).fillColor('#222222')
      .text('Lease Document Archive', PAGE.margin, y, {
        width: LAYOUT.contentWidth,
        align: 'center',
        lineBreak: false,
      });
    y += 28;
    doc.font('Helvetica').fontSize(8.25).fillColor('#555555')
      .text('Scan this code to view scanned documents attached to this specific lease.',
        PAGE.margin + 10, y, {
          width: LAYOUT.contentWidth - 20,
          align: 'center',
        });
    y += 23;
    doc.font('Helvetica').fontSize(8.25).fillColor('#555555')
      .text('Anyone with this QR code or link can access these documents until management revokes or regenerates the link.',
        PAGE.margin + 10, y, {
          width: LAYOUT.contentWidth - 20,
          align: 'center',
        });
    y += 24;
    if (qrBuffer) {
      doc.image(qrBuffer, (PAGE.width - 127.5) / 2, y, {
        fit: [127.5, 127.5],
        align: 'center',
        valign: 'center',
      });
    }

    const range = doc.bufferedPageRange();
    for (let index = range.start; index < range.start + range.count; index += 1) {
      doc.switchToPage(index);
      doc.font('Helvetica').fontSize(8).fillColor('#777777')
        .text('Page ' + (index + 1) + ' of ' + range.count,
          PAGE.margin, 775, {
            width: LAYOUT.contentWidth,
            align: 'right',
            lineBreak: false,
          });
    }
    doc.end();
  } catch (error) {
    reject(error);
  }
});
 + Number(snapshot.security_deposit || 0).toFixed(2)],
    ], y);

    y = addSectionHeading(doc, 'Additional Notes', y);
    const notesHeight = 72.5; // 70px min-height + 2px border + 24px padding
    y = addPageIfNeeded(doc, y, notesHeight + 41.25 + LAYOUT.signatureHeight + 50);
    doc.rect(PAGE.margin, y, LAYOUT.contentWidth, notesHeight)
      .lineWidth(0.75).strokeColor('#cccccc').stroke();
    doc.font('Helvetica').fontSize(9.75).fillColor('#222222')
      .text(String(getLeaseAdditionalNotes(snapshot) || 'No additional notes.'), PAGE.margin + 9,
        y + 9, {
          width: LAYOUT.contentWidth - 18,
          height: notesHeight - 18,
          lineBreak: true,
        });
    y += notesHeight;

    const firstClause = LEASE_AGREEMENT_CLAUSES[0];
    const firstClauseTitleHeight = doc.font('Helvetica-Bold').fontSize(9.5)
      .heightOfString(firstClause.title, { width: LAYOUT.contentWidth });
    const firstClauseBodyHeight = doc.font('Helvetica').fontSize(9.5)
      .heightOfString(firstClause.body, { width: LAYOUT.contentWidth, lineGap: 1.5 });
    const agreementHeadingHeight = 18.75 + 23.625 + 9.75;
    y = addPageIfNeeded(
      doc,
      y,
      agreementHeadingHeight + firstClauseTitleHeight + firstClauseBodyHeight + 12,
    );
    y = addSectionHeading(doc, '4. Agreement Clauses', y);
    const agreementClauses = Array.isArray(snapshot.agreement_clauses) && snapshot.agreement_clauses.length ? snapshot.agreement_clauses : LEASE_AGREEMENT_CLAUSES;
    for (const clause of agreementClauses) {
      const titleHeight = doc.font('Helvetica-Bold').fontSize(9.5)
        .heightOfString(clause.title, { width: LAYOUT.contentWidth });
      const bodyHeight = doc.font('Helvetica').fontSize(9.5)
        .heightOfString(clause.body, { width: LAYOUT.contentWidth, lineGap: 1.5 });
      y = addPageIfNeeded(doc, y, titleHeight + bodyHeight + 12);
      doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#222222')
        .text(clause.title, PAGE.margin, y, {
          width: LAYOUT.contentWidth,
        });
      y += titleHeight + 2;
      doc.font('Helvetica').fontSize(9.5).fillColor('#222222')
        .text(clause.body, PAGE.margin, y, {
          width: LAYOUT.contentWidth,
          lineGap: 1.5,
        });
      y += bodyHeight + 9;
    }

    // Keep the acknowledgement heading, text, and both signature boxes together.
    const acknowledgement = 'The parties confirm that they have read, understood and agreed to the terms and conditions of this lease agreement.';
    const acknowledgementHeight = doc.font('Helvetica').fontSize(9).heightOfString(
      acknowledgement,
      { width: LAYOUT.contentWidth },
    );
    y = addPageIfNeeded(doc, y, 52.125 + acknowledgementHeight + 12 + 41.25 + 125 + 12);
    y = addSectionHeading(doc, 'Signatures and Acknowledgement', y);
    doc.font('Helvetica').fontSize(9).fillColor('#333333')
      .text(acknowledgement, PAGE.margin, y, { width: LAYOUT.contentWidth });
    y += acknowledgementHeight + 12;

    // Keep both signature blocks together, after all agreement clauses.
    y = addPageIfNeeded(doc, y, 41.25 + 125 + 12);
    y = drawSignatureBlock(doc, {
      y,
      tenantSignature,
      managerSignature,
      tenantName: tenantName || snapshot.tenant_name,
      managerName,
      tenantSignedAt,
      managerSignedAt,
    });

    // Match the unsigned footer and QR archive margins/sizing. Keep the
    // archive together on one page as required by the original CSS.
    y += 33.75;
    doc.moveTo(PAGE.margin, y).lineTo(PAGE.width - PAGE.margin, y)
      .strokeColor('#cccccc').lineWidth(0.75).stroke();
    y += 9;
    doc.font('Helvetica').fontSize(8.25).fillColor('#666666')
      .text('Riiroow Apartments Management — Residential Lease Agreement',
        PAGE.margin, y, {
          width: LAYOUT.contentWidth,
          align: 'center',
          lineBreak: false,
        });
    y += 32.5; // footer line box + QR section margin-top
    const archiveHeight = 13.5 + 18.75 + 23.625 + 9 + 8 + 127.5 + 12;
    y = addPageIfNeeded(doc, y, archiveHeight);
    doc.moveTo(PAGE.margin, y).lineTo(PAGE.width - PAGE.margin, y)
      .strokeColor('#cccccc').lineWidth(0.75).stroke();
    y += 13.5;
    doc.font('Helvetica-Bold').fontSize(12.75).fillColor('#222222')
      .text('Lease Document Archive', PAGE.margin, y, {
        width: LAYOUT.contentWidth,
        align: 'center',
        lineBreak: false,
      });
    y += 28;
    doc.font('Helvetica').fontSize(8.25).fillColor('#555555')
      .text('Scan this code to view scanned documents attached to this specific lease.',
        PAGE.margin + 10, y, {
          width: LAYOUT.contentWidth - 20,
          align: 'center',
        });
    y += 23;
    doc.font('Helvetica').fontSize(8.25).fillColor('#555555')
      .text('Anyone with this QR code or link can access these documents until management revokes or regenerates the link.',
        PAGE.margin + 10, y, {
          width: LAYOUT.contentWidth - 20,
          align: 'center',
        });
    y += 24;
    if (qrBuffer) {
      doc.image(qrBuffer, (PAGE.width - 127.5) / 2, y, {
        fit: [127.5, 127.5],
        align: 'center',
        valign: 'center',
      });
    }

    const range = doc.bufferedPageRange();
    for (let index = range.start; index < range.start + range.count; index += 1) {
      doc.switchToPage(index);
      doc.font('Helvetica').fontSize(8).fillColor('#777777')
        .text('Page ' + (index + 1) + ' of ' + range.count,
          PAGE.margin, 775, {
            width: LAYOUT.contentWidth,
            align: 'right',
            lineBreak: false,
          });
    }
    doc.end();
  } catch (error) {
    reject(error);
  }
});
 + Number(snapshot.monthly_rent || 0).toFixed(2)],
      ['Security Deposit', '$' + Number(snapshot.security_deposit || 0).toFixed(2)],
    ], y);

    y = addSectionHeading(doc, 'Additional Notes', y);
    const notesHeight = 72.5; // 70px min-height + 2px border + 24px padding
    y = addPageIfNeeded(doc, y, notesHeight + 41.25 + LAYOUT.signatureHeight + 50);
    doc.rect(PAGE.margin, y, LAYOUT.contentWidth, notesHeight)
      .lineWidth(0.75).strokeColor('#cccccc').stroke();
    doc.font('Helvetica').fontSize(9.75).fillColor('#222222')
      .text(String(getLeaseAdditionalNotes(snapshot) || 'No additional notes.'), PAGE.margin + 9,
        y + 9, {
          width: LAYOUT.contentWidth - 18,
          height: notesHeight - 18,
          lineBreak: true,
        });
    y += notesHeight;

    const firstClause = LEASE_AGREEMENT_CLAUSES[0];
    const firstClauseTitleHeight = doc.font('Helvetica-Bold').fontSize(9.5)
      .heightOfString(firstClause.title, { width: LAYOUT.contentWidth });
    const firstClauseBodyHeight = doc.font('Helvetica').fontSize(9.5)
      .heightOfString(firstClause.body, { width: LAYOUT.contentWidth, lineGap: 1.5 });
    const agreementHeadingHeight = 18.75 + 23.625 + 9.75;
    y = addPageIfNeeded(
      doc,
      y,
      agreementHeadingHeight + firstClauseTitleHeight + firstClauseBodyHeight + 12,
    );
    y = addSectionHeading(doc, '4. Agreement Clauses', y);
    const agreementClauses = Array.isArray(snapshot.agreement_clauses) && snapshot.agreement_clauses.length ? snapshot.agreement_clauses : LEASE_AGREEMENT_CLAUSES;
    for (const clause of agreementClauses) {
      const titleHeight = doc.font('Helvetica-Bold').fontSize(9.5)
        .heightOfString(clause.title, { width: LAYOUT.contentWidth });
      const bodyHeight = doc.font('Helvetica').fontSize(9.5)
        .heightOfString(clause.body, { width: LAYOUT.contentWidth, lineGap: 1.5 });
      y = addPageIfNeeded(doc, y, titleHeight + bodyHeight + 12);
      doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#222222')
        .text(clause.title, PAGE.margin, y, {
          width: LAYOUT.contentWidth,
        });
      y += titleHeight + 2;
      doc.font('Helvetica').fontSize(9.5).fillColor('#222222')
        .text(clause.body, PAGE.margin, y, {
          width: LAYOUT.contentWidth,
          lineGap: 1.5,
        });
      y += bodyHeight + 9;
    }

    // Keep the acknowledgement heading, text, and both signature boxes together.
    const acknowledgement = 'The parties confirm that they have read, understood and agreed to the terms and conditions of this lease agreement.';
    const acknowledgementHeight = doc.font('Helvetica').fontSize(9).heightOfString(
      acknowledgement,
      { width: LAYOUT.contentWidth },
    );
    y = addPageIfNeeded(doc, y, 52.125 + acknowledgementHeight + 12 + 41.25 + 125 + 12);
    y = addSectionHeading(doc, 'Signatures and Acknowledgement', y);
    doc.font('Helvetica').fontSize(9).fillColor('#333333')
      .text(acknowledgement, PAGE.margin, y, { width: LAYOUT.contentWidth });
    y += acknowledgementHeight + 12;

    // Keep both signature blocks together, after all agreement clauses.
    y = addPageIfNeeded(doc, y, 41.25 + 125 + 12);
    y = drawSignatureBlock(doc, {
      y,
      tenantSignature,
      managerSignature,
      tenantName: tenantName || snapshot.tenant_name,
      managerName,
      tenantSignedAt,
      managerSignedAt,
    });

    // Match the unsigned footer and QR archive margins/sizing. Keep the
    // archive together on one page as required by the original CSS.
    y += 33.75;
    doc.moveTo(PAGE.margin, y).lineTo(PAGE.width - PAGE.margin, y)
      .strokeColor('#cccccc').lineWidth(0.75).stroke();
    y += 9;
    doc.font('Helvetica').fontSize(8.25).fillColor('#666666')
      .text('Riiroow Apartments Management — Residential Lease Agreement',
        PAGE.margin, y, {
          width: LAYOUT.contentWidth,
          align: 'center',
          lineBreak: false,
        });
    y += 32.5; // footer line box + QR section margin-top
    const archiveHeight = 13.5 + 18.75 + 23.625 + 9 + 8 + 127.5 + 12;
    y = addPageIfNeeded(doc, y, archiveHeight);
    doc.moveTo(PAGE.margin, y).lineTo(PAGE.width - PAGE.margin, y)
      .strokeColor('#cccccc').lineWidth(0.75).stroke();
    y += 13.5;
    doc.font('Helvetica-Bold').fontSize(12.75).fillColor('#222222')
      .text('Lease Document Archive', PAGE.margin, y, {
        width: LAYOUT.contentWidth,
        align: 'center',
        lineBreak: false,
      });
    y += 28;
    doc.font('Helvetica').fontSize(8.25).fillColor('#555555')
      .text('Scan this code to view scanned documents attached to this specific lease.',
        PAGE.margin + 10, y, {
          width: LAYOUT.contentWidth - 20,
          align: 'center',
        });
    y += 23;
    doc.font('Helvetica').fontSize(8.25).fillColor('#555555')
      .text('Anyone with this QR code or link can access these documents until management revokes or regenerates the link.',
        PAGE.margin + 10, y, {
          width: LAYOUT.contentWidth - 20,
          align: 'center',
        });
    y += 24;
    if (qrBuffer) {
      doc.image(qrBuffer, (PAGE.width - 127.5) / 2, y, {
        fit: [127.5, 127.5],
        align: 'center',
        valign: 'center',
      });
    }

    const range = doc.bufferedPageRange();
    for (let index = range.start; index < range.start + range.count; index += 1) {
      doc.switchToPage(index);
      doc.font('Helvetica').fontSize(8).fillColor('#777777')
        .text('Page ' + (index + 1) + ' of ' + range.count,
          PAGE.margin, 775, {
            width: LAYOUT.contentWidth,
            align: 'right',
            lineBreak: false,
          });
    }
    doc.end();
  } catch (error) {
    reject(error);
  }
});
 + Number(snapshot.security_deposit || 0).toFixed(2)],
    ], y);

    y = addSectionHeading(doc, documentText(snapshot, 'notes'), y);
    const notesHeight = 72.5; // 70px min-height + 2px border + 24px padding
    y = addPageIfNeeded(doc, y, notesHeight + 41.25 + LAYOUT.signatureHeight + 50);
    doc.rect(PAGE.margin, y, LAYOUT.contentWidth, notesHeight)
      .lineWidth(0.75).strokeColor('#cccccc').stroke();
    doc.font('Helvetica').fontSize(9.75).fillColor('#222222')
      .text(String(getLeaseAdditionalNotes(snapshot) || documentText(snapshot, 'noNotes')), PAGE.margin + 9,
        y + 9, {
          width: LAYOUT.contentWidth - 18,
          height: notesHeight - 18,
          lineBreak: true,
        });
    y += notesHeight;

    const firstClause = LEASE_AGREEMENT_CLAUSES[0];
    const firstClauseTitleHeight = doc.font('Helvetica-Bold').fontSize(9.5)
      .heightOfString(firstClause.title, { width: LAYOUT.contentWidth });
    const firstClauseBodyHeight = doc.font('Helvetica').fontSize(9.5)
      .heightOfString(firstClause.body, { width: LAYOUT.contentWidth, lineGap: 1.5 });
    const agreementHeadingHeight = 18.75 + 23.625 + 9.75;
    y = addPageIfNeeded(
      doc,
      y,
      agreementHeadingHeight + firstClauseTitleHeight + firstClauseBodyHeight + 12,
    );
    y = addSectionHeading(doc, documentText(snapshot, 'clauses'), y);
    const agreementClauses = Array.isArray(snapshot.agreement_clauses) && snapshot.agreement_clauses.length ? snapshot.agreement_clauses : LEASE_AGREEMENT_CLAUSES;
    for (const clause of agreementClauses) {
      const titleHeight = doc.font('Helvetica-Bold').fontSize(9.5)
        .heightOfString(clause.title, { width: LAYOUT.contentWidth });
      const bodyHeight = doc.font('Helvetica').fontSize(9.5)
        .heightOfString(clause.body, { width: LAYOUT.contentWidth, lineGap: 1.5 });
      y = addPageIfNeeded(doc, y, titleHeight + bodyHeight + 12);
      doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#222222')
        .text(clause.title, PAGE.margin, y, {
          width: LAYOUT.contentWidth,
        });
      y += titleHeight + 2;
      doc.font('Helvetica').fontSize(9.5).fillColor('#222222')
        .text(clause.body, PAGE.margin, y, {
          width: LAYOUT.contentWidth,
          lineGap: 1.5,
        });
      y += bodyHeight + 9;
    }

    // Keep the acknowledgement heading, text, and both signature boxes together.
    const acknowledgement = documentText(snapshot, 'acknowledgment');
    const acknowledgementHeight = doc.font('Helvetica').fontSize(9).heightOfString(
      acknowledgement,
      { width: LAYOUT.contentWidth },
    );
    y = addPageIfNeeded(doc, y, 52.125 + acknowledgementHeight + 12 + 41.25 + 125 + 12);
    y = addSectionHeading(doc, documentText(snapshot, 'signatures'), y);
    doc.font('Helvetica').fontSize(9).fillColor('#333333')
      .text(acknowledgement, PAGE.margin, y, { width: LAYOUT.contentWidth });
    y += acknowledgementHeight + 12;

    // Keep both signature blocks together, after all agreement clauses.
    y = addPageIfNeeded(doc, y, 41.25 + 125 + 12);
    y = drawSignatureBlock(doc, {
      y,
      tenantSignature,
      managerSignature,
      tenantName: tenantName || snapshot.tenant_name,
      managerName,
      tenantSignedAt,
      managerSignedAt,
      snapshot,
    });

    // Match the unsigned footer and QR archive margins/sizing. Keep the
    // archive together on one page as required by the original CSS.
    y += 33.75;
    doc.moveTo(PAGE.margin, y).lineTo(PAGE.width - PAGE.margin, y)
      .strokeColor('#cccccc').lineWidth(0.75).stroke();
    y += 9;
    doc.font('Helvetica').fontSize(8.25).fillColor('#666666')
      .text(documentText(snapshot, 'footer'),
        PAGE.margin, y, {
          width: LAYOUT.contentWidth,
          align: 'center',
          lineBreak: false,
        });
    y += 32.5; // footer line box + QR section margin-top
    const archiveHeight = 13.5 + 18.75 + 23.625 + 9 + 8 + 127.5 + 12;
    y = addPageIfNeeded(doc, y, archiveHeight);
    doc.moveTo(PAGE.margin, y).lineTo(PAGE.width - PAGE.margin, y)
      .strokeColor('#cccccc').lineWidth(0.75).stroke();
    y += 13.5;
    doc.font('Helvetica-Bold').fontSize(12.75).fillColor('#222222')
      .text(documentText(snapshot, 'archive'), PAGE.margin, y, {
        width: LAYOUT.contentWidth,
        align: 'center',
        lineBreak: false,
      });
    y += 28;
    doc.font('Helvetica').fontSize(8.25).fillColor('#555555')
      .text(documentText(snapshot, 'scan'),
        PAGE.margin + 10, y, {
          width: LAYOUT.contentWidth - 20,
          align: 'center',
        });
    y += 23;
    doc.font('Helvetica').fontSize(8.25).fillColor('#555555')
      .text(documentText(snapshot, 'access'),
        PAGE.margin + 10, y, {
          width: LAYOUT.contentWidth - 20,
          align: 'center',
        });
    y += 24;
    if (qrBuffer) {
      doc.image(qrBuffer, (PAGE.width - 127.5) / 2, y, {
        fit: [127.5, 127.5],
        align: 'center',
        valign: 'center',
      });
    }

    const range = doc.bufferedPageRange();
    for (let index = range.start; index < range.start + range.count; index += 1) {
      doc.switchToPage(index);
      doc.font('Helvetica').fontSize(8).fillColor('#777777')
        .text('Page ' + (index + 1) + ' of ' + range.count,
          PAGE.margin, 775, {
            width: LAYOUT.contentWidth,
            align: 'right',
            lineBreak: false,
          });
    }
    doc.end();
  } catch (error) {
    reject(error);
  }
});
 + Number(snapshot.monthly_rent || 0).toFixed(2)],
      ['Security Deposit', '$' + Number(snapshot.security_deposit || 0).toFixed(2)],
    ], y);

    y = addSectionHeading(doc, 'Additional Notes', y);
    const notesHeight = 72.5; // 70px min-height + 2px border + 24px padding
    y = addPageIfNeeded(doc, y, notesHeight + 41.25 + LAYOUT.signatureHeight + 50);
    doc.rect(PAGE.margin, y, LAYOUT.contentWidth, notesHeight)
      .lineWidth(0.75).strokeColor('#cccccc').stroke();
    doc.font('Helvetica').fontSize(9.75).fillColor('#222222')
      .text(String(getLeaseAdditionalNotes(snapshot) || 'No additional notes.'), PAGE.margin + 9,
        y + 9, {
          width: LAYOUT.contentWidth - 18,
          height: notesHeight - 18,
          lineBreak: true,
        });
    y += notesHeight;

    const firstClause = LEASE_AGREEMENT_CLAUSES[0];
    const firstClauseTitleHeight = doc.font('Helvetica-Bold').fontSize(9.5)
      .heightOfString(firstClause.title, { width: LAYOUT.contentWidth });
    const firstClauseBodyHeight = doc.font('Helvetica').fontSize(9.5)
      .heightOfString(firstClause.body, { width: LAYOUT.contentWidth, lineGap: 1.5 });
    const agreementHeadingHeight = 18.75 + 23.625 + 9.75;
    y = addPageIfNeeded(
      doc,
      y,
      agreementHeadingHeight + firstClauseTitleHeight + firstClauseBodyHeight + 12,
    );
    y = addSectionHeading(doc, '4. Agreement Clauses', y);
    const agreementClauses = Array.isArray(snapshot.agreement_clauses) && snapshot.agreement_clauses.length ? snapshot.agreement_clauses : LEASE_AGREEMENT_CLAUSES;
    for (const clause of agreementClauses) {
      const titleHeight = doc.font('Helvetica-Bold').fontSize(9.5)
        .heightOfString(clause.title, { width: LAYOUT.contentWidth });
      const bodyHeight = doc.font('Helvetica').fontSize(9.5)
        .heightOfString(clause.body, { width: LAYOUT.contentWidth, lineGap: 1.5 });
      y = addPageIfNeeded(doc, y, titleHeight + bodyHeight + 12);
      doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#222222')
        .text(clause.title, PAGE.margin, y, {
          width: LAYOUT.contentWidth,
        });
      y += titleHeight + 2;
      doc.font('Helvetica').fontSize(9.5).fillColor('#222222')
        .text(clause.body, PAGE.margin, y, {
          width: LAYOUT.contentWidth,
          lineGap: 1.5,
        });
      y += bodyHeight + 9;
    }

    // Keep the acknowledgement heading, text, and both signature boxes together.
    const acknowledgement = 'The parties confirm that they have read, understood and agreed to the terms and conditions of this lease agreement.';
    const acknowledgementHeight = doc.font('Helvetica').fontSize(9).heightOfString(
      acknowledgement,
      { width: LAYOUT.contentWidth },
    );
    y = addPageIfNeeded(doc, y, 52.125 + acknowledgementHeight + 12 + 41.25 + 125 + 12);
    y = addSectionHeading(doc, 'Signatures and Acknowledgement', y);
    doc.font('Helvetica').fontSize(9).fillColor('#333333')
      .text(acknowledgement, PAGE.margin, y, { width: LAYOUT.contentWidth });
    y += acknowledgementHeight + 12;

    // Keep both signature blocks together, after all agreement clauses.
    y = addPageIfNeeded(doc, y, 41.25 + 125 + 12);
    y = drawSignatureBlock(doc, {
      y,
      tenantSignature,
      managerSignature,
      tenantName: tenantName || snapshot.tenant_name,
      managerName,
      tenantSignedAt,
      managerSignedAt,
    });

    // Match the unsigned footer and QR archive margins/sizing. Keep the
    // archive together on one page as required by the original CSS.
    y += 33.75;
    doc.moveTo(PAGE.margin, y).lineTo(PAGE.width - PAGE.margin, y)
      .strokeColor('#cccccc').lineWidth(0.75).stroke();
    y += 9;
    doc.font('Helvetica').fontSize(8.25).fillColor('#666666')
      .text('Riiroow Apartments Management — Residential Lease Agreement',
        PAGE.margin, y, {
          width: LAYOUT.contentWidth,
          align: 'center',
          lineBreak: false,
        });
    y += 32.5; // footer line box + QR section margin-top
    const archiveHeight = 13.5 + 18.75 + 23.625 + 9 + 8 + 127.5 + 12;
    y = addPageIfNeeded(doc, y, archiveHeight);
    doc.moveTo(PAGE.margin, y).lineTo(PAGE.width - PAGE.margin, y)
      .strokeColor('#cccccc').lineWidth(0.75).stroke();
    y += 13.5;
    doc.font('Helvetica-Bold').fontSize(12.75).fillColor('#222222')
      .text('Lease Document Archive', PAGE.margin, y, {
        width: LAYOUT.contentWidth,
        align: 'center',
        lineBreak: false,
      });
    y += 28;
    doc.font('Helvetica').fontSize(8.25).fillColor('#555555')
      .text('Scan this code to view scanned documents attached to this specific lease.',
        PAGE.margin + 10, y, {
          width: LAYOUT.contentWidth - 20,
          align: 'center',
        });
    y += 23;
    doc.font('Helvetica').fontSize(8.25).fillColor('#555555')
      .text('Anyone with this QR code or link can access these documents until management revokes or regenerates the link.',
        PAGE.margin + 10, y, {
          width: LAYOUT.contentWidth - 20,
          align: 'center',
        });
    y += 24;
    if (qrBuffer) {
      doc.image(qrBuffer, (PAGE.width - 127.5) / 2, y, {
        fit: [127.5, 127.5],
        align: 'center',
        valign: 'center',
      });
    }

    const range = doc.bufferedPageRange();
    for (let index = range.start; index < range.start + range.count; index += 1) {
      doc.switchToPage(index);
      doc.font('Helvetica').fontSize(8).fillColor('#777777')
        .text('Page ' + (index + 1) + ' of ' + range.count,
          PAGE.margin, 775, {
            width: LAYOUT.contentWidth,
            align: 'right',
            lineBreak: false,
          });
    }
    doc.end();
  } catch (error) {
    reject(error);
  }
});
 + Number(snapshot.security_deposit || 0).toFixed(2)],
    ], y);

    y = addSectionHeading(doc, 'Additional Notes', y);
    const notesHeight = 72.5; // 70px min-height + 2px border + 24px padding
    y = addPageIfNeeded(doc, y, notesHeight + 41.25 + LAYOUT.signatureHeight + 50);
    doc.rect(PAGE.margin, y, LAYOUT.contentWidth, notesHeight)
      .lineWidth(0.75).strokeColor('#cccccc').stroke();
    doc.font('Helvetica').fontSize(9.75).fillColor('#222222')
      .text(String(getLeaseAdditionalNotes(snapshot) || 'No additional notes.'), PAGE.margin + 9,
        y + 9, {
          width: LAYOUT.contentWidth - 18,
          height: notesHeight - 18,
          lineBreak: true,
        });
    y += notesHeight;

    const firstClause = LEASE_AGREEMENT_CLAUSES[0];
    const firstClauseTitleHeight = doc.font('Helvetica-Bold').fontSize(9.5)
      .heightOfString(firstClause.title, { width: LAYOUT.contentWidth });
    const firstClauseBodyHeight = doc.font('Helvetica').fontSize(9.5)
      .heightOfString(firstClause.body, { width: LAYOUT.contentWidth, lineGap: 1.5 });
    const agreementHeadingHeight = 18.75 + 23.625 + 9.75;
    y = addPageIfNeeded(
      doc,
      y,
      agreementHeadingHeight + firstClauseTitleHeight + firstClauseBodyHeight + 12,
    );
    y = addSectionHeading(doc, '4. Agreement Clauses', y);
    const agreementClauses = Array.isArray(snapshot.agreement_clauses) && snapshot.agreement_clauses.length ? snapshot.agreement_clauses : LEASE_AGREEMENT_CLAUSES;
    for (const clause of agreementClauses) {
      const titleHeight = doc.font('Helvetica-Bold').fontSize(9.5)
        .heightOfString(clause.title, { width: LAYOUT.contentWidth });
      const bodyHeight = doc.font('Helvetica').fontSize(9.5)
        .heightOfString(clause.body, { width: LAYOUT.contentWidth, lineGap: 1.5 });
      y = addPageIfNeeded(doc, y, titleHeight + bodyHeight + 12);
      doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#222222')
        .text(clause.title, PAGE.margin, y, {
          width: LAYOUT.contentWidth,
        });
      y += titleHeight + 2;
      doc.font('Helvetica').fontSize(9.5).fillColor('#222222')
        .text(clause.body, PAGE.margin, y, {
          width: LAYOUT.contentWidth,
          lineGap: 1.5,
        });
      y += bodyHeight + 9;
    }

    // Keep the acknowledgement heading, text, and both signature boxes together.
    const acknowledgement = 'The parties confirm that they have read, understood and agreed to the terms and conditions of this lease agreement.';
    const acknowledgementHeight = doc.font('Helvetica').fontSize(9).heightOfString(
      acknowledgement,
      { width: LAYOUT.contentWidth },
    );
    y = addPageIfNeeded(doc, y, 52.125 + acknowledgementHeight + 12 + 41.25 + 125 + 12);
    y = addSectionHeading(doc, 'Signatures and Acknowledgement', y);
    doc.font('Helvetica').fontSize(9).fillColor('#333333')
      .text(acknowledgement, PAGE.margin, y, { width: LAYOUT.contentWidth });
    y += acknowledgementHeight + 12;

    // Keep both signature blocks together, after all agreement clauses.
    y = addPageIfNeeded(doc, y, 41.25 + 125 + 12);
    y = drawSignatureBlock(doc, {
      y,
      tenantSignature,
      managerSignature,
      tenantName: tenantName || snapshot.tenant_name,
      managerName,
      tenantSignedAt,
      managerSignedAt,
    });

    // Match the unsigned footer and QR archive margins/sizing. Keep the
    // archive together on one page as required by the original CSS.
    y += 33.75;
    doc.moveTo(PAGE.margin, y).lineTo(PAGE.width - PAGE.margin, y)
      .strokeColor('#cccccc').lineWidth(0.75).stroke();
    y += 9;
    doc.font('Helvetica').fontSize(8.25).fillColor('#666666')
      .text('Riiroow Apartments Management — Residential Lease Agreement',
        PAGE.margin, y, {
          width: LAYOUT.contentWidth,
          align: 'center',
          lineBreak: false,
        });
    y += 32.5; // footer line box + QR section margin-top
    const archiveHeight = 13.5 + 18.75 + 23.625 + 9 + 8 + 127.5 + 12;
    y = addPageIfNeeded(doc, y, archiveHeight);
    doc.moveTo(PAGE.margin, y).lineTo(PAGE.width - PAGE.margin, y)
      .strokeColor('#cccccc').lineWidth(0.75).stroke();
    y += 13.5;
    doc.font('Helvetica-Bold').fontSize(12.75).fillColor('#222222')
      .text('Lease Document Archive', PAGE.margin, y, {
        width: LAYOUT.contentWidth,
        align: 'center',
        lineBreak: false,
      });
    y += 28;
    doc.font('Helvetica').fontSize(8.25).fillColor('#555555')
      .text('Scan this code to view scanned documents attached to this specific lease.',
        PAGE.margin + 10, y, {
          width: LAYOUT.contentWidth - 20,
          align: 'center',
        });
    y += 23;
    doc.font('Helvetica').fontSize(8.25).fillColor('#555555')
      .text('Anyone with this QR code or link can access these documents until management revokes or regenerates the link.',
        PAGE.margin + 10, y, {
          width: LAYOUT.contentWidth - 20,
          align: 'center',
        });
    y += 24;
    if (qrBuffer) {
      doc.image(qrBuffer, (PAGE.width - 127.5) / 2, y, {
        fit: [127.5, 127.5],
        align: 'center',
        valign: 'center',
      });
    }

    const range = doc.bufferedPageRange();
    for (let index = range.start; index < range.start + range.count; index += 1) {
      doc.switchToPage(index);
      doc.font('Helvetica').fontSize(8).fillColor('#777777')
        .text('Page ' + (index + 1) + ' of ' + range.count,
          PAGE.margin, 775, {
            width: LAYOUT.contentWidth,
            align: 'right',
            lineBreak: false,
          });
    }
    doc.end();
  } catch (error) {
    reject(error);
  }
});
 + Number(snapshot.monthly_rent || 0).toFixed(2)],
      ['Security Deposit', '$' + Number(snapshot.security_deposit || 0).toFixed(2)],
    ], y);

    y = addSectionHeading(doc, 'Additional Notes', y);
    const notesHeight = 72.5; // 70px min-height + 2px border + 24px padding
    y = addPageIfNeeded(doc, y, notesHeight + 41.25 + LAYOUT.signatureHeight + 50);
    doc.rect(PAGE.margin, y, LAYOUT.contentWidth, notesHeight)
      .lineWidth(0.75).strokeColor('#cccccc').stroke();
    doc.font('Helvetica').fontSize(9.75).fillColor('#222222')
      .text(String(getLeaseAdditionalNotes(snapshot) || 'No additional notes.'), PAGE.margin + 9,
        y + 9, {
          width: LAYOUT.contentWidth - 18,
          height: notesHeight - 18,
          lineBreak: true,
        });
    y += notesHeight;

    const firstClause = LEASE_AGREEMENT_CLAUSES[0];
    const firstClauseTitleHeight = doc.font('Helvetica-Bold').fontSize(9.5)
      .heightOfString(firstClause.title, { width: LAYOUT.contentWidth });
    const firstClauseBodyHeight = doc.font('Helvetica').fontSize(9.5)
      .heightOfString(firstClause.body, { width: LAYOUT.contentWidth, lineGap: 1.5 });
    const agreementHeadingHeight = 18.75 + 23.625 + 9.75;
    y = addPageIfNeeded(
      doc,
      y,
      agreementHeadingHeight + firstClauseTitleHeight + firstClauseBodyHeight + 12,
    );
    y = addSectionHeading(doc, '4. Agreement Clauses', y);
    const agreementClauses = Array.isArray(snapshot.agreement_clauses) && snapshot.agreement_clauses.length ? snapshot.agreement_clauses : LEASE_AGREEMENT_CLAUSES;
    for (const clause of agreementClauses) {
      const titleHeight = doc.font('Helvetica-Bold').fontSize(9.5)
        .heightOfString(clause.title, { width: LAYOUT.contentWidth });
      const bodyHeight = doc.font('Helvetica').fontSize(9.5)
        .heightOfString(clause.body, { width: LAYOUT.contentWidth, lineGap: 1.5 });
      y = addPageIfNeeded(doc, y, titleHeight + bodyHeight + 12);
      doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#222222')
        .text(clause.title, PAGE.margin, y, {
          width: LAYOUT.contentWidth,
        });
      y += titleHeight + 2;
      doc.font('Helvetica').fontSize(9.5).fillColor('#222222')
        .text(clause.body, PAGE.margin, y, {
          width: LAYOUT.contentWidth,
          lineGap: 1.5,
        });
      y += bodyHeight + 9;
    }

    // Keep the acknowledgement heading, text, and both signature boxes together.
    const acknowledgement = 'The parties confirm that they have read, understood and agreed to the terms and conditions of this lease agreement.';
    const acknowledgementHeight = doc.font('Helvetica').fontSize(9).heightOfString(
      acknowledgement,
      { width: LAYOUT.contentWidth },
    );
    y = addPageIfNeeded(doc, y, 52.125 + acknowledgementHeight + 12 + 41.25 + 125 + 12);
    y = addSectionHeading(doc, 'Signatures and Acknowledgement', y);
    doc.font('Helvetica').fontSize(9).fillColor('#333333')
      .text(acknowledgement, PAGE.margin, y, { width: LAYOUT.contentWidth });
    y += acknowledgementHeight + 12;

    // Keep both signature blocks together, after all agreement clauses.
    y = addPageIfNeeded(doc, y, 41.25 + 125 + 12);
    y = drawSignatureBlock(doc, {
      y,
      tenantSignature,
      managerSignature,
      tenantName: tenantName || snapshot.tenant_name,
      managerName,
      tenantSignedAt,
      managerSignedAt,
    });

    // Match the unsigned footer and QR archive margins/sizing. Keep the
    // archive together on one page as required by the original CSS.
    y += 33.75;
    doc.moveTo(PAGE.margin, y).lineTo(PAGE.width - PAGE.margin, y)
      .strokeColor('#cccccc').lineWidth(0.75).stroke();
    y += 9;
    doc.font('Helvetica').fontSize(8.25).fillColor('#666666')
      .text('Riiroow Apartments Management — Residential Lease Agreement',
        PAGE.margin, y, {
          width: LAYOUT.contentWidth,
          align: 'center',
          lineBreak: false,
        });
    y += 32.5; // footer line box + QR section margin-top
    const archiveHeight = 13.5 + 18.75 + 23.625 + 9 + 8 + 127.5 + 12;
    y = addPageIfNeeded(doc, y, archiveHeight);
    doc.moveTo(PAGE.margin, y).lineTo(PAGE.width - PAGE.margin, y)
      .strokeColor('#cccccc').lineWidth(0.75).stroke();
    y += 13.5;
    doc.font('Helvetica-Bold').fontSize(12.75).fillColor('#222222')
      .text('Lease Document Archive', PAGE.margin, y, {
        width: LAYOUT.contentWidth,
        align: 'center',
        lineBreak: false,
      });
    y += 28;
    doc.font('Helvetica').fontSize(8.25).fillColor('#555555')
      .text('Scan this code to view scanned documents attached to this specific lease.',
        PAGE.margin + 10, y, {
          width: LAYOUT.contentWidth - 20,
          align: 'center',
        });
    y += 23;
    doc.font('Helvetica').fontSize(8.25).fillColor('#555555')
      .text('Anyone with this QR code or link can access these documents until management revokes or regenerates the link.',
        PAGE.margin + 10, y, {
          width: LAYOUT.contentWidth - 20,
          align: 'center',
        });
    y += 24;
    if (qrBuffer) {
      doc.image(qrBuffer, (PAGE.width - 127.5) / 2, y, {
        fit: [127.5, 127.5],
        align: 'center',
        valign: 'center',
      });
    }

    const range = doc.bufferedPageRange();
    for (let index = range.start; index < range.start + range.count; index += 1) {
      doc.switchToPage(index);
      doc.font('Helvetica').fontSize(8).fillColor('#777777')
        .text('Page ' + (index + 1) + ' of ' + range.count,
          PAGE.margin, 775, {
            width: LAYOUT.contentWidth,
            align: 'right',
            lineBreak: false,
          });
    }
    doc.end();
  } catch (error) {
    reject(error);
  }
});
