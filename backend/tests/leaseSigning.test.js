import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync, inflateSync } from 'node:zlib';
import { createSignedLeasePdf, decodeSignaturePng, hashLeaseSnapshot } from '../src/leaseSigning.js';
import { LEASE_AGREEMENT_CLAUSES, LEASE_RENEWAL_STATEMENT, isLeaseRenewal } from '../../shared/leaseAgreementClauses.js';


const crc32 = (buffer) => {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
};

const pngChunk = (type, data) => {
  const typeBuffer = Buffer.from(type);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])));
  return Buffer.concat([length, typeBuffer, data, checksum]);
};

const validPng = () => {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(1, 0);
  header.writeUInt32BE(1, 4);
  header[8] = 8;
  header[9] = 6;
  const imageData = deflateSync(Buffer.from([0, 20, 20, 20, 255]));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', imageData),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
};

const minimalPng = validPng();

test('decodeSignaturePng accepts a PNG data URL', () => {
  const input = `data:image/png;base64,${minimalPng.toString('base64')}`;
  assert.deepEqual(decodeSignaturePng(input), minimalPng);
});

test('decodeSignaturePng rejects non-PNG and malformed data URLs', () => {
  assert.throws(() => decodeSignaturePng('data:image/jpeg;base64,AAAA'), /PNG/);
  assert.throws(() => decodeSignaturePng('not-an-image'), /PNG/);
});

test('decodeSignaturePng rejects corrupted PNG chunk checksums', () => {
  const corrupted = Buffer.from(minimalPng);
  corrupted[corrupted.length - 1] ^= 0xff;
  const input = `data:image/png;base64,${corrupted.toString('base64')}`;
  assert.throws(() => decodeSignaturePng(input), /invalid or exceeds 2 MB/);
});

test('decodeSignaturePng rejects trailing data after the PNG end marker', () => {
  const input = `data:image/png;base64,${Buffer.concat([minimalPng, Buffer.from([0])]).toString('base64')}`;
  assert.throws(() => decodeSignaturePng(input), /invalid or exceeds 2 MB/);
});

test('decodeSignaturePng enforces the signature size limit', () => {
  const oversized = Buffer.alloc(2 * 1024 * 1024 + 1);
  const input = `data:image/png;base64,${oversized.toString('base64')}`;
  assert.throws(() => decodeSignaturePng(input), /invalid or exceeds 2 MB/);
});

test('lease snapshot hashes are deterministic and change with lease terms', () => {
  const first = { id: 'lease-1', rent: 500, tenant: 'Tenant' };
  const same = { id: 'lease-1', rent: 500, tenant: 'Tenant' };
  const changed = { id: 'lease-1', rent: 600, tenant: 'Tenant' };
  assert.equal(hashLeaseSnapshot(first), hashLeaseSnapshot(same));
  assert.notEqual(hashLeaseSnapshot(first), hashLeaseSnapshot(changed));
});

test('decodeSignaturePng rejects excessive image dimensions', () => {
  const huge = Buffer.from(minimalPng);
  huge.writeUInt32BE(5000, 16);
  const input = `data:image/png;base64,${huge.toString('base64')}`;
  assert.throws(() => decodeSignaturePng(input), /invalid or exceeds 2 MB/);
});

test('createSignedLeasePdf generates a readable PDF with both signatures and archive QR', async () => {
  const signature = validPng();
  const pdf = await createSignedLeasePdf({
    snapshot: {
      id: 'lease-test-001',
      unit_number: 101,
      tenant_name: 'Test Tenant',
      tenant_phone: '+252 600000000',
      tenant_email: 'tenant@example.test',
      start_date: '2026-12-01',
      end_date: '2027-11-30',
      monthly_rent: 500,
      security_deposit: 500,
      status: 'Active',
      notes: 'Test lease terms',
      agreement_clauses: [{ title: 'CUSTOM CLAUSE – QUIET HOURS', body: 'Residents must observe the quiet hours from 10 PM to 7 AM.' }],
    },
    tenantSignature: signature,
    managerSignature: signature,
    tenantSignedAt: '2026-11-24T08:00:00.000Z',
    managerSignedAt: '2026-11-25T09:30:00.000Z',
    tenantName: 'Test Tenant',
    managerName: 'Test Manager',
    sessionId: 'session-test-001',
    qrBuffer: signature,
  });
  assert.ok(pdf.subarray(0, 5).equals(Buffer.from('%PDF-')));
  assert.ok(pdf.length > 1000);

  // PDFKit compresses page content streams; inspect the rendered text so
  // the manager identity cannot silently disappear from the signed copy.
  const pdfSource = pdf.toString('latin1');
  const compressedStreams = [...pdfSource.matchAll(/<<[\s\S]*?\/FlateDecode[\s\S]*?>>\s*stream\r?\n([\s\S]*?)\r?\nendstream/g)];
  const renderedText = compressedStreams
    .map((match) => inflateSync(Buffer.from(match[1], 'latin1')).toString('latin1'))
    .join('\n');
  // PDFKit stores text as hexadecimal glyph runs, sometimes splitting a
  // visible word across adjacent runs to apply kerning.
  const decodedGlyphRuns = [...renderedText.matchAll(/<([0-9a-fA-F]+)>/g)]
    .map((match) => Buffer.from(match[1], 'hex').toString('utf8'))
    .join('');
  assert.ok(decodedGlyphRuns.includes('Test Tenant'));
  assert.ok(decodedGlyphRuns.includes('Test Manager'));
  assert.ok(decodedGlyphRuns.includes('PURPOSE OF THE AGREEMENT'));
  assert.ok(decodedGlyphRuns.includes('RENTAL PAYMENT'));
  assert.ok(decodedGlyphRuns.includes('GENERAL CONDITIONS AND DISPUTE RESOLUTION'));
  assert.ok(decodedGlyphRuns.includes('The premises shall be used exclusively for private residential purposes.'));
  // The PDF's WinAnsi en dash is decoded as a replacement character by this UTF-8-only test helper.
  assert.ok(decodedGlyphRuns.includes('CUSTOM CLAUSE'));
  assert.ok(decodedGlyphRuns.includes('QUIET HOURS'));
  assert.ok(decodedGlyphRuns.includes('Residents must observe the quiet hours from 10 PM to 7 AM.'));
});

test('the standard lease contains all sixteen approved clauses and detects renewals', () => {
  assert.equal(LEASE_AGREEMENT_CLAUSES.length, 16);
  assert.equal(LEASE_AGREEMENT_CLAUSES[0].title, 'CLAUSE 1 – PURPOSE OF THE AGREEMENT');
  assert.equal(LEASE_AGREEMENT_CLAUSES[15].title, 'CLAUSE 16 – GENERAL CONDITIONS AND DISPUTE RESOLUTION');
  assert.equal(isLeaseRenewal({ notes: 'Lease renewed from 2026-11-30.' }), true);
  assert.equal(isLeaseRenewal({ notes: 'New lease agreement.' }), false);
  assert.equal(
    LEASE_RENEWAL_STATEMENT,
    'This Lease Agreement is a renewal of the previous lease term.'
  );
});
