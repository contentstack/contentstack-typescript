// Window-less runtime regression test.
//
// Bundles the built SDK for a browser platform (esbuild and rollup) and runs each bundle in a vm context with no
// window, document, process, require, Buffer or XMLHttpRequest. Only a stub fetch is available, so the test is
// deterministic and needs no network or credentials.
//
// The esbuild bundle reproduces the @contentstack/core agent guard bug on core releases that predate the fix.
//
// Requires `npm run build` to have produced dist/modern/index.js.
import { existsSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';
import { rollup } from 'rollup';
import { nodeResolve } from '@rollup/plugin-node-resolve';
import commonjs from '@rollup/plugin-commonjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const entry = path.join(here, 'entry.mjs');

if (!existsSync(path.join(root, 'dist', 'modern', 'index.js'))) {
  console.error('window-less: dist/modern/index.js is missing. Run `npm run build` first.');
  process.exit(1);
}

const bundlers = {
  async esbuild() {
    const result = await esbuild.build({
      entryPoints: [entry],
      bundle: true,
      platform: 'browser',
      format: 'iife',
      globalName: 'CSWindowLess',
      write: false,
      logLevel: 'silent',
    });
    return result.outputFiles[0].text;
  },
  async rollup() {
    const bundle = await rollup({
      input: entry,
      plugins: [nodeResolve({ browser: true, preferBuiltins: false }), commonjs()],
    });
    const { output } = await bundle.generate({ format: 'iife', name: 'CSWindowLess' });
    return output[0].code;
  },
};

async function runBundle(name, code) {
  const requests = [];
  const stubFetch = async (input) => {
    requests.push(typeof input === 'string' ? input : input.url);
    return new Response(JSON.stringify({ entry: { uid: 'e1', title: 'window-less ok' } }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };

  const sandbox = {
    fetch: stubFetch,
    Request,
    Response,
    Headers,
    URL,
    URLSearchParams,
    AbortController,
    TextEncoder,
    TextDecoder,
    setTimeout,
    clearTimeout,
  };
  vm.createContext(sandbox);

  const failures = [];
  const hostGlobals = vm.runInContext(
    "['window', 'document', 'process', 'require', 'Buffer', 'XMLHttpRequest'].filter(n => typeof globalThis[n] !== 'undefined')",
    sandbox,
  );
  if (hostGlobals.length > 0) {
    failures.push(`host globals present in the sandbox: ${hostGlobals.join(', ')}`);
  }

  try {
    vm.runInContext(code, sandbox);
    const title = await vm.runInContext(
      `(async () => {
        const stack = globalThis.__CS.stack({ apiKey: 'blt_window_less', deliveryToken: 'cs_window_less', environment: 'dev' });
        const entry = await stack.contentType('post').entry('e1').fetch();
        return entry.title;
      })()`,
      sandbox,
    );
    if (title !== 'window-less ok') {
      failures.push(`unexpected entry title: ${JSON.stringify(title)}`);
    }
    const expected = 'https://cdn.contentstack.io/v3/content_types/post/entries/e1?environment=dev';
    if (!requests.some((url) => url.startsWith(expected))) {
      failures.push(`no request to ${expected}; requests: ${JSON.stringify(requests)}`);
    }
  } catch (error) {
    failures.push(`${error && error.name}: ${error && error.message}`);
  }

  return failures.length === 0 ? { name, ok: true } : { name, ok: false, failures };
}

const results = [];
for (const [name, build] of Object.entries(bundlers)) {
  results.push(await runBundle(name, await build()));
}

const failed = results.filter((r) => !r.ok);
for (const r of results) {
  if (r.ok) console.log(`window-less ${r.name}: OK`);
  else {
    console.error(`window-less ${r.name}: FAILED`);
    for (const f of r.failures) console.error(`  - ${f}`);
  }
}
if (failed.length > 0) process.exit(1);
console.log('window-less: all bundlers OK (no host globals; entry fetched through fetch only)');
