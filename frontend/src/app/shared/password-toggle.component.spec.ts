import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PasswordToggleComponent } from './password-toggle.component';

@Component({
  imports: [PasswordToggleComponent],
  template: `<input #pw type="password" /><app-password-toggle [input]="pw" />`,
})
class HostComponent {}

describe('PasswordToggleComponent', () => {
  it('starts hidden and toggles the input type and label', async () => {
    const fixture = TestBed.createComponent(HostComponent);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const input = el.querySelector('input')!;
    const button = el.querySelector('button')!;

    expect(button.getAttribute('type')).toBe('button');
    expect(input.type).toBe('password');
    expect(button.getAttribute('aria-label')).toBe('Show password');
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(button.textContent).toContain('visibility');

    input.value = 'secret';
    button.click();
    await fixture.whenStable();
    expect(input.type).toBe('text');
    expect(input.value).toBe('secret');
    expect(button.getAttribute('aria-label')).toBe('Hide password');
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.textContent).toContain('visibility_off');

    button.click();
    await fixture.whenStable();
    expect(input.type).toBe('password');
  });
});
