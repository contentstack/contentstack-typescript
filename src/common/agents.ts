let sharedAgents: { httpAgent: any; httpsAgent: any } | undefined;

/**
 * Returns keep-alive agents shared by every stack in the process, or undefined outside Node.
 * `process.getBuiltinModule` (Node 20.16+, 22.3+) works in both ES modules and CommonJS, and gives
 * bundlers no `http` import to resolve. Older Node versions keep the defaults of `@contentstack/core`.
 */
export function getSharedAgents() {
  if (sharedAgents) return sharedAgents;
  if (typeof window !== 'undefined') return undefined;

  try {
    const getBuiltinModule = (globalThis as any).process?.getBuiltinModule;
    const http = getBuiltinModule?.('node:http');
    const https = getBuiltinModule?.('node:https');
    if (!http?.Agent || !https?.Agent) return undefined;

    sharedAgents = {
      httpAgent: new http.Agent({ keepAlive: true }),
      httpsAgent: new https.Agent({ keepAlive: true }),
    };

    return sharedAgents;
  } catch {
    return undefined;
  }
}
