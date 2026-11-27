import { TestBed, ComponentFixture } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { LoginPage } from './login.page';
import { AuthService } from '../../core/auth.service';
import { Me } from '../../core/models';

const me: Me = {
  id: 1,
  username: 'admin',
  fullName: 'A',
  roles: ['MANAGEMENT'],
  mustChangePassword: false,
};

describe('LoginPage', () => {
  const login = vi.fn();
  const navigateByUrl = vi.fn();
  let fixture: ComponentFixture<LoginPage>;

  async function setup(returnUrl: string | null = null) {
    login.mockReset();
    navigateByUrl.mockReset();
    TestBed.configureTestingModule({
      imports: [LoginPage],
      providers: [
        { provide: AuthService, useValue: { login } },
        { provide: Router, useValue: { navigateByUrl } },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParamMap: convertToParamMap(returnUrl ? { returnUrl } : {}) },
          },
        },
      ],
    });
    fixture = TestBed.createComponent(LoginPage);
    await fixture.whenStable();
  }

  const el = () => fixture.nativeElement as HTMLElement;

  async function submit(username = 'admin', password = 'secret') {
    const user = el().querySelector<HTMLInputElement>('input[name=username]')!;
    const pass = el().querySelector<HTMLInputElement>('input[name=password]')!;
    user.value = username;
    user.dispatchEvent(new Event('input'));
    pass.value = password;
    pass.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    el().querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    await fixture.whenStable();
  }

  it('submits the form values to login and goes to /', async () => {
    await setup();
    login.mockReturnValue(of(me));
    await submit('admin', 'secret');
    expect(login).toHaveBeenCalledWith('admin', 'secret');
    expect(navigateByUrl).toHaveBeenCalledWith('/');
  });

  it('shows the server detail on 401', async () => {
    await setup();
    login.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 401,
            error: { status: 401, code: 'BAD_CREDENTIALS', detail: 'Invalid username or password.' },
          }),
      ),
    );
    await submit();
    expect(el().querySelector('[role=alert]')?.textContent).toContain(
      'Invalid username or password.',
    );
    expect(navigateByUrl).not.toHaveBeenCalled();
  });

  it.each([
    ['/users', '/users'],
    ['/users?tab=1', '/users?tab=1'],
    ['//evil.example.com', '/'],
    ['/\\evil.example.com', '/'],
    ['https://evil.example.com', '/'],
    ['users', '/'],
  ])('returnUrl %s navigates to %s', async (returnUrl, expected) => {
    await setup(returnUrl);
    login.mockReturnValue(of(me));
    await submit();
    expect(navigateByUrl).toHaveBeenCalledWith(expected);
  });
});
