import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EncounterTemplateService } from './encounter-template.service';
import { environment } from '../../../environments/environment';

describe('EncounterTemplateService', () => {
  let service: EncounterTemplateService;
  let http: HttpTestingController;
  const baseUrl = `${environment.apiUrl}/workspace/encounter-templates`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(EncounterTemplateService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('posts template selection to the workspace encounter-templates endpoint', () => {
    service.select(42).subscribe((tpl) => expect(tpl.id).toBe(42));
    const req = http.expectOne(`${baseUrl}/42/select`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({});
    req.flush({ id: 42, selected: true });
  });

  it('posts reset-to-defaults with expectedVersion', () => {
    service.resetToDefaults(42, 3).subscribe((tpl) => expect(tpl.version).toBe(4));
    const req = http.expectOne(`${baseUrl}/42/reset-to-defaults`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ expectedVersion: 3 });
    req.flush({ id: 42, version: 4 });
  });
});
