import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const rootDir = process.cwd();

const targets = [
  {
    name: 'server',
    envPath: path.join(rootDir, 'server', '.env'),
    examplePath: path.join(rootDir, 'server', '.env.example'),
    requiredKeys: [
      'NODE_ENV',
      'PORT',
      'MONGODB_URI',
      'JWT_SECRET',
      'JWT_REFRESH_SECRET',
      'CLIENT_ORIGIN',
      'STORAGE_LOCAL_DIR',
    ],
  },
  {
    name: 'client',
    envPath: path.join(rootDir, 'client', '.env'),
    examplePath: path.join(rootDir, 'client', '.env.example'),
    requiredKeys: ['VITE_API_BASE_URL'],
  },
];

function parseEnvFile(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  const vars = new Map();
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    const value = line.slice(eqIdx + 1).trim();
    vars.set(key, value);
  }
  return vars;
}

let hasIssues = false;

for (const target of targets) {
  if (!fs.existsSync(target.envPath)) {
    console.warn(
      `[check:env] Missing ${path.relative(rootDir, target.envPath)}. Copy ${path.relative(rootDir, target.examplePath)} to configure it.`,
    );
    hasIssues = true;
    continue;
  }

  const parsed = parseEnvFile(target.envPath);
  for (const key of target.requiredKeys) {
    const val = parsed.get(key);
    if (!val) {
      console.error(`[check:env] ${target.name}: missing required variable "${key}"`);
      hasIssues = true;
    }
  }
}

if (hasIssues) {
  process.exitCode = 1;
} else {
  console.log('[check:env] Environment files look valid.');
}
