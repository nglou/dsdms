import { TestBed, ComponentFixture } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MatDialogRef } from '@angular/material/dialog';
import { vi } from 'vitest';
import { CostResetDialogComponent } from './cost-reset-dialog.component';

describe('CostResetDialogComponent', () => {
  const close = vi.fn();
  let fixture: ComponentFixture<CostResetDialogComponent>;
  let ctrl: HttpTestingController;

  const el = () => fixture.nativeElement as HTMLElement;
  const save = () => el().querySelector<HTMLButtonElement>('button[type=submit]')!;
  async function type(name: string, value: string) {
    const input = el().querySelector<HTMLInputElement>(`input[name=${name}]`)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  }

  beforeEach(async () => {
    close.mockReset();
    TestBed.configureTestingModule({
      imports: [CostResetDialogComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MatDialogRef, useValue: { close } },
      ],
    });
    ctrl = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CostResetDialogComponent);
    await fixture.whenStable();
  });
  afterEach(() => ctrl.verify());

  it('showsHintAndSendsReset', async () => {
    expect(el().textContent).toContain('Use at go-live, or to correct a wrong receipt price.');
    expect(save().disabled).toBe(true);
    await type('avgCost', '58.0714');
    await type('reason', 'Go-live');
    save().click();
    const req = ctrl.expectOne('/api/v1/stock/cost-reset');
    expect(req.request.body).toEqual({ avgCost: 58.0714, reason: 'Go-live' });
    req.flush({});
    expect(close).toHaveBeenCalledWith('Average cost set.');
  });

  it('rejectsFiveDecimals', async () => {
    await type('avgCost', '58.07145');
    await type('reason', 'x');
    expect(save().disabled).toBe(true);
  });
});
