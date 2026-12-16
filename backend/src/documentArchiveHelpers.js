export const DOCUMENT_ARCHIVE_BUCKET = 'property-document-archive';
export const DOCUMENT_ARCHIVE_MAX_SIZE = 10 * 1024 * 1024;
export const DOCUMENT_ARCHIVE_CATEGORIES = [
  'Lease',
  'Tenant Record',
  'Invoice',
  'Receipt',
  'Financial Record',
  'Security Deposit',
  'Maintenance',
  'Inspection',
  'Handover',
  'Contract',
  'Property Record',
  'Official Document',
  'Other',
];

const EXTENSIONS = {
  'application/pdf': ['pdf'],
  'image/jpeg': ['jpg', 'jpeg'],
  'image/png': ['png'],
};

export const cleanArchiveFileName = (value) =>
  String(value || 'document')
    .replace(/\\/g, '/')
    .split('/')
    .pop()
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, 255) || 'document';

export const detectArchiveFileFormat = (buffer) => {
  if (Buffer.isBuffer(buffer) && buffer.length >= 5 && buffer.toString('ascii', 0, 5) === '%PDF-') {
    return { mimeType: 'application/pdf', extension: 'pdf' };
  }
  if (Buffer.isBuffer(buffer) && buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mimeType: 'image/jpeg', extension: 'jpg' };
  }
  if (
    Buffer.isBuffer(buffer) &&
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return { mimeType: 'image/png', extension: 'png' };
  }
  return null;
};

export const archiveFileExtensionMatches = (mimeType, fileName) => {
  const extension = cleanArchiveFileName(fileName).split('.').pop().toLowerCase();
  return Boolean(EXTENSIONS[mimeType]?.includes(extension));
};

export const normalizeArchiveTags = (value) => {
  const values = Array.isArray(value) ? value : String(value || '').split(',');
  return [...new Set(values.map((item) => String(item).trim().replace(/\s+/g, ' ').slice(0, 40)).filter(Boolean))].slice(0, 12);
};

export const validateArchiveDocument = (buffer, mimeType, fileName) => {
  const detected = detectArchiveFileFormat(buffer);

  if (
    !detected ||
    detected.mimeType !== String(mimeType || '').toLowerCase() ||
    !archiveFileExtensionMatches(detected.mimeType, fileName)
  ) {
    return null;
  }

  return detected;
};


const wait = (milliseconds) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

export const deleteTemporaryOpenAIFile = async (
  fileId,
  apiKey,
  fetchImpl = globalThis.fetch,
) => {
  const url = 'https://api.openai.com/v1/files/' + encodeURIComponent(fileId);

  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetchImpl(url, {
        method: 'DELETE',
        headers: { Authorization: 'Bearer ' + apiKey },
      });

      if (response.ok || response.status === 404) {
        return { deleted: true, attempts: attempt };
      }

      const transient =
        response.status === 408 ||
        response.status === 429 ||
        response.status >= 500;

      if (!transient || attempt === 3) {
        return {
          deleted: false,
          attempts: attempt,
          status: response.status,
        };
      }
    } catch (error) {
      if (attempt === 3) {
        return {
          deleted: false,
          attempts: attempt,
          error: error?.message || 'Network error',
        };
      }
    }

    await wait(attempt * 250);
  }

  return { deleted: false, attempts: 3 };
};