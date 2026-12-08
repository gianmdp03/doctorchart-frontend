export const FEATURE_FLAGS = {
 NOTIFICATIONS_ENABLED:true,
 STAFF_ENABLED:true,
 /** M6 public booking stays opt-in until owner authorizes publication. */
 PUBLIC_APPOINTMENTS_ENABLED:true,
  /** M5 medical calendar; enable only after separate integration/production approval. */
  CALENDAR_ENABLED: true,
  /** M3 agenda editor and availability preview; activation requires owner approval. */
  SCHEDULES_ENABLED: true,
  /**
   * Controls access to Clinic Administration (/clinics, /clinics/new, /clinics/:id/edit).
   * Initially disabled in M2 while backend M2-SOL and integration verification complete.
   */
  CLINICS_ENABLED: true,
};
