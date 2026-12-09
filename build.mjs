import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';

const configuredOrigin = process.env.WAN_API_ORIGIN;
if (process.env.VERCEL === '1' && !configuredOrigin) {
  throw new Error('Set WAN_API_ORIGIN to the deployed API origin.');
}
const apiOrigin = new URL(configuredOrigin || 'http://127.0.0.1:8000');
if (!['http:', 'https:'].includes(apiOrigin.protocol) || apiOrigin.username || apiOrigin.password
    || apiOrigin.pathname !== '/' || apiOrigin.search || apiOrigin.hash) {
  throw new Error('WAN_API_ORIGIN must be an HTTP(S) origin without a path or credentials.');
}
if (process.env.VERCEL === '1' && apiOrigin.protocol !== 'https:') {
  throw new Error('A Vercel build requires an HTTPS API origin.');
}

const bundle = await build({
  entryPoints: ['src/App.jsx'],
  bundle: true,
  loader: { '.webp': 'dataurl' },
  minify: true,
  legalComments: 'inline',
  define: {
    'process.env.NODE_ENV': '"production"',
    __WAN_API_ORIGIN__: JSON.stringify(apiOrigin.origin),
  },
  write: false,
});
const css = await readFile('src/styles.css', 'utf8');
const js = bundle.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const html = `<!doctype html>
<html lang="ja">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="出品から条件に合う商品を探すフリーマーケット。">
  <title>WantsAndNeeds</title>
  <style>${css}</style>
</head>
<body>
  <div id="app"></div>
  <script>${js}</script>
</body>
</html>
`;

await mkdir('dist', { recursive: true });
await writeFile('dist/index.html', html);
console.log('dist/index.html');
