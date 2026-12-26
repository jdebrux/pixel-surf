// Fails the build when the first download grows past its budget.
import { readdirSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const LIMIT_KB = 60;
const files = readdirSync('dist', { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && /\.(js|css|html)$/.test(f.name));
const kb = files.reduce((sum, f) => sum + gzipSync(readFileSync(`${f.parentPath}/${f.name}`)).length, 0) / 1024;
console.log(`${kb.toFixed(1)} KB gzipped of ${LIMIT_KB} KB`);
if (kb > LIMIT_KB) process.exit(1);
