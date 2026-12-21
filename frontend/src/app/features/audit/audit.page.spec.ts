import { TestBed, ComponentFixture } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AuditPage } from './audit.page';
import { AuditEntry } from './audit.api';
import { provideIsoDates } from '../../shared/iso-date-adapter';

const entry = (over: Partial<AuditEntry> = {}): AuditEntry => ({
  id: 1,
  entityType: 'CUSTOMER',
  entityId: 7,
  action: 'UPDATE',
  changedBy: 2,
  changedByName: 'Boss Person',
  changedAt: '2026-11-26T07:30:00Z',
  before: { name: 'Acme', creditLimit: 100, notes: 'old', tags: ['a'] },
  after: { name: 'Acme Corp', creditLimit: 100, phone: '555', tags: ['a', 'b'] },
  ...over,
});

describe('AuditPage', () => {
  let fixture: ComponentFixture<AuditPage>;
  let ctrl: HttpTestingController;

  async function setup() {
    TestBed.configureTestingModule({
      imports: [AuditPage],
      providers: [provideIsoDates(), provideHttpClient(), provideHttpClientTesting()],
    });
    ctrl = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AuditPage);
    await fixture.whenStable();
  }

  const el = () => fixture.nativeElement as HTMLElement;
  const flush = (rows: AuditEntry[], total = rows.length) =>
    ctrl
      .expectOne((r) => r.url === '/api/v1/audit')
      .flush({ content: rows, totalElements: total, number: 0, size: 50 });

  afterEach(() => ctrl.verify());

  it('showsDiffOfChangedFields', async () => {
    await setup();
    flush([entry()]);
    await fixture.whenStable();
    const row = el().querySelector('tbody tr')!;
    expect(row.textContent).toContain('11/26/2026 03:30 PM');
    expect(row.textContent).toContain('Boss Person');
    expect(row.textContent).toContain('CUSTOMER #7');
    expect(row.textContent).toContain('UPDATE');
    expect(el().querySelector('.diff')).toBeNull();

    (row.querySelector('button') as HTMLButtonElement).click();
    await fixture.whenStable();
    const rows = Array.from(el().querySelectorAll('.diff tbody tr'));
    const byField = (f: string) => rows.find((r) => r.querySelector('th')?.textContent === f)!;
    expect(byField('name').classList).toContain('changed');
    expect(byField('name').textContent).toContain('Acme');
    expect(byField('name').textContent).toContain('Acme Corp');
    expect(byField('creditLimit').classList).not.toContain('changed');
    expect(byField('notes').classList).toContain('removed');
    expect(byField('phone').classList).toContain('added');
    expect(byField('tags').classList).toContain('changed');
    expect(byField('tags').textContent).toContain('["a","b"]');
  });

  it('showsCreateAsAddedFields', async () => {
    await setup();
    flush([entry({ action: 'CREATE', before: null, after: { name: 'Acme' } })]);
    await fixture.whenStable();
    (el().querySelector('tbody tr button') as HTMLButtonElement).click();
    await fixture.whenStable();
    const rows = Array.from(el().querySelectorAll('.diff tbody tr'));
    expect(rows.length).toBe(1);
    expect(rows[0].classList).toContain('added');
  });

  it('sendsFiltersAndPagesAndShowsInventoryHint', async () => {
    await setup();
    expect(el().querySelector('app-hint')!.textContent).toContain(
      'Stock changes, receipts and cost resets are in the Inventory log, not here.',
    );
    ctrl.expectOne('/api/v1/audit?page=0&size=50').flush({
      content: [entry()],
      totalElements: 120,
      number: 0,
      size: 50,
    });
    await fixture.whenStable();

    const type = el().querySelector('select[name="entityType"]') as HTMLSelectElement;
    type.value = 'SALES_ORDER';
    type.dispatchEvent(new Event('change'));
    const id = el().querySelector('input[name="entityId"]') as HTMLInputElement;
    id.value = '12';
    id.dispatchEvent(new Event('input'));
    const from = el().querySelector('input[name="from"]') as HTMLInputElement;
    from.value = '11/01/2026';
    from.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    const reqs = ctrl.match((r) => r.url === '/api/v1/audit');
    const last = reqs[reqs.length - 1];
    expect(last.request.urlWithParams).toBe(
      '/api/v1/audit?entityType=SALES_ORDER&entityId=12&from=2026-11-01&page=0&size=50',
    );
    last.flush({ content: [], totalElements: 120, number: 0, size: 50 });
    await fixture.whenStable();

    const next = Array.from(el().querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Next'),
    )!;
    next.click();
    await fixture.whenStable();
    const paged = ctrl.expectOne((r) => r.url === '/api/v1/audit');
    expect(paged.request.params.get('page')).toBe('1');
    paged.flush({ content: [], totalElements: 120, number: 1, size: 50 });
  });

  it('does not reload while a typed date cannot be read', async () => {
    await setup();
    flush([entry()]);
    await fixture.whenStable();
    const from = el().querySelector<HTMLInputElement>('input[name=from]')!;
    from.value = '13/01/2026';
    from.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    ctrl.expectNone((r) => r.url === '/api/v1/audit');
    expect(el().querySelector('tbody tr')!.textContent).toContain('Boss Person');
  });
});
