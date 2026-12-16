import test from 'node:test';
import assert from 'node:assert/strict';
import {
  archiveFileExtensionMatches,
  cleanArchiveFileName,
  deleteTemporaryOpenAIFile,
  detectArchiveFileFormat,
  normalizeArchiveTags,
  validateArchiveDocument,
} from '../src/documentArchiveHelpers.js';

test('archive filename sanitization strips paths and control characters', () => {
  assert.equal(cleanArchiveFileName('../private\\lease.pdf'), 'lease.pdf');
  assert.equal(cleanArchiveFileName(''), 'document');
});

test('archive file detection validates PDF, JPEG, and PNG signatures', () => {
  assert.equal(detectArchiveFileFormat(Buffer.from('%PDF-1.7')).mimeType, 'application/pdf');
  assert.equal(detectArchiveFileFormat(Buffer.from([0xff, 0xd8, 0xff, 0x00])).extension, 'jpg');
  assert.equal(detectArchiveFileFormat(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])).extension, 'png');
  assert.equal(detectArchiveFileFormat(Buffer.from('not a document')), null);
});

test('archive filename extension must match detected MIME type', () => {
  assert.equal(archiveFileExtensionMatches('application/pdf', 'invoice.pdf'), true);
  assert.equal(archiveFileExtensionMatches('application/pdf', 'invoice.png'), false);
});

test('archive tags are normalized, deduplicated, and bounded', () => {
  assert.deepEqual(normalizeArchiveTags(['  urgent  ', 'urgent', '  lease   copy ']), ['urgent', 'lease copy']);
  assert.equal(normalizeArchiveTags(Array.from({ length: 20 }, (_, index) => `tag${index}`)).length, 12);
});

test('document validation accepts matching PDF, JPEG, and PNG files', () => {
  assert.equal(validateArchiveDocument(Buffer.from('%PDF-1.7'), 'application/pdf', 'lease.pdf').extension, 'pdf');
  assert.equal(validateArchiveDocument(Buffer.from([0xff, 0xd8, 0xff]), 'image/jpeg', 'photo.jpg').extension, 'jpg');
  assert.equal(validateArchiveDocument(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), 'image/png', 'photo.png').extension, 'png');
});

test('document validation rejects mismatched MIME types and extensions', () => {
  assert.equal(validateArchiveDocument(Buffer.from('%PDF-1.7'), 'image/png', 'lease.pdf'), null);
  assert.equal(validateArchiveDocument(Buffer.from('%PDF-1.7'), 'application/pdf', 'lease.png'), null);
  assert.equal(validateArchiveDocument(Buffer.from('not a document'), 'application/pdf', 'lease.pdf'), null);
});

test('temporary OpenAI file deletion accepts successful responses', async () => {
  const result = await deleteTemporaryOpenAIFile('file/123', 'secret', async (url, options) => {
    assert.equal(url, 'https://api.openai.com/v1/files/file%2F123');
    assert.equal(options.method, 'DELETE');
    assert.equal(options.headers.Authorization, 'Bearer secret');
    return { ok: true, status: 200 };
  });
  assert.deepEqual(result, { deleted: true, attempts: 1 });
});

test('temporary OpenAI file deletion treats 404 as already deleted', async () => {
  const result = await deleteTemporaryOpenAIFile('file-123', 'secret', async () => ({ ok: false, status: 404 }));
  assert.deepEqual(result, { deleted: true, attempts: 1 });
});

test('temporary OpenAI file deletion retries transient server errors', async () => {
  let calls = 0;
  const result = await deleteTemporaryOpenAIFile('file-123', 'secret', async () => {
    calls += 1;
    return calls < 3 ? { ok: false, status: 503 } : { ok: true, status: 200 };
  });
  assert.deepEqual(result, { deleted: true, attempts: 3 });
  assert.equal(calls, 3);
});

test('temporary OpenAI file deletion does not retry permanent errors', async () => {
  let calls = 0;
  const result = await deleteTemporaryOpenAIFile('file-123', 'secret', async () => {
    calls += 1;
    return { ok: false, status: 401 };
  });
  assert.deepEqual(result, { deleted: false, attempts: 1, status: 401 });
  assert.equal(calls, 1);
});

test('temporary OpenAI file deletion retries network failures', async () => {
  let calls = 0;
  const result = await deleteTemporaryOpenAIFile('file-123', 'secret', async () => {
    calls += 1;
    if (calls < 3) throw new Error('network unavailable');
    return { ok: true, status: 200 };
  });
  assert.deepEqual(result, { deleted: true, attempts: 3 });
  assert.equal(calls, 3);
});
