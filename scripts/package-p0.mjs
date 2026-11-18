import { readFileSync, writeFileSync, mkdirSync, copyFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
const root = new URL('../', import.meta.url);
const baseline = JSON.parse(readFileSync(new URL('baseline-live/manifest.json', root), 'utf8'));
const hash = value => createHash('sha256').update(value).digest('hex');
const output = new URL('p0-patch/', root);
const manifest = { baselineOrigin: baseline.origin, baselineCapturedAt: baseline.capturedAt, baselineWorldVersion: '5c021a3066af', files: [] };
const newDist = ['navigation-data.js','collection.js','p0.css','world-shell.js','assets/og/hwahyemok-og.jpg','worlds/seomyeon/js/visit.js','worlds/seomyeon/js/input.js','worlds/seomyeon/js/screen.js'];
newDist.push('plaza-gate.js','plaza-gate.css','display-mode.mjs',...readdirSync(new URL('dist/assets/redesign/backdrops/',root)).map(name=>'assets/redesign/backdrops/'+name));
newDist.push('worlds/seomyeon/css/loading.css','worlds/seomyeon/js/loading-model.js','worlds/seomyeon/js/loading.js','assets/redesign/tiles/tile-plaza-night-lacquer-512.webp');
const candidates = [...baseline.files.map(file => 'dist/' + file.path), ...newDist.map(file => 'dist/' + file), ...baseline.files.map(file => 'baseline-live/' + file.path), 'baseline-live/manifest.json','package.json','server.mjs','scripts/check-site-syntax.mjs','scripts/p0.test.mjs','scripts/mobile-entry.test.mjs','scripts/experience.test.mjs','docs/P0-implementation.md'];
candidates.push('scripts/generate-pages.mjs','scripts/templates/plaza-gate.html','scripts/plaza-gate.test.mjs','scripts/pages.test.mjs','docs/ENTRY-ROUND-1.md');
candidates.push('scripts/display-mode.test.mjs','docs/ENTRY-ROUND-2.md');
candidates.push('scripts/version-world.mjs','scripts/templates/world-loading.html','scripts/loading.test.mjs','docs/ENTRY-ROUND-3.md');
candidates.push('docs/ENTRY-ROUND-4.md');
candidates.push('dist/spaces.html','dist/site-structure.css','dist/entry-profile.js','dist/entry-profile-model.mjs','scripts/entry-profile.test.mjs','scripts/navigation-guide.test.mjs','scripts/templates/home.html','scripts/templates/spaces.html','scripts/templates/artists.html','scripts/templates/about.html','scripts/templates/collection.html','docs/SITE-STRUCTURE-REVISION.md');
for (const path of candidates) {
  const bytes = readFileSync(new URL(path, root));
  const before = baseline.files.find(file => 'dist/' + file.path === path);
  const sha256 = hash(bytes);
  if (before?.sha256 === sha256) continue;
  const target = new URL(path, output);
  mkdirSync(new URL('./', target), { recursive: true });
  copyFileSync(new URL(path, root), target);
  manifest.files.push({ path, baselineSha256: before?.sha256 || null, sha256 });
}
writeFileSync(new URL('manifest.json', output), JSON.stringify(manifest, null, 2));
writeFileSync(new URL('README.txt', output), '화혜목 P0 패치\n기준: 2026-11-18 라이브 5c021a3066af\n변경 파일과 회귀 검사용 기준 원본을 포함하며 전체 사이트가 아닙니다.\n기존 로컬 맵 변경에 바로 덮어쓰지 마세요. 구현 작업본과 검증 결과는 docs/P0-implementation.md를 확인하세요.\n운영 배포는 아직 변경하지 않았습니다.\n');
console.log('Patch files:', manifest.files.length);
