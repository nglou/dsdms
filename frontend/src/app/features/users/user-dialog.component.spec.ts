import { TestBed, ComponentFixture } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { UserDialogComponent } from './user-dialog.component';
import { UsersApi, UserResponse } from './users.api';
import { problem } from '../../../testing/fixtures';

const existing: UserResponse = {
  id: 5,
  username: 'ann',
  fullName: 'Ann Reyes',
  roles: ['SALES'],
  active: true,
  mustChangePassword: false,
  lastLoginAt: null,
  version: 3,
};

describe('UserDialogComponent', () => {
  const create = vi.fn();
  const update = vi.fn();
  const close = vi.fn();
  let fixture: ComponentFixture<UserDialogComponent>;

  async function setup(data: { user?: UserResponse }) {
    TestBed.configureTestingModule({
      imports: [UserDialogComponent],
      providers: [
        { provide: UsersApi, useValue: { create, update } },
        { provide: MatDialogRef, useValue: { close } },
        { provide: MAT_DIALOG_DATA, useValue: data },
      ],
    });
    fixture = TestBed.createComponent(UserDialogComponent);
    await fixture.whenStable();
  }

  const el = () => fixture.nativeElement as HTMLElement;
  const submit = () => el().querySelector<HTMLButtonElement>('button[type=submit]')!;
  const usernameField = () => el().querySelector('mat-form-field:has(input[name=username])')!;

  async function type(name: string, value: string) {
    const input = el().querySelector<HTMLInputElement>(`input[name=${name}]`)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  }

  async function tick(role: string) {
    el().querySelector<HTMLInputElement>(`input[type=checkbox][name=role-${role}]`)!.click();
    await fixture.whenStable();
  }

  async function fillCreate(roles: string[]) {
    await type('username', 'newguy');
    await type('fullName', 'New Guy');
    await type('initialPassword', 'Diesel-Truck-42');
    for (const r of roles) {
      await tick(r);
    }
  }

  beforeEach(() => {
    create.mockReset();
    update.mockReset();
    close.mockReset();
  });

  it('offers the five roles in order', async () => {
    await setup({});
    const names = Array.from(el().querySelectorAll('input[type=checkbox]')).map((i) =>
      i.getAttribute('name'),
    );
    expect(names).toEqual([
      'role-SALES',
      'role-DELIVERY',
      'role-PAYMENTS',
      'role-INVENTORY',
      'role-MANAGEMENT',
    ]);
  });

  it('disables submit until a role is ticked', async () => {
    await setup({});
    await fillCreate([]);
    expect(submit().disabled).toBe(true);
    await tick('SALES');
    expect(submit().disabled).toBe(false);
  });

  it('disables submit when the initial password is shorter than 8 characters', async () => {
    await setup({});
    await fillCreate(['SALES']);
    await type('initialPassword', 'short');
    expect(submit().disabled).toBe(true);
  });

  it('creates a user and closes with a message', async () => {
    create.mockReturnValue(of(existing));
    await setup({});
    await fillCreate(['SALES', 'MANAGEMENT']);
    submit().click();
    await fixture.whenStable();
    expect(create).toHaveBeenCalledWith({
      username: 'newguy',
      fullName: 'New Guy',
      roles: ['SALES', 'MANAGEMENT'],
      initialPassword: 'Diesel-Truck-42',
    });
    expect(close).toHaveBeenCalledWith('User created.');
  });

  it('shows USERNAME_TAKEN on the username field', async () => {
    create.mockReturnValue(problem(409, 'USERNAME_TAKEN', 'Username is already taken.'));
    await setup({});
    await fillCreate(['SALES']);
    submit().click();
    await fixture.whenStable();
    expect(usernameField().textContent).toContain('Username is already taken.');
    expect(close).not.toHaveBeenCalled();
  });

  it('shows INVALID_USERNAME on the username field', async () => {
    create.mockReturnValue(problem(400, 'INVALID_USERNAME', 'Use letters and digits only.'));
    await setup({});
    await fillCreate(['SALES']);
    submit().click();
    await fixture.whenStable();
    expect(usernameField().textContent).toContain('Use letters and digits only.');
  });

  it('edit mode: username read-only, update sends version', async () => {
    update.mockReturnValue(of({ ...existing, version: 4 }));
    await setup({ user: existing });
    const username = el().querySelector<HTMLInputElement>('input[name=username]')!;
    expect(username.readOnly).toBe(true);
    expect(username.value).toBe('ann');
    await type('fullName', 'Ann R. Reyes');
    submit().click();
    await fixture.whenStable();
    expect(update).toHaveBeenCalledWith(5, {
      fullName: 'Ann R. Reyes',
      roles: ['SALES'],
      active: true,
      version: 3,
    });
    expect(close).toHaveBeenCalledWith('User updated.');
  });

  it('shows LAST_MANAGER as a dialog error', async () => {
    update.mockReturnValue(problem(409, 'LAST_MANAGER'));
    await setup({ user: existing });
    submit().click();
    await fixture.whenStable();
    expect(el().textContent).toContain('At least one active Management user must remain.');
    expect(close).not.toHaveBeenCalled();
  });

  it('shows STALE_VERSION as a dialog error', async () => {
    update.mockReturnValue(problem(409, 'STALE_VERSION'));
    await setup({ user: existing });
    submit().click();
    await fixture.whenStable();
    expect(el().textContent).toContain('Someone else changed this user. Reload and try again.');
  });

  it('shows the password with a toggle that does not submit, and the hint wraps cleanly', async () => {
    await setup({});
    await fillCreate(['SALES']);
    const input = el().querySelector<HTMLInputElement>('input[name=initialPassword]')!;
    const toggle = el().querySelector<HTMLButtonElement>('app-password-toggle button')!;
    expect(input.type).toBe('password');
    toggle.click();
    await fixture.whenStable();
    expect(input.type).toBe('text');
    expect(input.value).toBe('Diesel-Truck-42');
    expect(create).not.toHaveBeenCalled();
    expect(
      el()
        .querySelector('mat-form-field:has(input[name=initialPassword])')!
        .querySelector('.mat-mdc-form-field-subscript-dynamic-size'),
    ).not.toBeNull();
  });

  it('edit mode has no password toggle', async () => {
    await setup({ user: existing });
    expect(el().querySelector('app-password-toggle')).toBeNull();
  });
});
