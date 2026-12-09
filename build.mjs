import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';

const onVercel = process.env.VERCEL === '1';
let apiOrigin = '';
if (!onVercel) {
  const localOrigin = new URL(process.env.WAN_API_ORIGIN || 'http://127.0.0.1:8000');
  if (!['http:', 'https:'].includes(localOrigin.protocol) || localOrigin.username || localOrigin.password
      || localOrigin.pathname !== '/' || localOrigin.search || localOrigin.hash) {
    throw new Error('WAN_API_ORIGIN must be an HTTP(S) origin without a path or credentials.');
  }
  apiOrigin = localOrigin.origin;
}

const bundle = await build({
  entryPoints: ['src/App.jsx'],
  bundle: true,
  loader: { '.webp': 'dataurl', '.svg': 'dataurl' },
  minify: true,
  legalComments: 'inline',
  define: {
    'process.env.NODE_ENV': '"production"',
    __WAN_API_ORIGIN__: JSON.stringify(apiOrigin),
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
