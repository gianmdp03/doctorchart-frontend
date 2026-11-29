import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ThemeToggleComponent } from '../../shared/components/theme-toggle/theme-toggle.component';
import { FEATURE_FLAGS } from '../../core/config/feature-flags';

@Component({
  selector: 'app-public-booking-shell',
  imports: [RouterLink, ThemeToggleComponent],
  templateUrl: './public-booking-shell.component.html',
  styleUrl: './public-booking-shell.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PublicBookingShellComponent {
  readonly staffEnabled = FEATURE_FLAGS.STAFF_ENABLED;
  readonly showMyBookings = input(false);
  readonly inMyBookings = input(false);
}
