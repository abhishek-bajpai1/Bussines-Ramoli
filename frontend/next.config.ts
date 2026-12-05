import fs from 'fs';
import path from 'path';
import type { NextConfig } from 'next';

function loadRootEnv(): Record<string, string> {
  const rootEnvPath = path.resolve(__dirname, '../.env');
  const parsed: Record<string, string> = {};

  if (!fs.existsSync(rootEnvPath)) return parsed;

  const lines = fs.readFileSync(rootEnvPath, 'utf-8').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    const value = line.slice(eqIdx + 1).trim().replace(/^['"]|['"]$/g, '');
    parsed[key] = value;
  }

  return parsed;
}

const rootEnv = loadRootEnv();
const publicEnv: Record<string, string> = {};

for (const [key, value] of Object.entries(rootEnv)) {
  if (key.startsWith('NEXT_PUBLIC_') && process.env[key] === undefined) {
    publicEnv[key] = value;
  }
}

const backendProxyUrl = process.env.BACKEND_API_URL || '';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  env: publicEnv,
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ];
  },
  async rewrites() {
    if (!backendProxyUrl) return [];
    return [
      {
        source: '/api/:path*',
        destination: `${backendProxyUrl.replace(/\/$/, '')}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
