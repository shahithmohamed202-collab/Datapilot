import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';

const rootDir = process.cwd();
const isWindows = process.platform === 'win32';
const npmCmd = isWindows ? 'npm.cmd' : 'npm';

const services = [
  { name: 'server', workspace: 'server', color: '\x1b[36m' },
  { name: 'client', workspace: 'client', color: '\x1b[35m' },
];

const resetColor = '\x1b[0m';
const children = [];

function prefixStream(stream, label, color, output) {
  let buffer = '';
  stream.on('data', (chunk) => {
    buffer += chunk.toString();
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      output.write(`${color}[${label}]${resetColor} ${line}\n`);
    }
  });
  stream.on('end', () => {
    if (buffer.length > 0) {
      output.write(`${color}[${label}]${resetColor} ${buffer}\n`);
    }
  });
}

function shutdown(signal = 'SIGTERM') {
  for (const child of children) {
    if (!child.killed) {
      child.kill(signal);
    }
  }
}

for (const svc of services) {
  const child = spawn(npmCmd, ['run', 'dev', `--workspace=${svc.workspace}`], {
    cwd: path.resolve(rootDir),
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: isWindows,
  });

  children.push(child);
  prefixStream(child.stdout, svc.name, svc.color, process.stdout);
  prefixStream(child.stderr, svc.name, svc.color, process.stderr);

  child.on('exit', (code) => {
    if (code !== null && code !== 0) {
      console.error(`[dev] ${svc.name} exited with code ${code}`);
    }
  });
}

process.on('SIGINT', () => {
  shutdown('SIGINT');
  process.exit(0);
});

process.on('SIGTERM', () => {
  shutdown('SIGTERM');
  process.exit(0);
});
