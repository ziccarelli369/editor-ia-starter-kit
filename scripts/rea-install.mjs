#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findPython } from './lib/film-doctor.mjs';
import { REA_PACKAGE, reaBin, venvPython } from './lib/rea.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const run = (cmd, args) => spawnSync(cmd, args, { cwd: root, stdio: 'inherit', windowsHide: true }).status === 0;

console.log('editor-ia-starter-kit · rea-video (ingeniería inversa de video)\n');
const python = findPython();
if (!python) {
  console.log('  FALTA Python 3.10+ → https://www.python.org/downloads/ (Windows: winget install Python.Python.3.12)');
  process.exit(1);
}
if (!venvPython(root) && !run(python[0], [...python.slice(1), '-m', 'venv', '.venv-rea'])) {
  console.log('  FALTA no se pudo crear .venv-rea');
  process.exit(1);
}
console.log(`  pip    instala en .venv-rea: ${REA_PACKAGE}`);
console.log('         descarga aprox. 150 MB; la primera separación de audio baja unos 220 MB de modelos a ~/.rea-video\n');
const pip = (...args) => run(venvPython(root), ['-m', 'pip', '--disable-pip-version-check', ...args]);
if (!pip('install', REA_PACKAGE)) process.exit(1);
pip('uninstall', '-y', '-q', 'opencv-python');
pip('install', '-q', '--force-reinstall', '--no-deps', 'opencv-python-headless>=4.8,<5');
const ok = spawnSync(reaBin(root), ['--help'], { stdio: 'ignore', windowsHide: true }).status === 0;
console.log(ok ? `\nrea-video listo: ${reaBin(root)}` : '\nFALTA rea-video no arranca; mira el error de pip arriba');
process.exitCode = ok ? 0 : 1;
