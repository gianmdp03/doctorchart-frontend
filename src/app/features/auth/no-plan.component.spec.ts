import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { NoPlanComponent } from './no-plan.component';
import { AuthService } from '../../core/services/auth.service';
import { signal } from '@angular/core';

describe('No plan account screen', () => {
 const auth = {refreshPlan: vi.fn(), hasDoctorchartPlan: vi.fn(), signOut: vi.fn()};
 let component: NoPlanComponent;
 let navigate: ReturnType<typeof vi.spyOn>;
 beforeEach(() => {
  vi.clearAllMocks(); auth.signOut.mockResolvedValue({ error: null }); auth.refreshPlan.mockResolvedValue(undefined); auth.hasDoctorchartPlan.mockReturnValue(false);
  TestBed.configureTestingModule({imports:[NoPlanComponent],providers:[provideRouter([]),{provide:AuthService,useValue:auth},
   {provide:ActivatedRoute,useValue:{snapshot:{queryParamMap:convertToParamMap({returnUrl:'/patients/42'})}}}]});
  navigate=vi.spyOn(TestBed.inject(Router),'navigateByUrl').mockResolvedValue(true);
  component=TestBed.createComponent(NoPlanComponent).componentInstance;
 });
 it('explains the missing plan without automatically leaving DoctorChart', () => {
  const fixture=TestBed.createComponent(NoPlanComponent); fixture.detectChanges();
  expect(fixture.nativeElement.textContent).toContain('Iniciaste sesión correctamente');
  expect(fixture.nativeElement.querySelector('a').textContent).toContain('Ver planes de DoctorChart');
  expect(fixture.nativeElement.querySelector('a').getAttribute('href')).toBe('/pricing');
  const backupLink = Array.from(fixture.nativeElement.querySelectorAll('a') as NodeListOf<HTMLAnchorElement>)
    .find(link => link.textContent?.includes('Exportar copia de seguridad'));
  expect(backupLink?.getAttribute('href')).toBe('/account/backup');
  expect(navigate).not.toHaveBeenCalled();
  expect(auth.refreshPlan).not.toHaveBeenCalled();
 });
 it('keeps the session and explains that the plan is still inactive', async () => {
  await component.checkPlan();
  expect(component.message()).toContain('Todavía no tenés un plan activo');
  expect(auth.signOut).not.toHaveBeenCalled(); expect(navigate).not.toHaveBeenCalled();
 });
 it('continues the requested clinical route after refreshing an active plan', async () => {
  auth.hasDoctorchartPlan.mockReturnValue(true); await component.checkPlan();
  expect(navigate).toHaveBeenCalledWith('/patients/42',{onSameUrlNavigation:'reload'});
 });
 it('offers access after a background activation without navigating or requesting another token', async () => {
  const plan = signal(false); auth.hasDoctorchartPlan.mockImplementation(() => plan());
  const fixture=TestBed.createComponent(NoPlanComponent); fixture.detectChanges();
  plan.set(true); fixture.detectChanges();
  expect(fixture.nativeElement.textContent).toContain('Tu acceso ya está disponible');
  expect(fixture.nativeElement.textContent).toContain('Continuar a DoctorChart');
  expect(fixture.nativeElement.textContent).not.toContain('Tu cuenta no tiene un plan');
  expect(navigate).not.toHaveBeenCalled();
  await fixture.componentInstance.checkPlan();
  expect(auth.refreshPlan).not.toHaveBeenCalled();
  expect(navigate).toHaveBeenCalledWith('/patients/42',{onSameUrlNavigation:'reload'});
 });
 it('uses dashboard rather than an external return URL', async () => {
  Object.defineProperty(TestBed.inject(ActivatedRoute).snapshot, 'queryParamMap', {value:convertToParamMap({returnUrl:'//external.test'})});
  auth.hasDoctorchartPlan.mockReturnValue(true); await component.checkPlan();
  expect(navigate).toHaveBeenCalledWith('/dashboard',{onSameUrlNavigation:'reload'});
 });
 it('shows a retry message on a network failure without losing the session', async () => {
  auth.refreshPlan.mockRejectedValue(new Error('offline')); await component.checkPlan();
  expect(component.message()).toContain('No pudimos verificar'); expect(component.busy()).toBe(false);
  expect(auth.signOut).not.toHaveBeenCalled();
 });
 it('prevents duplicate refresh requests', async () => {
  let finish!:()=>void; auth.refreshPlan.mockImplementation(()=>new Promise<void>(resolve=>finish=resolve));
  const request=component.checkPlan(); await component.checkPlan();
  expect(auth.refreshPlan).toHaveBeenCalledOnce(); finish(); await request;
 });
 it('allows signing out and returning to login', async () => {
  await component.signOut(); expect(auth.signOut).toHaveBeenCalledOnce(); expect(navigate).toHaveBeenCalledWith('/login');
 });
 it('keeps the page when clicking logout returns an Auth error and allows retry', async () => {
  const fixture=TestBed.createComponent(NoPlanComponent); fixture.detectChanges();
  auth.signOut.mockResolvedValue({error:new Error('offline')});
  fixture.nativeElement.querySelector('button.logout').click(); await fixture.whenStable(); fixture.detectChanges();
  expect(navigate).not.toHaveBeenCalled();
  expect(fixture.componentInstance.message()).toContain('No pudimos cerrar');
  expect(fixture.nativeElement.querySelector('button.logout').disabled).toBe(false);
  auth.signOut.mockResolvedValue({error:null});
  fixture.nativeElement.querySelector('button.logout').click(); await fixture.whenStable();
  expect(navigate).toHaveBeenCalledWith('/login');
 });
});
