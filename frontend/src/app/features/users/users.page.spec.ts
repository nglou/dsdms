import { TestBed, ComponentFixture } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { UsersPage } from './users.page';
import { UsersApi, UserResponse } from './users.api';
import { UserDialogComponent } from './user-dialog.component';

const user = (over: Partial<UserResponse>): UserResponse => ({
  id: 1,
  username: 'ann',
  fullName: 'Ann Reyes',
  roles: ['SALES', 'DELIVERY'],
  active: true,
  mustChangePassword: false,
  lastLoginAt: null,
  version: 0,
  ...over,
});

describe('UsersPage', () => {
  const list = vi.fn();
  const open = vi.fn();
  const snack = vi.fn();
  let fixture: ComponentFixture<UsersPage>;

  const page = (content: UserResponse[], totalElements = content.length) =>
    of({ content, totalElements, number: 0, size: 50 });

  async function create() {
    TestBed.configureTestingModule({
      imports: [UsersPage],
      providers: [
        { provide: UsersApi, useValue: { list } },
        { provide: MatSnackBar, useValue: { open: snack } },
      ],
    });
    TestBed.overrideProvider(MatDialog, { useValue: { open } });
    fixture = TestBed.createComponent(UsersPage);
    await fixture.whenStable();
  }

  const el = () => fixture.nativeElement as HTMLElement;
  const newUserButton = () =>
    Array.from(el().querySelectorAll('button')).find((b) => b.textContent?.includes('New user'))!;

  beforeEach(() => {
    list.mockReset();
    open.mockReset();
    snack.mockReset();
    open.mockReturnValue({ afterClosed: () => of(undefined) });
  });

  it('renders a row per user with role chips and last login', async () => {
    list.mockReturnValue(
      page([
        user({ lastLoginAt: '2026-11-26T16:30:00Z' }),
        user({
          id: 2,
          username: 'bob',
          fullName: 'Bob Cruz',
          roles: ['MANAGEMENT'],
          active: false,
        }),
      ]),
    );
    await create();
    const rows = el().querySelectorAll('tr.mat-mdc-row');
    expect(rows.length).toBe(2);
    expect(rows[0].textContent).toContain('ann');
    expect(rows[0].textContent).toContain('Ann Reyes');
    expect(rows[0].querySelectorAll('mat-chip').length).toBe(2);
    expect(rows[0].textContent).toContain('SALES');
    // 16:30 UTC is 00:30 the next day at +0800
    expect(rows[0].textContent).toContain('11/27/2026 12:30 AM');
    expect(rows[1].textContent).toContain('Never');
    expect(list).toHaveBeenCalledWith(undefined, true);
  });

  it('says when only the first rows are shown', async () => {
    list.mockReturnValue(page([user({})], 120));
    await create();
    expect(el().textContent).toContain('Showing first 1 of 120 — refine the search.');
  });

  it('opens the create dialog from "+ New user"', async () => {
    list.mockReturnValue(page([]));
    await create();
    newUserButton().click();
    expect(open).toHaveBeenCalledWith(UserDialogComponent, expect.objectContaining({ data: {} }));
  });

  it('reloads and confirms after a dialog succeeds', async () => {
    list.mockReturnValue(page([user({})]));
    open.mockReturnValue({ afterClosed: () => of('User created.') });
    await create();
    newUserButton().click();
    await fixture.whenStable();
    expect(snack).toHaveBeenCalledWith('User created.', 'Dismiss', expect.anything());
    expect(list).toHaveBeenCalledTimes(2);
  });
});
