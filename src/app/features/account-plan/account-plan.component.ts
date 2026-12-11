import { isPlatformBrowser } from '@angular/common';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, PLATFORM_ID, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { formatInstant } from '../../core/date/user-time-zone';
import { AuthService } from '../../core/services/auth.service';

interface PlanPayment {
  amount: number;
  currency: string;
  tier: string;
  days: number;
  paidAt: string;
  upgrade: boolean;
}

interface CatalogOption {
  id: number;
  module: string;
  tier: string;
  days: number;
  price: number | null;
  action: 'BUY' | 'RENEW' | 'UPGRADE' | 'LOCKED';
}

const tierLabels: Record<string, string> = {
  BASIC: 'Básico', PRO: 'Pro', UNLIMITED: 'Ilimitado', FREE_TRIAL: 'Prueba gratuita', ENTERPRISE: 'Enterprise',
};

@Component({
  selector: 'app-account-plan',
  imports: [RouterLink],
  templateUrl: './account-plan.component.html',
  styleUrls: ['../../shared/customer-account/account.css', './account-plan.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountPlanComponent {
  private readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);
  private readonly destroy = inject(DestroyRef);
  private readonly api = new URL('/api/billing/', environment.apiUrl).href;
  private readonly owner = this.auth.currentUser()?.id;
  private readonly latestPayment = signal<PlanPayment | null>(null);
  private readonly availablePlans = signal<CatalogOption[]>([]);
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private retryCount = 0;
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly onResume = () => {
    if (this.destroy.destroyed || !this.sessionMatches() || this.loading()) return;
    if (this.billingUnavailable() || this.catalogUnavailable()) {
      this.retryCount = 0;
      void this.load(true);
    }
  };

  protected readonly loading = signal(true);
  protected readonly billingUnavailable = signal(false);
  protected readonly catalogUnavailable = signal(false);
  protected readonly sessionMatches = computed(() => !!this.owner && this.auth.currentUser()?.id === this.owner);
  protected readonly payment = computed(() => this.sessionMatches() ? this.latestPayment() : null);
  protected readonly module = computed(() => this.sessionMatches() ? this.auth.doctorchartModule() : null);
  protected readonly planActive = computed(() => {
    const plan = this.module();
    return plan?.active === true && plan.notExpired && !!plan.tier && !!tierLabels[plan.tier];
  });
  protected readonly daysLeft = computed(() => this.planActive() ? this.auth.daysRemaining() : 0);
  protected readonly alternatives = computed(() => {
    if (!this.sessionMatches()) return [];
    const options = new Map<string, CatalogOption>();
    for (const plan of [...this.availablePlans()].sort((a, b) => a.days - b.days)) {
      if (plan.module === 'doctorchart' && (plan.action === 'BUY' || plan.action === 'UPGRADE') &&
          plan.tier !== this.auth.doctorchartPlanTier() && !options.has(plan.tier) &&
          plan.price != null && plan.price > 0) {
        options.set(plan.tier, plan);
      }
    }
    return [...options.values()];
  });

  constructor() {
    if (this.isBrowser) {
      window.addEventListener('online', this.onResume);
      window.addEventListener('focus', this.onResume);
      this.destroy.onDestroy(() => {
        if (this.retryTimer) clearTimeout(this.retryTimer);
        window.removeEventListener('online', this.onResume);
        window.removeEventListener('focus', this.onResume);
      });
      void this.load();
    }
  }

  private scheduleSilentRetry(): void {
    if (!this.isBrowser || this.destroy.destroyed || this.retryCount >= 12) return;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    const delays = [2_000, 4_000, 8_000, 15_000, 30_000];
    const delay = delays[Math.min(this.retryCount, delays.length - 1)];
    this.retryCount += 1;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      if (!this.destroy.destroyed && this.sessionMatches() && (this.billingUnavailable() || this.catalogUnavailable())) {
        void this.load(true);
      }
    }, delay);
  }

  protected async load(silent = false): Promise<void> {
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    if (!silent) {
      this.retryCount = 0;
      this.loading.set(true);
      this.billingUnavailable.set(false);
      this.catalogUnavailable.set(false);
      this.latestPayment.set(null);
      this.availablePlans.set([]);
    }

    const token = this.auth.getAccessToken();
    if (!token || !this.sessionMatches()) {
      this.billingUnavailable.set(true);
      this.catalogUnavailable.set(true);
      this.loading.set(false);
      return;
    }

    const options = { headers: new HttpHeaders({ Authorization: 'Bearer ' + token }), transferCache: false };
    const [payment, catalog] = await Promise.allSettled([
      firstValueFrom(this.http.get<PlanPayment | null>(this.api + 'account/doctorchart/payment', options)),
      firstValueFrom(this.http.get<CatalogOption[]>(this.api + 'plans/contextual', options)),
    ]);
    if (this.destroy.destroyed || !this.sessionMatches()) return;
    if (payment.status === 'fulfilled') {
      this.latestPayment.set(payment.value);
      this.billingUnavailable.set(false);
    } else {
      this.billingUnavailable.set(true);
    }
    if (catalog.status === 'fulfilled') {
      this.availablePlans.set(catalog.value);
      this.catalogUnavailable.set(false);
    } else {
      this.catalogUnavailable.set(true);
    }
    this.loading.set(false);
    if (this.billingUnavailable() || this.catalogUnavailable()) {
      this.scheduleSilentRetry();
    } else {
      this.retryCount = 0;
    }
  }

  protected tierName(tier: string): string {
    return tierLabels[tier] ?? tier;
  }

  protected date(value: string): string {
    return formatInstant(value, false);
  }

  protected money(amount: number, currency: string): string {
    if (!Number.isFinite(amount) || !/^[A-Z]{3}$/.test(currency)) return 'Importe no disponible';
    return new Intl.NumberFormat('es-AR', { style: 'currency', currency, currencyDisplay: 'code' }).format(amount);
  }
}
