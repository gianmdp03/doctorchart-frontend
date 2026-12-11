import { ClinicCapabilities, parseClinicHttpError } from './clinics.models';

export const CAPABILITY_RENEWAL_LEAD_MS = 15_000;
export const MAX_SILENT_CAPABILITY_RETRIES = 20;
export const CAPABILITY_GRACE_EXTENSION_MS = 60_000;

const RETRY_DELAYS_MS = [1_000, 2_000, 4_000, 8_000, 15_000, 20_000, 30_000] as const;

export function capabilityRetryDelayMs(attempt: number): number {
  const index = Math.max(0, Math.min(attempt - 1, RETRY_DELAYS_MS.length - 1));
  return RETRY_DELAYS_MS[index];
}

export function computeProactiveRenewalDelayMs(
  validUntilIso: string | null | undefined,
  nowMs = Date.now(),
): number | null {
  if (typeof validUntilIso !== 'string' || !validUntilIso.trim()) return null;
  const expiry = Date.parse(validUntilIso);
  if (!Number.isFinite(expiry)) return null;
  const remaining = expiry - nowMs;
  if (remaining <= 0) return 0;
  const lead = Math.min(CAPABILITY_RENEWAL_LEAD_MS, Math.floor(remaining * 0.25));
  return Math.min(Math.max(100, remaining - lead), 2_147_483_647);
}

export function isExplicitCapabilityDenial(raw: ClinicCapabilities | null | undefined): boolean {
  if (!raw?.entitlements) return false;
  const reason: string = typeof raw.reason === 'string' ? raw.reason : '';
  return (
    raw.entitlements.status === 'DENIED' ||
    raw.entitlements.clinicManagement === false ||
    reason === 'CLINIC_MANAGEMENT_DISABLED' ||
    reason === 'APPOINTMENTS_DISABLED'
  );
}

export function isAuthOrDenialCapabilityError(error: unknown): boolean {
  const { status, code } = parseClinicHttpError(error, '');
  return (
    status === 401 ||
    status === 403 ||
    code === 'CLINIC_MANAGEMENT_DISABLED' ||
    code === 'DOCTORCHART_PLAN_REQUIRED' ||
    code === 'FORBIDDEN'
  );
}

export function hasActivePlanSession(auth: { hasDoctorchartPlan?: () => boolean } | null | undefined): boolean {
  return typeof auth?.hasDoctorchartPlan === 'function' ? auth.hasDoctorchartPlan() : true;
}

export function canKeepVerifiedGrace(
  previous: ClinicCapabilities | null | undefined,
  auth: { hasDoctorchartPlan?: () => boolean } | null | undefined,
): previous is ClinicCapabilities {
  return (
    !!previous &&
    previous.entitlements.status === 'VERIFIED' &&
    previous.entitlements.clinicManagement === true &&
    hasActivePlanSession(auth)
  );
}

export function extendVerifiedGrace(
  previous: ClinicCapabilities,
  nowMs = Date.now(),
): ClinicCapabilities {
  const extended = structuredClone(previous);
  extended.entitlements.validUntil = new Date(nowMs + CAPABILITY_GRACE_EXTENSION_MS).toISOString();
  return extended;
}
