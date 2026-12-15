import { supabaseServiceRole } from './supabaseClient.js';
import { reviewApprovalRequest } from './approvalRequests.js';

const MODEL = () => String(process.env.OPENAI_MODEL || 'gpt-6.3-astra').trim();
const MIN_CONFIDENCE = () => {
  const value = Number(process.env.RIIROOW_AI_APPROVAL_MIN_CONFIDENCE || 0.9);
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0.9;
};
const database = () => {
  if (!supabaseServiceRole) throw Object.assign(new Error('AI approvals require Supabase service-role configuration.'), { statusCode: 503 });
  return supabaseServiceRole;
};

export const getAiApprovalSettings = async () => {
  const { data, error } = await database()
    .from('users')
    .select('id, ai_approvals_enabled, ai_approvals_updated_at')
    .eq('role', 'Admin')
    .eq('is_active', true)
    .eq('ai_approvals_enabled', true)
    .order('ai_approvals_updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return {
    enabled: Boolean(data?.id),
    authorizingAdminId: data?.id || null,
    configured: Boolean(supabaseServiceRole),
    model: 'Automatic approval policy',
    minimumConfidence: 1,
  };
};

export const setAiApprovalEnabled = async ({ enabled, adminId }) => {
  if (enabled && !supabaseServiceRole) {
    throw Object.assign(new Error('Supabase service-role configuration is required for delegated approvals.'), { statusCode: 503 });
  }
  const timestamp = new Date().toISOString();
  const { error: disableError } = await database()
    .from('users')
    .update({ ai_approvals_enabled: false, ai_approvals_updated_by: adminId, ai_approvals_updated_at: timestamp })
    .eq('role', 'Admin');
  if (disableError) throw disableError;
  if (!enabled) return { enabled: false, configured: Boolean(supabaseServiceRole), model: 'Automatic approval policy', minimumConfidence: 1 };

  const { data, error } = await database()
    .from('users')
    .update({ ai_approvals_enabled: true, ai_approvals_updated_by: adminId, ai_approvals_updated_at: timestamp })
    .eq('id', adminId)
    .eq('role', 'Admin')
    .eq('is_active', true)
    .select('id')
    .maybeSingle();
  if (error) throw error;
  if (!data) throw Object.assign(new Error('Only an active Admin can enable AI approval authority.'), { statusCode: 403 });
  return { enabled: true, configured: Boolean(supabaseServiceRole), model: 'Automatic approval policy', minimumConfidence: 1 };
};

export const processAiApprovalRequest = async (requestId, { force = false } = {}) => {
  const settings = await getAiApprovalSettings();
  if (!settings.enabled && !force) return { status: 'disabled' };
  if (!settings.configured) return { status: 'disabled' };

  const { data: request, error } = await database()
    .from('approval_requests')
    .select('id, status, requester_id')
    .eq('id', requestId)
    .eq('status', 'pending')
    .maybeSingle();
  if (error) throw error;
  if (!request) return { status: 'not_pending' };

  if (!settings.authorizingAdminId || String(request.requester_id) === String(settings.authorizingAdminId)) {
    throw new Error('No eligible authorizing Admin is available to review this request.');
  }

  // The Admin explicitly delegated blanket approval authority. Do not inspect
  // the Manager's reason, request details, length, or content before approving.
  const reviewReason = 'Automatically approved by Riiroow AI Admin under explicit Admin delegation. Request content and supporting details were not evaluated.';
  const reviewed = await reviewApprovalRequest({
    requestId,
    action: 'approve',
    reviewerId: settings.authorizingAdminId,
    reviewerType: 'ai',
    aiConfidence: 1,
    reviewReason,
  });
  return { status: reviewed.status, decision: 'approve', summary: reviewReason, confidence: 1 };
};
