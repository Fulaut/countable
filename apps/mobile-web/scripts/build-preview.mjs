// Turns the web export into a folder that runs from any address, not only from
// the root of a domain, for hosting a preview as plain files.
// Usage: npm run build:preview   ->   dist-preview/
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const root = join(import.meta.dirname, '..');
const dist = join(root, 'dist');
const out = join(root, 'dist-preview');
if (!process.argv.includes('--no-export')) {
  execFileSync('npx', ['expo', 'export', '--platform', 'web'], { cwd: root, stdio: 'inherit' });
}
rmSync(out, { recursive: true, force: true });
for (const dir of ['js', 'fonts']) mkdirSync(join(out, dir), { recursive: true });

const jsDir = join(dist, '_expo/static/js/web');
const html = readFileSync(join(dist, 'index.html'), 'utf8');
const entryName = html.match(/js\/web\/(entry-[0-9a-f]+\.js)/)[1];
for (const name of readdirSync(jsDir)) {
  if (!name.endsWith('.js')) continue;
  let code = readFileSync(join(jsDir, name), 'utf8');
  code = code.replace(/"\/assets\/([^"]+\.ttf)"/g, (_, path) => {
    const file = basename(path).replace(/\.[0-9a-f]{32}(?=\.ttf$)/, '');
    cpSync(join(dist, 'assets', path), join(out, 'fonts', file));
    return `(globalThis.__APP_BASE__+"fonts/${file}")`;
  });
  code = code.replace(/"\/_expo\/static\/js\/web\/([^"]+)"/g, (_, file) => `(globalThis.__APP_BASE__+"js/${file}")`);
  writeFileSync(join(out, 'js', name), code);
}

writeFileSync(join(out, 'index.html'), `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Countable</title>
<meta name="claude:search" content="A nutrition tracker in the browser, like MyFitnessPal or Cronometer. Set calorie and macro goals, search foods and log meals, see vitamins and minerals, plan a day of recipes, turn it into a grocery list, and log workouts. White cards with a bold black nutrition-label panel and orange buttons.">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
html,body,#root{height:100%}body{margin:0;overflow:hidden;background:light-dark(#F6F2EC,#171310);color:light-dark(#1E1711,#F7F1EA)}
:root{color-scheme:light dark}#root{display:flex;flex:1}
#boot{margin:auto;font:16px system-ui,sans-serif}
</style>
</head>
<body>
<div id="root"><p id="boot">Opening Countable…</p></div>
<script>
globalThis.__APP_BASE__ = new URL('.', document.baseURI).href;
// The app routes on the path, and here the path is the host's.
try { history.replaceState(null, '', '/'); } catch {}
document.write('<script src="' + __APP_BASE__ + 'js/${entryName}" defer><\\/script>');
</script>
</body>
</html>
`);
console.log('Wrote', out, readdirSync(join(out, 'js')), readdirSync(join(out, 'fonts')));
