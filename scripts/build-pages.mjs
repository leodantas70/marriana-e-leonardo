import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const site = join(root, '_site');
const pages = ['index.html', 'presentes.html', 'fotos.html', 'recados.html', 'privacidade.html'];
const assets = ['styles.css', 'config.js', 'app.js', 'convite.js', 'pix.js', 'presentes.js', 'fotos.js', 'recados.js', 'apresentacao.js'];
const deployment = { static: true, googleApiUrl: process.env.WEDDING_GOOGLE_API_URL || '' };

mkdirSync(site, { recursive: true });
const publishedNames = new Map();
for (const name of assets) {
  const original = readFileSync(join(root, name), 'utf8');
  const data = name === 'config.js'
    ? `${original}\nwindow.WEDDING_DEPLOYMENT = ${JSON.stringify(deployment)};\n`
    : original;
  const hash = createHash('sha256').update(data).digest('hex').slice(0, 12);
  const extension = extname(name);
  const published = `${name.slice(0, -extension.length)}.${hash}${extension}`;
  writeFileSync(join(site, published), data);
  publishedNames.set(name, published);
}

for (const page of pages) {
  const html = readFileSync(join(root, page), 'utf8');
  const published = html.replace(/\b(src|href)="([^"]+)"/g, (match, attribute, path) => {
    const asset = publishedNames.get(path);
    return asset ? `${attribute}="${asset}"` : match;
  });
  writeFileSync(join(site, page), published);
}

cpSync(join(root, 'assets'), join(site, 'assets'), { recursive: true });
cpSync(join(root, 'casamento.ics'), join(site, 'casamento.ics'));
writeFileSync(join(site, '.nojekyll'), '');
