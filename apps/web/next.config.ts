import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { NextConfig } from 'next';

// The web server and the worker share one .env at the repository root.
// Deployed environments set real variables and have no such file.
const envFile = fileURLToPath(new URL('../../.env', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);

const securityHeaders = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), browsing-topics=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains',
};

const config: NextConfig = {
  poweredByHeader: false,
  // AGENTS.md at the repository root is the only policy file.
  agentRules: false,
  reactStrictMode: true,
  transpilePackages: ['@tracefold/contracts', '@tracefold/database'],
  serverExternalPackages: ['pg'],
  turbopack: { root: fileURLToPath(new URL('../..', import.meta.url)) },
  headers: () =>
    Promise.resolve([
      {
        source: '/:path*',
        headers: Object.entries(securityHeaders).map(([key, value]) => ({ key, value })),
      },
    ]),
};

export default config;
