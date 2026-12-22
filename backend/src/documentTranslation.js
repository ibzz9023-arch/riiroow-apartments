import { Router } from 'express';
import { requireRoles } from './authSession.js';

const SUPPORTED_TARGETS = new Set(['so', 'ar']);
const MAX_TEXTS = 100;
const MAX_TEXT_LENGTH = 10000;
const MAX_TOTAL_LENGTH = 30000;
const OPENAI_MODEL = 'gpt-6.3-astra';

export const translateDocumentTexts = async (
  texts,
  targetLanguage,
  { apiKey = process.env.OPENAI_API_KEY_translation, fetchImpl = globalThis.fetch } = {},
) => {
  if (!SUPPORTED_TARGETS.has(targetLanguage)) {
    throw Object.assign(new Error('Choose Somali or Arabic as the translation language.'), { statusCode: 400 });
  }
  if (!Array.isArray(texts) || !texts.length || texts.length > MAX_TEXTS
    || texts.some((value) => typeof value !== 'string' || value.length > MAX_TEXT_LENGTH)
    || texts.reduce((total, value) => total + value.length, 0) > MAX_TOTAL_LENGTH) {
    throw Object.assign(new Error('The translation text is empty or exceeds the allowed size.'), { statusCode: 400 });
  }
  if (!apiKey) {
    throw Object.assign(new Error('Automatic translation is not configured. Add OPENAI_API_KEY_translation to the backend environment.'), { statusCode: 503 });
  }

  const languageName = targetLanguage === 'so' ? 'Somali' : 'Arabic';
  let response;
  try {
    response = await fetchImpl('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: OPENAI_MODEL,
        store: false,
        instructions: [
          `Translate each supplied English text into formal, natural ${languageName} suitable for a residential lease or property handover document.`,
          'Preserve the complete legal and factual meaning. Do not summarize, omit, add obligations, or alter the level of certainty.',
          'Preserve names, addresses, identifiers, dates, amounts, measurements, numbers, and placeholders exactly as written.',
          'Preserve paragraph breaks and punctuation where practical. Return only a JSON object with a translations array in the same order as the input texts.',
          'Each array item must be a string. Do not add explanations or markdown.',
        ].join(' '),
        input: JSON.stringify({ texts }),
        text: { format: { type: 'json_object' } },
      }),
    });
  } catch {
    throw Object.assign(new Error('OpenAI could not be reached. Nothing was saved.'), { statusCode: 502 });
  }
  if (!response.ok) {
    const providerError = await response.json().catch(() => null);
    const code = providerError?.error?.code;
    const message = code === 'insufficient_quota'
      ? 'OpenAI API billing or available credit needs attention. Nothing was saved.'
      : 'OpenAI could not translate the text. Check the API key and API billing. Nothing was saved.';
    throw Object.assign(new Error(message), { statusCode: 502 });
  }

  const payload = await response.json().catch(() => null);
  const outputText = payload?.output
    ?.filter((item) => item.type === 'message')
    .flatMap((item) => item.content || [])
    .filter((item) => item.type === 'output_text')
    .map((item) => item.text)
    .join('');
  let parsed;
  try {
    parsed = JSON.parse(outputText || '');
  } catch {
    throw Object.assign(new Error('OpenAI returned an unreadable translation result. Nothing was saved.'), { statusCode: 502 });
  }
  const translated = parsed?.translations;
  if (!Array.isArray(translated) || translated.length !== texts.length
    || translated.some((value) => typeof value !== 'string' || !value.trim())) {
    throw Object.assign(new Error('OpenAI returned an incomplete translation. Nothing was saved.'), { statusCode: 502 });
  }
  return translated;
};

export const createDocumentTranslationRouter = ({
  translate = translateDocumentTexts,
  authorize = requireRoles,
} = {}) => {
  const router = Router();
  router.post('/translate', authorize('Admin', 'Manager'), async (req, res) => {
    try {
      const { texts, targetLanguage } = req.body || {};
      const translations = await translate(texts, targetLanguage);
      return res.json({ translations, targetLanguage, sourceLanguage: 'en' });
    } catch (error) {
      return res.status(error.statusCode || 502).json({
        error: error.statusCode ? error.message : 'Automatic translation failed. Nothing was saved.',
      });
    }
  });
  return router;
};
