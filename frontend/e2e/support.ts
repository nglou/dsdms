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

/** `10,000 L` / `₱316,250.00` / `5,000` -> the number in it. */
export function numberIn(text: string | null): number {
  return Number((text ?? '').replace(/[^0-9.-]/g, ''));
}

/** Whole litres as the screens print them, without the unit: `10,000`. */
export function grouped(litres: number): string {
  return litres.toLocaleString('en-US');
}

export interface StockFigures {
  onHand: number;
  committed: number;
  available: number;
}

/** Reads the totals on the Inventory screen (go to /inventory first). */
export async function readStock(page: Page): Promise<StockFigures> {
  await page.goto('/inventory');
  const totals = page.getByRole('region', { name: 'Stock totals' });
  const figure = async (label: string): Promise<number> => {
    const value = totals
      .locator('div', { has: page.locator('.label', { hasText: new RegExp(`^${label}$`) }) })
      .locator('.value');
    await expect(value).toBeVisible();
    return numberIn(await value.textContent());
  };
  return {
    onHand: await figure('On hand'),
    committed: await figure('Committed'),
    available: await figure('Available'),
  };
}

/** Management sets a base price effective now when the database has none (a fresh install). */
export async function ensureBasePrice(page: Page, price = '60.00'): Promise<void> {
  await page.goto('/prices');
  await expect(page.getByRole('heading', { name: 'Base price and cost' })).toBeVisible();
  const none = page.getByText('No base price has been set yet.');
  if (await none.isVisible()) {
    await page.getByRole('button', { name: 'Change price' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Price per litre (₱)').fill(price);
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(dialog).toBeHidden();
    await expect(none).toBeHidden();
  }
}

/** Creates a customer from the "+ New customer" dialog of the New order screen. */
export async function createCustomerInDialog(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: '+ New customer' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Name', { exact: true }).fill(name);
  await dialog.getByLabel('Label', { exact: true }).fill('Plant 1');
  await dialog.getByLabel('Address', { exact: true }).fill('1 Depot Road, Batangas');
  await dialog.getByRole('button', { name: 'Create customer' }).click();
  await expect(dialog).toBeHidden();
}
