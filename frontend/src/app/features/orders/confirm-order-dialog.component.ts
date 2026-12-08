import { Component, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { ApprovalPanelComponent } from './approval-panel.component';
import { OrderResponse } from './orders.api';

/** Closing result when the order changed under the dialog: the page reloads it. */
export const STALE = 'STALE';

export interface ConfirmOrderDialogData {
  order: OrderResponse;
}

/** Management confirms a NEW order: fresh quote and figures, optional own price. Closes with the updated order. */
@Component({
  selector: 'app-confirm-order-dialog',
  imports: [MatDialogModule, MatButtonModule, ApprovalPanelComponent],
  template: `
    <mat-dialog-content>
      <app-approval-panel mode="confirm" [order]="data.order" (done)="ref.close($event)" (stale)="ref.close(STALE)" />
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" mat-dialog-close>Back</button>
    </mat-dialog-actions>
  `,
})
export class ConfirmOrderDialogComponent {
  protected readonly STALE = STALE;
  protected readonly data = inject<ConfirmOrderDialogData>(MAT_DIALOG_DATA);
  protected readonly ref =
    inject<MatDialogRef<ConfirmOrderDialogComponent, OrderResponse | typeof STALE>>(MatDialogRef);
}
