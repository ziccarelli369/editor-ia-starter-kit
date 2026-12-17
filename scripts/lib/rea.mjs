import { existsSync } from 'node:fs';
import { join } from 'node:path';

export const REA_PACKAGE = 'rea-video[ocr] @ git+https://github.com/JuneYaooo/rea-video@410421a3bc1006249e61253c5ad93ec3ac83eecb';

const find = (root, names) => names.map((p) => join(root, '.venv-rea', p)).find((p) => existsSync(p));
export const venvPython = (root) => find(root, ['Scripts/python.exe', 'bin/python']);
export const reaBin = (root) => process.env.REA_VIDEO || find(root, ['Scripts/rea-video.exe', 'bin/rea-video']);
