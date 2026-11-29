// Find the official CLIs even when this process started before they were installed
// (Windows only picks up PATH changes in new windows).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const KNOWN = {
  // Antigravity's installer: docs/cli/install
  agy: process.platform === 'win32'
    ? [path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'agy', 'bin', 'agy.exe')]
    : [path.join(os.homedir(), '.local', 'bin', 'agy')],
  claude: process.platform === 'win32'
    ? [path.join(os.homedir(), '.local', 'bin', 'claude.exe')]
    : [path.join(os.homedir(), '.local', 'bin', 'claude')],
};

function onPath(bin) {
  const exts = process.platform === 'win32' ? (process.env.PATHEXT || '.EXE;.CMD;.BAT').split(';') : [''];
  for (const dir of (process.env.PATH || '').split(path.delimiter)) {
    for (const ext of exts) if (dir && fs.existsSync(path.join(dir, bin + ext))) return true;
  }
  return false;
}

export function resolveBin(bin) {
  if (!KNOWN[bin] || onPath(bin)) return bin;
  return KNOWN[bin].find((p) => fs.existsSync(p)) || bin;
}

export function installed(bin) {
  return onPath(bin) || !!KNOWN[bin]?.some((p) => fs.existsSync(p));
}

export const INSTALL = {
  agy: process.platform === 'win32' ? 'powershell -NoProfile -Command "irm https://antigravity.google/cli/install.ps1 | iex"' : 'curl -fsSL https://antigravity.google/cli/install.sh | bash',
  claude: process.platform === 'win32' ? 'powershell -NoProfile -Command "irm https://claude.ai/install.ps1 | iex"' : 'curl -fsSL https://claude.ai/install.sh | bash',
};
