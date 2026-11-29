import { handleNavigationError } from './chunk-reload';

function fakeWin() {
  const store = new Map<string, string>();
  const sessionStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  } as unknown as Storage;
  return { location: { href: '/start' } as Location, sessionStorage };
}

describe('handleNavigationError', () => {
  const chunkError = new TypeError('Failed to fetch dynamically imported module: /chunk-ABC.js');

  it('reloadsOnChunkLoadError', () => {
    const win = fakeWin();
    expect(handleNavigationError(chunkError, '/orders', win)).toBe(true);
    expect(win.location.href).toBe('/orders');
  });

  it('ignoresOtherErrors', () => {
    const win = fakeWin();
    expect(handleNavigationError(new Error('boom'), '/orders', win)).toBe(false);
    expect(win.location.href).toBe('/start');
  });

  it('doesNotLoop', () => {
    const win = fakeWin();
    expect(handleNavigationError(chunkError, '/orders', win)).toBe(true);
    win.location.href = '/start';
    expect(handleNavigationError(chunkError, '/orders', win)).toBe(false);
    expect(win.location.href).toBe('/start');
  });
});
