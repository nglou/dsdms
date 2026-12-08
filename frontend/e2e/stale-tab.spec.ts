import { expect, test } from '@playwright/test';
import { login, requireManager } from './support';

test('stale tab reloads', async ({ page, baseURL }) => {
  const manager = requireManager();
  const baseHost = new URL(baseURL!).host;
  const foreignHosts = new Set<string>();
  page.on('request', (req) => {
    const url = new URL(req.url());
    if (url.protocol.startsWith('http') && url.host !== baseHost) foreignHosts.add(url.host);
  });

  await login(page, manager.user, manager.password);
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();

  // Lazy chunks are named chunk-<hash>.js by both `ng build` and `ng serve`. Fail them (as
  // after an upgrade removed the old hashes) until the page starts the reload; the reloaded
  // page must then load them normally, so the 404s stop at the first document navigation.
  let stale = true;
  await page.route('**/chunk-*.js', (route) =>
    stale ? route.fulfill({ status: 404 }) : route.continue(),
  );
  page.on('framenavigated', (frame) => {
    if (frame === page.mainFrame()) stale = false;
  });
  const reloaded = page.waitForEvent('load');
  await page.getByRole('link', { name: 'Users' }).click();
  await reloaded;

  await expect(page).toHaveURL(/\/users$/);
  await expect(page.getByRole('table')).toBeVisible();
  expect([...foreignHosts]).toEqual([]);
});
