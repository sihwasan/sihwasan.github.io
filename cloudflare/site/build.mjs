/* 홈페이지로 내보낼 파일만 cloudflare/site/dist 에 담는다.
 * 적힌 것만 담으므로 supabase, tools, cloudflare 폴더와 새로 생긴 폴더는 나가지 않는다. */
import { cpSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const out = join(here, 'dist');
const FOLDERS = ['css', 'js', 'images', 'data'];
const FILES = ['manifest.webmanifest', 'robots.txt', 'sitemap.xml', 'sw.js'];
const LIMIT = 25 * 1024 * 1024;

rmSync(out, { recursive: true, force: true });
mkdirSync(out);
for (const f of readdirSync(root)) {
  if (f.endsWith('.html') || FILES.includes(f)) cpSync(join(root, f), join(out, f));
}
for (const d of FOLDERS) cpSync(join(root, d), join(out, d), { recursive: true });

let n = 0;
for (const f of readdirSync(out, { recursive: true })) {
  const s = statSync(join(out, f));
  if (!s.isFile()) continue;
  n++;
  if (s.size > LIMIT) throw new Error(f + ' 이 25MiB 를 넘어 올릴 수 없습니다.');
  if (s.size > LIMIT * 0.8) console.warn('주의: ' + f + ' ' + (s.size / 1048576).toFixed(1) + 'MiB (한도 25MiB)');
}
console.log(n + '개 파일을 담았습니다.');
