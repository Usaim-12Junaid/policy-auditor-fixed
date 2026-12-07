import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
const dist = resolve('dist');
let html = await readFile(resolve(dist, 'index.html'), 'utf8');
const jsPath = html.match(/src="([^"]+\.js)"/)[1].replace(/^\//, '');
const cssPath = html.match(/href="([^"]+\.css)"/)[1].replace(/^\//, '');
const js = await readFile(resolve(dist, jsPath), 'utf8');
const css = (await readFile(resolve(dist, cssPath), 'utf8')).replace(/@import\s*(?:url\([^)]*\)|"[^"]*"|'[^']*')\s*;/g, '');
const icon = await readFile(resolve(dist, 'favicon.svg'), 'utf8');
html = html.replace(/<script[^>]+src="[^"]+\.js"[^>]*><\/script>/, () => `<script type="module">try { sessionStorage.setItem('policyos-preview', 'true'); } catch {} if (!location.hash) location.hash = '/showcase';\n${js.replaceAll('</script', '<\\/script')}</script>`)
  .replace(/<link[^>]+href="[^"]+\.css"[^>]*>/, () => `<style>${css}</style>`)
  .replace('href="/favicon.svg"', `href="data:image/svg+xml,${encodeURIComponent(icon)}"`);
await writeFile(resolve('ComplianceOS_Preview.html'), html);
console.log('Created ComplianceOS_Preview.html — self-contained sample workspace.');
