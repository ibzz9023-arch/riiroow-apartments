import test from 'node:test';
import assert from 'node:assert/strict';
import {
  archiveFileExtensionMatches,
  cleanArchiveFileName,
  detectArchiveFileFormat,
  normalizeArchiveTags,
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
