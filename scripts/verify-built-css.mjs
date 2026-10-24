import { readdir, readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import path from 'node:path';

const root = path.resolve('.next/static');
const files = (await readdir(root, { recursive: true })).filter(file => file.endsWith('.css'));
assert(files.length, 'Build the clinic app before checking its CSS.');
const css = (await Promise.all(files.map(file => readFile(path.join(root, file), 'utf8')))).join('\n');
assert(!/@(?:apply|theme|tailwind)\b/.test(css), 'Tailwind directives reached the browser uncompiled. Check PostCSS.');
assert(/\.flex\s*\{\s*display:\s*flex/.test(css), 'Missing compiled layout utilities.');
assert(css.includes('content:attr(data-label)'), 'Missing responsive table labels.');
console.log(`Verified ${files.length} compiled CSS files: utilities and mobile table labels present; no raw Tailwind directives.`);
