import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('index.html', () => {
  it('loadsNoExternalFonts', () => {
    const indexHtml = readFileSync(resolve(process.cwd(), 'src/index.html'), 'utf8');
    expect(indexHtml).not.toContain('fonts.googleapis.com');
    expect(indexHtml).not.toContain('fonts.gstatic.com');
  });
});
