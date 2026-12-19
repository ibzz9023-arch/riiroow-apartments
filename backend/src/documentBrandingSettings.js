import { supabaseServiceRole } from './supabaseClient.js';
import { configureRiiroowPropertyStamp } from './riiroowDocumentStamp.js';

export const DOCUMENT_BRANDING_BUCKET = 'document-branding';
export const DEFAULT_DOCUMENT_BRANDING = Object.freeze({
  widthInches: 0.75,
  heightInches: 0.75,
  maintainAspectRatio: true,
  stampPath: null,
});

const requireStorage = () => {
  if (!supabaseServiceRole) {
    throw Object.assign(new Error('Supabase service-role configuration is unavailable.'), { statusCode: 503 });
  }
  return supabaseServiceRole;
};

export const getDocumentBrandingSettings = async () => {
  const client = requireStorage();
  const { data, error } = await client
    .from('document_branding_settings')
    .select('stamp_path, stamp_width_inches, stamp_height_inches, maintain_aspect_ratio, updated_at')
    .eq('id', 1)
    .maybeSingle();
  if (error) throw error;

  const settings = {
    widthInches: Number(data?.stamp_width_inches ?? DEFAULT_DOCUMENT_BRANDING.widthInches),
    heightInches: Number(data?.stamp_height_inches ?? DEFAULT_DOCUMENT_BRANDING.heightInches),
    maintainAspectRatio: data?.maintain_aspect_ratio ?? true,
    stampPath: data?.stamp_path ?? null,
    updatedAt: data?.updated_at ?? null,
  };
  let stampUrl = null;
  if (settings.stampPath) {
    const { data: signed, error: signedError } = await client.storage
      .from(DOCUMENT_BRANDING_BUCKET)
      .createSignedUrl(settings.stampPath, 300);
    if (signedError) throw signedError;
    stampUrl = signed?.signedUrl ?? null;
  }
  return { ...settings, stampUrl };
};

export const updateDocumentBrandingSettings = async ({ file, widthInches, heightInches, maintainAspectRatio }) => {
  const client = requireStorage();
  const width = Number(widthInches);
  const height = Number(heightInches);
  if (!Number.isFinite(width) || width < 0.1 || width > 3.5 || !Number.isFinite(height) || height < 0.1 || height > 3.5) {
    throw Object.assign(new Error('Stamp width and height must be between 0.1 and 3.5 inches.'), { statusCode: 400 });
  }

  let stampPath;
  if (file) {
    const extension = ({ 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' })[file.mimetype];
    if (!extension || !Buffer.isBuffer(file.buffer) || !file.buffer.length || file.buffer.length > 2 * 1024 * 1024) {
      throw Object.assign(new Error('Upload a PNG, JPG, or WebP stamp image no larger than 2 MB.'), { statusCode: 400 });
    }
    stampPath = `property-stamp.${extension}`;
    const { error: uploadError } = await client.storage
      .from(DOCUMENT_BRANDING_BUCKET)
      .upload(stampPath, file.buffer, { contentType: file.mimetype, upsert: true, cacheControl: '0' });
    if (uploadError) throw uploadError;
  } else {
    const current = await client.from('document_branding_settings').select('stamp_path').eq('id', 1).maybeSingle();
    if (current.error) throw current.error;
    stampPath = current.data?.stamp_path ?? null;
  }

  const row = {
    id: 1,
    stamp_path: stampPath,
    stamp_width_inches: width,
    stamp_height_inches: height,
    maintain_aspect_ratio: String(maintainAspectRatio).toLowerCase() === 'true',
    updated_at: new Date().toISOString(),
  };
  const { error } = await client.from('document_branding_settings').upsert(row, { onConflict: 'id' });
  if (error) throw error;
  await loadDocumentBrandingIntoProcess();
  return getDocumentBrandingSettings();
};

export const deleteDocumentBrandingStamp = async () => {
  const client = requireStorage();
  const { data, error: readError } = await client.from('document_branding_settings')
    .select('stamp_path').eq('id', 1).maybeSingle();
  if (readError) throw readError;

  const stampPath = data?.stamp_path ?? null;
  const { error: updateError } = await client.from('document_branding_settings')
    .update({ stamp_path: null, updated_at: new Date().toISOString() }).eq('id', 1);
  if (updateError) throw updateError;

  await loadDocumentBrandingIntoProcess();
  if (stampPath) {
    const { error: removeError } = await client.storage.from(DOCUMENT_BRANDING_BUCKET).remove([stampPath]);
    if (removeError) console.warn('Deleted property stamp could not be removed from Storage:', removeError.message);
  }
  return getDocumentBrandingSettings();
};

export const loadDocumentBrandingIntoProcess = async () => {
  const client = requireStorage();
  const { data, error } = await client
    .from('document_branding_settings')
    .select('stamp_path, stamp_width_inches, stamp_height_inches, maintain_aspect_ratio')
    .eq('id', 1)
    .maybeSingle();
  if (error) throw error;

  let buffer;
  if (data?.stamp_path) {
    const { data: file, error: downloadError } = await client.storage
      .from(DOCUMENT_BRANDING_BUCKET)
      .download(data.stamp_path);
    if (downloadError) throw downloadError;
    buffer = Buffer.from(await file.arrayBuffer());
  }
  configureRiiroowPropertyStamp({
    buffer: buffer || DEFAULT_PROPERTY_SEAL,
    widthInches: data?.stamp_width_inches ?? DEFAULT_DOCUMENT_BRANDING.widthInches,
    heightInches: data?.stamp_height_inches ?? DEFAULT_DOCUMENT_BRANDING.heightInches,
    maintainAspectRatio: data?.maintain_aspect_ratio ?? true,
  });
};
