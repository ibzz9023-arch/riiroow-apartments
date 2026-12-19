import { supabaseServiceRole } from './supabaseClient.js';
import { configureManagerCompanyStamp } from './riiroowDocumentStamp.js';

const BUCKET = 'document-branding';
const DEFAULTS = Object.freeze({ widthInches: 0.75, heightInches: 0.75, maintainAspectRatio: true, stampPath: null, page: 'last', horizontalPosition: 'center', verticalPosition: 'center' });
const requireStorage = () => {
  if (!supabaseServiceRole) throw Object.assign(new Error('Supabase service-role configuration is unavailable.'), { statusCode: 503 });
  return supabaseServiceRole;
};
const cleanPlacement = (page, horizontalPosition, verticalPosition) => ({
  page: ['first', 'last', 'all'].includes(page) ? page : DEFAULTS.page,
  horizontalPosition: ['left', 'center', 'right'].includes(horizontalPosition) ? horizontalPosition : DEFAULTS.horizontalPosition,
  verticalPosition: ['top', 'center', 'bottom'].includes(verticalPosition) ? verticalPosition : DEFAULTS.verticalPosition,
});
export const getManagerCompanyStampSettings = async () => {
  const client = requireStorage();
  const { data, error } = await client.from('document_branding_settings')
    .select('manager_stamp_path, manager_stamp_width_inches, manager_stamp_height_inches, manager_stamp_maintain_aspect_ratio, manager_stamp_page, manager_stamp_horizontal_position, manager_stamp_vertical_position')
    .eq('id', 1).maybeSingle();
  if (error) throw error;
  const settings = {
    stampPath: data?.manager_stamp_path ?? null,
    widthInches: Number(data?.manager_stamp_width_inches ?? DEFAULTS.widthInches),
    heightInches: Number(data?.manager_stamp_height_inches ?? DEFAULTS.heightInches),
    maintainAspectRatio: data?.manager_stamp_maintain_aspect_ratio ?? true,
    ...cleanPlacement(data?.manager_stamp_page, data?.manager_stamp_horizontal_position, data?.manager_stamp_vertical_position),
  };
  let stampUrl = null;
  if (settings.stampPath) {
    const { data: signed, error: signedError } = await client.storage.from(BUCKET).createSignedUrl(settings.stampPath, 300);
    if (signedError) throw signedError;
    stampUrl = signed?.signedUrl ?? null;
  }
  return { ...settings, stampUrl };
};
export const loadManagerCompanyStampIntoProcess = async () => {
  const client = requireStorage();
  const { data, error } = await client.from('document_branding_settings')
    .select('manager_stamp_path, manager_stamp_width_inches, manager_stamp_height_inches, manager_stamp_maintain_aspect_ratio, manager_stamp_page, manager_stamp_horizontal_position, manager_stamp_vertical_position')
    .eq('id', 1).maybeSingle();
  if (error) throw error;
  let buffer;
  if (data?.manager_stamp_path) {
    const { data: file, error: downloadError } = await client.storage.from(BUCKET).download(data.manager_stamp_path);
    if (downloadError) throw downloadError;
    buffer = Buffer.from(await file.arrayBuffer());
  }
  configureManagerCompanyStamp({
    buffer, widthInches: data?.manager_stamp_width_inches ?? DEFAULTS.widthInches,
    heightInches: data?.manager_stamp_height_inches ?? DEFAULTS.heightInches,
    maintainAspectRatio: data?.manager_stamp_maintain_aspect_ratio ?? true,
    page: data?.manager_stamp_page ?? DEFAULTS.page,
    horizontalPosition: data?.manager_stamp_horizontal_position ?? DEFAULTS.horizontalPosition,
    verticalPosition: data?.manager_stamp_vertical_position ?? DEFAULTS.verticalPosition,
  });
};
export const updateManagerCompanyStampSettings = async ({ file, widthInches, heightInches, maintainAspectRatio, page, horizontalPosition, verticalPosition }) => {
  const client = requireStorage(), width = Number(widthInches), height = Number(heightInches);
  if (!Number.isFinite(width) || width < 0.1 || width > 3.5 || !Number.isFinite(height) || height < 0.1 || height > 3.5) throw Object.assign(new Error('Stamp width and height must be between 0.1 and 3.5 inches.'), { statusCode: 400 });
  const placement = cleanPlacement(page, horizontalPosition, verticalPosition);
  let stampPath;
  if (file) {
    const extension = ({ 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' })[file.mimetype];
    if (!extension || !Buffer.isBuffer(file.buffer) || !file.buffer.length || file.buffer.length > 2 * 1024 * 1024) throw Object.assign(new Error('Upload a PNG, JPG, or WebP stamp image no larger than 2 MB.'), { statusCode: 400 });
    stampPath = `manager-company-stamp.${extension}`;
    const { error: uploadError } = await client.storage.from(BUCKET).upload(stampPath, file.buffer, { contentType: file.mimetype, upsert: true, cacheControl: '0' });
    if (uploadError) throw uploadError;
  } else {
    const { data, error } = await client.from('document_branding_settings').select('manager_stamp_path').eq('id', 1).maybeSingle();
    if (error) throw error;
    stampPath = data?.manager_stamp_path ?? null;
  }
  const { error } = await client.from('document_branding_settings').update({
    manager_stamp_path: stampPath, manager_stamp_width_inches: width, manager_stamp_height_inches: height,
    manager_stamp_maintain_aspect_ratio: String(maintainAspectRatio).toLowerCase() === 'true',
    manager_stamp_page: placement.page, manager_stamp_horizontal_position: placement.horizontalPosition, manager_stamp_vertical_position: placement.verticalPosition,
    updated_at: new Date().toISOString(),
  }).eq('id', 1);
  if (error) throw error;
  await loadManagerCompanyStampIntoProcess();
  return getManagerCompanyStampSettings();
};

export const deleteManagerCompanyStamp = async () => {
  const client = requireStorage();
  const { data, error: readError } = await client.from('document_branding_settings').select('manager_stamp_path').eq('id', 1).maybeSingle();
  if (readError) throw readError;
  const stampPath = data?.manager_stamp_path ?? null;
  const { error: updateError } = await client.from('document_branding_settings').update({ manager_stamp_path: null, updated_at: new Date().toISOString() }).eq('id', 1);
  if (updateError) throw updateError;
  await loadManagerCompanyStampIntoProcess();
  if (stampPath) { const { error: removeError } = await client.storage.from(BUCKET).remove([stampPath]); if (removeError) console.warn('Deleted Manager company stamp could not be removed from Storage:', removeError.message); }
  return getManagerCompanyStampSettings();
};
