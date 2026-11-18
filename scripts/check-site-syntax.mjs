import { readdirSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const base = new URL('../dist/', import.meta.url);
for (const file of readdirSync(base).filter(name => /\.m?js$/.test(name))) {
  execFileSync(process.execPath, ['--input-type=module', '--check'], { input: readFileSync(new URL(file, base), 'utf8') });
}
console.log('Site JavaScript syntax checked.');
