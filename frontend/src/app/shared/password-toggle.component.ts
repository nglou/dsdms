import { Component, input, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

/**
 * Eye button that shows or hides the password typed into the given input.
 * Place it as a suffix: `<input #pw matInput type="password" /> <app-password-toggle matSuffix [input]="pw" />`.
 */
@Component({
  selector: 'app-password-toggle',
  imports: [MatButtonModule, MatIconModule],
  template: `
    <button
      mat-icon-button
      type="button"
      [attr.aria-label]="shown() ? 'Hide password' : 'Show password'"
      [attr.aria-pressed]="shown()"
      (click)="toggle()"
    >
      <mat-icon>{{ shown() ? 'visibility_off' : 'visibility' }}</mat-icon>
    </button>
  `,
})
export class PasswordToggleComponent {
  readonly input = input.required<HTMLInputElement>();
  protected readonly shown = signal(false);

  protected toggle(): void {
    this.shown.update((s) => !s);
    this.input().type = this.shown() ? 'text' : 'password';
  }
}
