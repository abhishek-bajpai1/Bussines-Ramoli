import fs from 'fs';
import path from 'path';
import type { NextConfig } from 'next';

function loadRootPublicEnv(): Record<string, string> {
  const rootEnvPath = path.resolve(__dirname, '../.env');
  const publicEnv: Record<string, string> = {};

  if (!fs.existsSync(rootEnvPath)) return publicEnv;

  const lines = fs.readFileSync(rootEnvPath, 'utf-8').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    const value = line.slice(eqIdx + 1).trim().replace(/^['"]|['"]$/g, '');
    if (key.startsWith('NEXT_PUBLIC_')) {
      publicEnv[key] = value;
    }
  }

  return publicEnv;
}

const nextConfig: NextConfig = {
  reactStrictMode: true,
  env: loadRootPublicEnv(),
};

export default nextConfig;
