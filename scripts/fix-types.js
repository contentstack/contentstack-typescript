/**
 * TypeScript copies import paths into the type files as they are, without file extensions. With
 * `moduleResolution: nodenext` those imports fail and every SDK type silently becomes `any`.
 * This adds the extensions, and writes a `.d.cts` copy of each file for CommonJS projects.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../dist/modern');
const IMPORT = /(from\s+|import\s*\(\s*|import\s+)(['"])(\.{1,2}\/[^'"]*|\.{1,2})\2/g;

const files = fs.readdirSync(root, { recursive: true }).filter((file) => file.endsWith('.d.ts'));

for (const name of files) {
  const file = path.join(root, name);
  const source = fs.readFileSync(file, 'utf8');
  const withExtension = (extension) =>
    source.replace(IMPORT, (_match, keyword, quote, specifier) => {
      const target = path.resolve(path.dirname(file), specifier.replace(/\.js$/, ''));
      const isFile = fs.existsSync(`${target}.d.ts`);
      if (!isFile && !fs.existsSync(path.join(target, 'index.d.ts'))) throw new Error(`${name}: cannot resolve ${specifier}`);

      return `${keyword}${quote}${specifier.replace(/\.js$/, '')}${isFile ? '' : '/index'}${extension}${quote}`;
    });

  fs.writeFileSync(file.replace(/\.d\.ts$/, '.d.cts'), withExtension('.cjs').replace(/\n\/\/# sourceMappingURL=.*/, ''));
  fs.writeFileSync(file, withExtension('.js'));
}
