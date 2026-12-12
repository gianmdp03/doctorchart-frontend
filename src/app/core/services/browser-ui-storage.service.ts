import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject } from '@angular/core';

export type FontSizeLevel = 'normal' | 'large' | 'xlarge';
export type ColorTheme = 'light' | 'dark';

/** Browser storage for UI preferences, a revalidated selection ID and administrative schedule drafts. */
@Injectable({ providedIn: 'root' })
export class BrowserUiStorageService {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  readTheme(): ColorTheme {
    return this.read('localStorage', 'doctorchart_theme') === 'dark' ? 'dark' : 'light';
  }

  writeTheme(value: ColorTheme): void {
    if (value === 'light' || value === 'dark') {
      this.write('localStorage', 'doctorchart_theme', value);
    }
  }

  readFontSize(): FontSizeLevel {
    const value = this.read('localStorage', 'doctorchart_font_size');
    return value === 'large' || value === 'xlarge' ? value : 'normal';
  }

  writeFontSize(value: FontSizeLevel): void {
    if (value === 'normal' || value === 'large' || value === 'xlarge') {
      this.write('localStorage', 'doctorchart_font_size', value);
    }
  }

  readActivePatientId(owner: string, contextId?: number): number | null {
    const value = this.read('sessionStorage', this.patientKey(owner, contextId));
    if (!value || !/^[1-9]\d*$/.test(value)) return null;
    const id = Number(value);
    return Number.isSafeInteger(id) ? id : null;
  }

  writeActivePatientId(owner: string, id: number | null, contextId?: number): void {
    const value = id !== null && Number.isSafeInteger(id) && id > 0 ? String(id) : null;
    this.write('sessionStorage', this.patientKey(owner, contextId), value);
  }

  readScheduleDraft(owner: string, clinic: string): string | null {
    return this.read('sessionStorage', this.scheduleKey(owner, clinic));
  }

  writeScheduleDraft(owner: string, clinic: string, draft: string | null): boolean {
    return this.write('sessionStorage', this.scheduleKey(owner, clinic), draft);
  }

  readTurnosSetupProgress(owner: string, workspaceScope: string): string | null {
    if (!owner || !workspaceScope) return null;
    return this.read('localStorage', this.turnosSetupKey(owner, workspaceScope));
  }

  writeTurnosSetupProgress(owner: string, workspaceScope: string, value: string | null): boolean {
    if (!owner || !workspaceScope) return false;
    return this.write('localStorage', this.turnosSetupKey(owner, workspaceScope), value);
  }

  readGoogleOAuthReturn(owner: string): string | null {
    if (!owner) return null;
    return this.read('sessionStorage', this.googleOAuthReturnKey(owner));
  }

  writeGoogleOAuthReturn(owner: string, value: string | null): boolean {
    if (!owner) return false;
    return this.write('sessionStorage', this.googleOAuthReturnKey(owner), value);
  }

  listScheduleDrafts(owner: string): { clinicId: string; serialized: string }[] {
    if (!this.isBrowser || !owner) return [];
    const prefix = this.scheduleKey(owner, '');
    try {
      const storage = window.sessionStorage;
      const drafts: { clinicId: string; serialized: string }[] = [];
      for (let index = 0; index < storage.length; index++) {
        const key = storage.key(index);
        if (!key?.startsWith(prefix)) continue;
        const clinicId = key.slice(prefix.length);
        const serialized = storage.getItem(key);
        if (/^[1-9][0-9]{0,18}$/.test(clinicId) && serialized) drafts.push({ clinicId, serialized });
      }
      return drafts;
    } catch {
      return [];
    }
  }

  private patientKey(owner: string, contextId?: number): string { return `doctorchart_active_patient:${encodeURIComponent(owner)}${contextId === undefined ? '' : ':' + contextId}`; }

  private scheduleKey(owner: string, clinic: string): string {
    return `doctorchart_schedule_draft:${encodeURIComponent(owner)}:${encodeURIComponent(clinic)}`;
  }

  private turnosSetupKey(owner: string, workspaceScope: string): string {
    return `doctorchart_turnos_setup:${encodeURIComponent(owner)}:${encodeURIComponent(workspaceScope)}`;
  }

  private googleOAuthReturnKey(owner: string): string {
    return `doctorchart_google_oauth_return:${encodeURIComponent(owner)}`;
  }

  private read(kind: 'localStorage' | 'sessionStorage', key: string): string | null {
    if (!this.isBrowser) return null;
    try { return window[kind].getItem(key); } catch { return null; }
  }

  private write(kind: 'localStorage' | 'sessionStorage', key: string, value: string | null): boolean {
    if (!this.isBrowser) return false;
    try {
      if (value === null) window[kind].removeItem(key);
      else window[kind].setItem(key, value);
      return true;
    } catch { return false; }
  }
}
