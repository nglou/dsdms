import { Component } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

/** A muted one-line screen hint with an info icon; the text is projected. */
@Component({
  selector: 'app-hint',
  imports: [MatIconModule],
  template: `<mat-icon aria-hidden="true">info</mat-icon><span><ng-content /></span>`,
  styles: `
    :host {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 8px 0;
      color: var(--mat-sys-on-surface-variant);
      font-size: 0.875rem;
    }
    mat-icon {
      flex: none;
      width: 18px;
      height: 18px;
      font-size: 18px;
    }
  `,
})
export class HintComponent {}
