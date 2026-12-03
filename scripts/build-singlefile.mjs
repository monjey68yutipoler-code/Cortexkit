import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const outDir = path.join(rootDir, 'dist-single');
const targetFile = path.join(rootDir, 'public', 'nexus-zone-tiinyhost.html');

execSync('npx vite build', {
  stdio: 'inherit',
  env: {
    ...process.env,
    SINGLE_FILE: 'true',
    VITE_SINGLE_FILE: 'true',
  },
});

const indexPath = path.join(outDir, 'index.html');
if (!fs.existsSync(indexPath)) {
  throw new Error('dist-single/index.html was not generated');
}

let html = fs.readFileSync(indexPath, 'utf8');

// Remove modulepreload tags if present
html = html.replace(/<link\b[^>]*rel=["']modulepreload["'][^>]*>\s*/gi, '');

// Inline all local stylesheets
html = html.replace(
  /<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*>/gi,
  (match, href) => {
    if (/^https?:\/\//i.test(href)) return match;
    const cleanRel = href.replace(/^\.?\//, '');
    const cssPath = path.join(outDir, cleanRel);
    if (!fs.existsSync(cssPath)) {
      throw new Error(`Missing CSS bundle to inline: ${cssPath}`);
    }
    const css = fs.readFileSync(cssPath, 'utf8').replace(/<\/style>/gi, '<\\/style>');
    return `<style>${css}</style>`;
  }
);

// Extract & inline local module scripts at the end of <body>
const inlinedScripts = [];
html = html.replace(
  /<script\b[^>]*type=["']module["'][^>]*src=["']([^"']+)["'][^>]*><\/script>\s*/gi,
  (match, src) => {
    if (/^https?:\/\//i.test(src)) return match;
    const cleanRel = src.replace(/^\.?\//, '');
    const jsPath = path.join(outDir, cleanRel);
    if (!fs.existsSync(jsPath)) {
      throw new Error(`Missing JS bundle to inline: ${jsPath}`);
    }
    const js = fs.readFileSync(jsPath, 'utf8').replace(/<\/script>/gi, '<\\/script>');
    inlinedScripts.push(`<script type="module">${js}</script>`);
    return '';
  }
);

if (inlinedScripts.length === 0) {
  throw new Error('No module scripts were found to inline');
}

html = html.replace(
  '</head>',
  () => '    <link rel="manifest" href="./manifest.webmanifest" />\n  </head>'
);

html = html.replace('</body>', () => `${inlinedScripts.join('\n')}\n  </body>`);

fs.mkdirSync(path.dirname(targetFile), { recursive: true });
fs.writeFileSync(targetFile, html, 'utf8');
fs.rmSync(outDir, { recursive: true, force: true });

const kb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
console.log(`Single-file Tiiny Host build generated: public/nexus-zone-tiinyhost.html (${kb} KB)`);
