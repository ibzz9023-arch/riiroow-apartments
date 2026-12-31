import { supabaseServiceRole } from './supabaseClient.js';

const BUCKET = 'document-branding';
const DEFAULTS = Object.freeze({ widthInches: 0.75, heightInches: 0.75, maintainAspectRatio: true, stampPath: null, page: 'last', horizontalPosition: 'center', verticalPosition: 'center' });
const hasValidStampSignature = (buffer, mimeType) => {
  if (mimeType === 'image/png') {
    return buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  }
  if (mimeType === 'image/jpeg') {
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  return false;
};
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
export const updateManagerCompanyStampSettings = async ({ file, widthInches, heightInches, maintainAspectRatio, page, horizontalPosition, verticalPosition }) => {
  const client = requireStorage(), width = Number(widthInches), height = Number(heightInches);
  if (!Number.isFinite(width) || width < 0.1 || width > 3.5 || !Number.isFinite(height) || height < 0.1 || height > 3.5) throw Object.assign(new Error('Stamp width and height must be between 0.1 and 3.5 inches.'), { statusCode: 400 });
  const placement = cleanPlacement(page, horizontalPosition, verticalPosition);
  let stampPath;
  if (file) {
    const extension = ({ 'image/png': 'png', 'image/jpeg': 'jpg' })[file.mimetype];
    if (!extension || !Buffer.isBuffer(file.buffer) || !file.buffer.length || file.buffer.length > 2 * 1024 * 1024 || !hasValidStampSignature(file.buffer, file.mimetype)) throw Object.assign(new Error('Upload a valid PNG or JPG stamp image no larger than 2 MB.'), { statusCode: 400 });
    stampPath = `manager-company-stamp.${extension}`;
    const { error: uploadError } = await client.storage.from(BUCKET).upload(stampPath, file.buffer, { contentType: file.mimetype, upsert: true, cacheControl: '0' });
    if (uploadError) throw uploadError;
  } else {
    const { data, error } = await client.from('document_branding_settings').select('manager_stamp_path').eq('id', 1).maybeSingle();
    if (error) throw error;
    stampPath = data?.manager_stamp_path ?? null;
  }
  const { error } = await client.from('document_branding_settings').upsert({
    id: 1, manager_stamp_path: stampPath, manager_stamp_width_inches: width, manager_stamp_height_inches: height,
    manager_stamp_maintain_aspect_ratio: String(maintainAspectRatio).toLowerCase() === 'true',
    manager_stamp_page: placement.page, manager_stamp_horizontal_position: placement.horizontalPosition, manager_stamp_vertical_position: placement.verticalPosition,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'id' });
  if (error) throw error;
  return getManagerCompanyStampSettings();
};

export const deleteManagerCompanyStamp = async () => {
  const client = requireStorage();
  const { data, error: readError } = await client.from('document_branding_settings').select('manager_stamp_path').eq('id', 1).maybeSingle();
  if (readError) throw readError;
  const stampPath = data?.manager_stamp_path ?? null;
  const { error: updateError } = await client.from('document_branding_settings').update({ manager_stamp_path: null, updated_at: new Date().toISOString() }).eq('id', 1);
  if (updateError) throw updateError;
  if (stampPath) { const { error: removeError } = await client.storage.from(BUCKET).remove([stampPath]); if (removeError) console.warn('Deleted Manager company stamp could not be removed from Storage:', removeError.message); }
  return getManagerCompanyStampSettings();
};
