import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { vi } from 'vitest';
import { ReasonDialogComponent } from './reason-dialog.component';

describe('ReasonDialogComponent', () => {
  it('submittingTheFormClosesWithTheTrimmedReason', async () => {
    const close = vi.fn();
    TestBed.configureTestingModule({
      imports: [ReasonDialogComponent],
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: { title: 'Cancel order', confirmLabel: 'Cancel order' } },
        { provide: MatDialogRef, useValue: { close } },
      ],
    });
    const fixture = TestBed.createComponent(ReasonDialogComponent);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const area = el.querySelector('textarea')!;
    area.value = '  customer rang to cancel  ';
    area.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    // A native submit event is what the browser raises for the submit button; ngSubmit must handle it.
    const submit = new Event('submit', { cancelable: true });
    el.querySelector('form')!.dispatchEvent(submit);
    await fixture.whenStable();
    expect(close).toHaveBeenCalledWith('customer rang to cancel');
    expect(submit.defaultPrevented).toBe(true);
  });
});
