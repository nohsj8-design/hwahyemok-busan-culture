import { cp, readFile, writeFile } from 'node:fs/promises';
import { renderMenuMockup } from './menu-mockup/render.mjs';

const source = new URL('../dist/', import.meta.url);
const output = new URL('../release-dist/', import.meta.url);
const readSource = file => readFile(new URL(file, source), 'utf8');
const { pages, navigationApp, guide, shell } = await renderMenuMockup(readSource, { preview: false });

await cp(source, output, { recursive: true });
const studioFiles = new URL('./menu-mockup/studio/', import.meta.url);
const studioOutput = new URL('studio/', output);
await cp(studioFiles, studioOutput, {
  recursive: true,
  filter: file => !file.endsWith('.mjs'),
});
const writes = new Map([...pages].map(([route, html]) => [route.slice(1), html]));
writes.set('index.html', await readSource('assets/board/home.html'));
writes.set('app.js', navigationApp);
writes.set('navigation-guide.mjs', guide);
for (const file of ['about.html', 'collection.html', 'map.html', 'loading.html', '404.html']) {
  writes.set(file, shell(await readSource(file)));
}
for (const file of ['mockup.js', 'mockup.css']) {
  writes.set(file, await readFile(new URL('./menu-mockup/' + file, import.meta.url)));
}
await Promise.all([...writes].map(([file, content]) => writeFile(new URL(file, output), content)));
console.log(`Built ${writes.size} menu files. Seomyeon world files were copied unchanged.`);
