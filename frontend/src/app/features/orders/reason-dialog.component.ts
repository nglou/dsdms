import { Component, inject } from '@angular/core';
import { FormControl, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';

export interface ReasonDialogData {
  title: string;
  confirmLabel: string;
  /** Shown above the field, e.g. what will happen. */
  message?: string;
}

const MAX_REASON = 500;

/** Asks for a reason (cancel, return, undo delivery). Closes with the trimmed reason; the caller sends it. */
@Component({
  selector: 'app-reason-dialog',
  imports: [FormsModule, ReactiveFormsModule, MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule],
  templateUrl: './reason-dialog.component.html',
  styles: `
    .full {
      width: 100%;
    }
  `,
})
export class ReasonDialogComponent {
  private readonly ref = inject<MatDialogRef<ReasonDialogComponent, string>>(MatDialogRef);
  protected readonly data = inject<ReasonDialogData>(MAT_DIALOG_DATA);

  protected readonly reason = new FormControl('', {
    nonNullable: true,
    validators: [
      (c) => (String(c.value).trim() ? null : { required: true }),
      Validators.maxLength(MAX_REASON),
    ],
  });
  protected readonly max = MAX_REASON;

  protected submit(): void {
    if (this.reason.valid) {
      this.ref.close(this.reason.value.trim());
    }
  }
}
