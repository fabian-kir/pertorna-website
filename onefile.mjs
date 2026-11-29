// The whole site as one file: `npm run onefile` writes `onefile/pertorna.html`, which holds the page,
// its stylesheet, all of its script (the film included), the typeface, the icon and the third-party
// notices, and asks the network for nothing. It opens from a folder by a double click, since no
// module, font or picture has to be fetched beside it.
import { build } from 'vite';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const here = new URL('.', import.meta.url), target = new URL('onefile/pertorna.html', here);
// One script, with the film that the page otherwise fetches when it starts built into it.
const result = await build({
  root: fileURLToPath(here), logLevel: 'warn',
  build: { write: false, cssCodeSplit: false, modulePreload: false, rolldownOptions: { output: { codeSplitting: false } } },
});
const files = [result].flat().flatMap(part => part.output);
function only(what, test) {
  const found = files.filter(test);
  if (found.length !== 1) throw new Error(`expected one ${what} in the build, found ${found.length}: ${found.map(f => f.fileName).join(', ')}`);
  return found[0];
}
const page = only('page', f => f.fileName === 'index.html'), script = only('script', f => f.type === 'chunk'), sheet = only('stylesheet', f => f.fileName.endsWith('.css'));
const held = async (name, type) => `data:${type};base64,${(await readFile(new URL(`public/${name}`, here))).toString('base64')}`;

let html = String(page.source), css = String(sheet.source);
// Every swap has to find its place: a page that still points at a file beside it is not one file.
function swap(text, pattern, to, what) {
  if (!pattern.test(text)) throw new Error(`the build has no ${what} to take in`);
  return text.replace(pattern, () => to);
}
css = swap(css, /url\((['"]?)\/fonts\/Manrope\.ttf\1\)/, `url(${await held('fonts/Manrope.ttf', 'font/ttf')})`, 'typeface');
// The notices are a part of the page here, shown below its last line when their link is followed.
css += '#third-party-notices{display:none;position:relative;z-index:2;margin:0;padding:40px max(20px,6.4vw) 72px;white-space:pre-wrap;font:12px/1.6 ui-monospace,"SF Mono",Menlo,monospace;color:var(--muted);background:var(--bg)}#third-party-notices:target{display:block}';
const escaped = text => text.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
const notices = escaped(await readFile(new URL('public/third-party-notices.txt', here), 'utf8'));

html = swap(html, /<link rel="stylesheet"[^>]*>/, `<style>${css}</style>`, 'stylesheet link');
// Inside a script element the page ends the script at `</script`, whatever the script means by it.
html = swap(html, /<script type="module"[^>]*\ssrc="[^"]*"[^>]*><\/script>/, `<script type="module">${script.code.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--')}</script>`, 'script');
html = swap(html, /<link rel="preload"[^>]*Manrope\.ttf[^>]*>\s*/, '', 'typeface preload');
html = swap(html, /href="\/favicon\.svg"/, `href="${await held('favicon.svg', 'image/svg+xml')}"`, 'icon');
html = swap(html, /href="third-party-notices\.txt"/, 'href="#third-party-notices"', 'notices link');
html = swap(html, /<\/body>/, `<pre id="third-party-notices">${notices}</pre>\n  </body>`, 'end of the page');

const left = [...html.matchAll(/(?:src|href)="(\/[^"/][^"]*)"/g)].map(match => match[1]);
if (left.length) throw new Error(`still points at files beside it: ${left.join(', ')}`);
await mkdir(new URL('.', target), { recursive: true });
await writeFile(target, html);
// The Impressum and the privacy policy are pages of their own, copied beside it as they are. They
// link back to `index.html`, the name the page has on GitHub Pages: rename `pertorna.html` to match.
for (const legal of ['impressum.html', 'datenschutz.html']) await writeFile(new URL(`onefile/${legal}`, here), await readFile(new URL(`public/${legal}`, here)));
console.log(`${fileURLToPath(target)}  ${(Buffer.byteLength(html) / 1e6).toFixed(2)} MB`);
