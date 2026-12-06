const { spawn, execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const root = path.resolve(__dirname, '..');
const isWin = process.platform === 'win32';

const pythonBin = isWin
  ? path.join(root, 'apps', 'reco', '.venv', 'Scripts', 'python.exe')
  : path.join(root, 'apps', 'reco', '.venv', 'bin', 'python');

const recoCmd = fs.existsSync(pythonBin) ? pythonBin : 'python';

const services = [
  {
    name: 'RECO',
    color: '\x1b[35m',
    cwd: path.join(root, 'apps', 'reco'),
    cmd: recoCmd,
    args: ['-m', 'uvicorn', 'app:app', '--host', '0.0.0.0', '--port', '8000'],
    env: { ...process.env },
  },
  {
    name: 'API ',
    color: '\x1b[36m',
    cwd: path.join(root, 'apps', 'api'),
    cmd: isWin ? 'npm.cmd' : 'npm',
    args: ['run', 'start:dev'],
    env: {
      ...process.env,
      USE_LOCAL_DB: process.env.USE_LOCAL_DB || 'true',
    },
  },
  {
    name: 'WEB ',
    color: '\x1b[32m',
    cwd: path.join(root, 'apps', 'web'),
    cmd: isWin ? 'npm.cmd' : 'npm',
    args: ['run', 'dev'],
    env: { ...process.env },
  },
];

const reset = '\x1b[0m';
const children = [];
let shuttingDown = false;

function prefixStream(stream, label, color) {
  let buf = '';
  stream.on('data', (chunk) => {
    buf += chunk.toString();
    const lines = buf.split(/\r?\n/);
    buf = lines.pop() || '';
    for (const line of lines) {
      if (line.trim()) {
        console.log(`${color}[${label}]${reset} ${line}`);
      }
    }
  });
}

console.log('\x1b[1mStarting SkillPulse LMS (Web :3000, API :3001, Reco :8000)...\x1b[0m');
console.log('Press Ctrl+C to stop all services.\n');

for (const svc of services) {
  const child = spawn(svc.cmd, svc.args, {
    cwd: svc.cwd,
    env: svc.env,
    shell: isWin,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  children.push(child);
  prefixStream(child.stdout, svc.name, svc.color);
  prefixStream(child.stderr, svc.name, svc.color);

  child.on('exit', (code) => {
    if (!shuttingDown) {
      console.log(`${svc.color}[${svc.name}]${reset} exited with code ${code}`);
    }
  });
}

function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log('\nStopping all services...');
  for (const child of children) {
    if (!child.pid) continue;
    try {
      if (isWin) {
        execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' });
      } else {
        child.kill('SIGTERM');
      }
    } catch {
      // already exited
    }
  }
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
