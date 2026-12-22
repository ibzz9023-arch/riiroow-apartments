import test from 'node:test';
import assert from 'node:assert/strict';
import { translateDocumentTexts } from '../src/documentTranslation.js';

test('Google translation request returns translations in the original order', async () => {
  let request;
  const result = await translateDocumentTexts(['Rent must be paid monthly.', 'Keep the apartment clean.'], 'so', {
    apiKey: 'test-key',
    fetchImpl: async (url, options) => {
      request = { url, options };
      return { ok: true, json: async () => ({ data: { translations: [
        { translatedText: 'Kirada waa in bil kasta la bixiyaa.' },
        { translatedText: 'Guriga nadiif ka dhig.' },
      ] } }) };
    },
  });
  assert.deepEqual(result, ['Kirada waa in bil kasta la bixiyaa.', 'Guriga nadiif ka dhig.']);
  assert.equal(request.url, 'https://translation.googleapis.com/language/translate/v2');
  assert.equal(request.options.method, 'POST');
  assert.match(request.options.body, /target=so/);
  assert.match(request.options.body, /source=en/);
  assert.match(request.options.body, /key=test-key/);
});

test('translation rejects unsupported target languages', async () => {
  await assert.rejects(() => translateDocumentTexts(['Hello'], 'fr', { apiKey: 'test' }), /Choose Somali or Arabic/);
});

test('translation fails closed when the API key is missing', async () => {
  await assert.rejects(() => translateDocumentTexts(['Hello'], 'ar', { apiKey: '' }), /GOOGLE_CLOUD_TRANSLATION_API_KEY/);
});

test('translation rejects incomplete provider responses', async () => {
  await assert.rejects(() => translateDocumentTexts(['Hello'], 'ar', {
    apiKey: 'test',
    fetchImpl: async () => ({ ok: true, json: async () => ({ data: { translations: [] } }) }),
  }), /incomplete result/);
});
