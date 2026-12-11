import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { NgIconComponent, provideIcons } from '@ng-icons/core';
import { lucideAlertCircle, lucideCheckCircle2, lucideLoader2, lucideVideo } from '@ng-icons/lucide';
import { firstValueFrom } from 'rxjs';
import { GoogleMeetService } from '../../core/services/google-meet.service';
import { InteractionStatusService } from '../../core/services/interaction-status.service';
import { httpErrorMessage } from '../../core/utils/user-error';

type CallbackState = 'processing' | 'success' | 'cancelled' | 'error';

@Component({
  selector: 'app-google-callback-page',
  imports: [RouterLink, NgIconComponent],
  providers: [
    provideIcons({
      lucideAlertCircle,
      lucideCheckCircle2,
      lucideLoader2,
      lucideVideo,
    }),
  ],
  templateUrl: './google-callback-page.component.html',
  styleUrl: './google-callback-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GoogleCallbackPageComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly googleMeet = inject(GoogleMeetService);
  private readonly interaction = inject(InteractionStatusService);

  readonly state = signal<CallbackState>('processing');
  readonly connectedEmail = signal<string>('');
  readonly errorMessage = signal<string>('');
  readonly retrying = signal(false);

  async ngOnInit(): Promise<void> {
    const params = this.route.snapshot.queryParamMap;
    const oauthError = params.get('error');
    const code = params.get('code')?.trim() ?? '';
    const oauthState = params.get('state')?.trim() ?? '';

    if (oauthError) {
      if (oauthError === 'access_denied') {
        this.state.set('cancelled');
      } else {
        this.state.set('error');
        this.errorMessage.set('Google no pudo autorizar la vinculación. Intentá nuevamente desde Consultorios y teleconsulta.');
      }
      return;
    }

    if (!code || !oauthState) {
      this.state.set('error');
      this.errorMessage.set('El enlace de retorno de Google está incompleto o venció. Iniciá la vinculación nuevamente.');
      return;
    }

    try {
      const status = await firstValueFrom(this.googleMeet.completeOAuth(code, oauthState));
      this.connectedEmail.set(status.email ?? '');
      this.state.set('success');
      this.interaction.notifySuccess(
        status.email
          ? `Cuenta de Google (${status.email}) vinculada para teleconsultas.`
          : 'Cuenta de Google vinculada para teleconsultas.',
      );
      await this.router.navigate(['/clinics'], { replaceUrl: true });
    } catch (error) {
      this.state.set('error');
      this.errorMessage.set(
        httpErrorMessage(
          error,
          'No pudimos completar la vinculación con Google. Verificá que hayas aceptado el permiso de Google Meet e intentá nuevamente.',
        ),
      );
    }
  }

  async retryConnect(): Promise<void> {
    if (this.retrying()) return;
    this.retrying.set(true);
    this.errorMessage.set('');
    try {
      const response = await firstValueFrom(this.googleMeet.startOAuth());
      if (typeof window !== 'undefined' && response.authUrl) {
        window.location.assign(response.authUrl);
      }
    } catch (error) {
      this.retrying.set(false);
      this.state.set('error');
      this.errorMessage.set(
        httpErrorMessage(error, 'No pudimos iniciar nuevamente la vinculación con Google.'),
      );
    }
  }
}
