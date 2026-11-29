import { expect, Page } from '@playwright/test';

export const MANAGER_USER = process.env['E2E_MANAGER_USER'] ?? '';
export const MANAGER_PASSWORD = process.env['E2E_MANAGER_PASSWORD'] ?? '';

/** A username unique per run, so the specs work on any database. */
export function uniqueUsername(): string {
  return `e2e-${Date.now()}`;
}

export function requireManager(): { user: string; password: string } {
  if (!MANAGER_USER || !MANAGER_PASSWORD) {
    throw new Error('Set E2E_MANAGER_USER and E2E_MANAGER_PASSWORD (see e2e/README.md).');
  }
  return { user: MANAGER_USER, password: MANAGER_PASSWORD };
}

/** Fills the login form and submits; does not wait for a particular landing page. */
export async function login(page: Page, user: string, password: string): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('Username').fill(user);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

export interface NewUser {
  username: string;
  fullName: string;
  roles: string[];
  initialPassword: string;
}

/** Drives Users -> New user as a signed-in MANAGEMENT user; ends with the user in the table. */
export async function createUserViaUi(page: Page, u: NewUser): Promise<void> {
  await page.getByRole('link', { name: 'Users' }).click();
  await expect(page).toHaveURL(/\/users$/);
  await page.getByRole('button', { name: 'New user' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Username').fill(u.username);
  await dialog.getByLabel('Full name').fill(u.fullName);
  await dialog.getByLabel('Initial password').fill(u.initialPassword);
  for (const role of u.roles) {
    await dialog.getByRole('checkbox', { name: role }).check();
  }
  await dialog.getByRole('button', { name: 'Create user' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('row', { name: new RegExp(u.username) })).toBeVisible();
}

export async function signOut(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page).toHaveURL(/\/login$/);
}
