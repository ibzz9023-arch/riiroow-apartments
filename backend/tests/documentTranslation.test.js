import test from 'node:test';
import assert from 'node:assert/strict';
import { translateDocumentTexts } from '../src/documentTranslation.js';

test('OpenAI translation request returns translations in the original order', async () => {
  let request;
  const result = await translateDocumentTexts(['Rent must be paid monthly.', 'Keep the apartment clean.'], 'so', {
    apiKey: 'test-key',
    fetchImpl: async (url, options) => {
      request = { url, options, body: JSON.parse(options.body) };
      return {
        ok: true,
        json: async () => ({ output: [{ type: 'message', content: [{
          type: 'output_text',
          text: JSON.stringify({ translations: [
            'Kirada waa in bil kasta la bixiyaa.',
            'Guriga nadiif ka dhig.',
          ] }),
        }] }] }),
      };
    },
  });
  assert.deepEqual(result, ['Kirada waa in bil kasta la bixiyaa.', 'Guriga nadiif ka dhig.']);
  assert.equal(request.url, 'https://api.openai.com/v1/responses');
  assert.equal(request.options.method, 'POST');
  assert.equal(request.options.headers.Authorization, 'Bearer test-key');
  assert.equal(request.body.model, 'gpt-6.3-astra');
  assert.equal(request.body.store, false);
  assert.match(request.body.instructions, /formal, natural Somali/);
  assert.deepEqual(JSON.parse(request.body.input).texts, ['Rent must be paid monthly.', 'Keep the apartment clean.']);
});

test('translation rejects unsupported target languages', async () => {
  await assert.rejects(() => translateDocumentTexts(['Hello'], 'fr', { apiKey: 'test' }), /Choose Somali or Arabic/);
});

test('translation fails closed when the OpenAI API key is missing', async () => {
  await assert.rejects(() => translateDocumentTexts(['Hello'], 'ar', { apiKey: '' }), /OPENAI_API_KEY_translation/);
});

test('translation rejects incomplete OpenAI responses', async () => {
  await assert.rejects(() => translateDocumentTexts(['Hello'], 'ar', {
    apiKey: 'test',
    fetchImpl: async () => ({ ok: true, json: async () => ({ output: [] }) }),
  }), /unreadable translation result/);
});

test('translation reports OpenAI quota errors without saving untranslated text', async () => {
  await assert.rejects(() => translateDocumentTexts(['Hello'], 'ar', {
    apiKey: 'test',
    fetchImpl: async () => ({ ok: false, json: async () => ({ error: { code: 'insufficient_quota' } }) }),
  }), /billing or available credit/);
});


test('OpenAI translation accepts a 5,000-character handover note within the supported limit', async () => {
  const longText = 'A'.repeat(5000);
  const result = await translateDocumentTexts([longText], 'so', {
    apiKey: 'test-key',
    fetchImpl: async (_url, options) => {
      const request = JSON.parse(options.body);
      assert.equal(JSON.parse(request.input).texts[0], longText);
      return { ok: true, json: async () => ({ output: [{ type: 'message', content: [{
        type: 'output_text', text: JSON.stringify({ translations: ['Tarjumaad dheer'] }),
      }] }] }) };
    },
  });
  assert.deepEqual(result, ['Tarjumaad dheer']);
});
