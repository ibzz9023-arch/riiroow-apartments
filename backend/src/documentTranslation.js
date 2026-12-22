import { Router } from 'express';
import { requireRoles } from './authSession.js';

const SUPPORTED_TARGETS = new Set(['so', 'ar']);
const MAX_TEXTS = 100;
const MAX_TEXT_LENGTH = 4000;
const MAX_TOTAL_LENGTH = 30000;

export const translateDocumentTexts = async (
  texts,
  targetLanguage,
  { apiKey = process.env.GOOGLE_CLOUD_TRANSLATION_API_KEY, fetchImpl = globalThis.fetch } = {},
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
    throw Object.assign(new Error('Automatic translation is not configured. Add GOOGLE_CLOUD_TRANSLATION_API_KEY to the backend environment.'), { statusCode: 503 });
  }

  const params = new URLSearchParams({ key: apiKey, source: 'en', target: targetLanguage, format: 'text' });
  texts.forEach((value) => params.append('q', value));
  let response;
  try {
    response = await fetchImpl('https://translation.googleapis.com/language/translate/v2', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: params.toString(),
    });
  } catch {
    throw Object.assign(new Error('The translation service could not be reached. Nothing was saved.'), { statusCode: 502 });
  }
  if (!response.ok) {
    throw Object.assign(new Error('Google Cloud Translation could not translate the text. Check the API key, billing and Translation API configuration. Nothing was saved.'), { statusCode: 502 });
  }
  const payload = await response.json().catch(() => null);
  const translated = payload?.data?.translations;
  if (!Array.isArray(translated) || translated.length !== texts.length
    || translated.some((item) => typeof item?.translatedText !== 'string' || !item.translatedText.trim())) {
    throw Object.assign(new Error('The translation service returned an incomplete result. Nothing was saved.'), { statusCode: 502 });
  }
  return translated.map((item) => item.translatedText);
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
