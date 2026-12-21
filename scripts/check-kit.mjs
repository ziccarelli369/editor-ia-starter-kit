#!/usr/bin/env node
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { resolve, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
let errors = 0;
const fail = message => { console.error(message); errors++; };
const ignore = new Set(['node_modules', '.git', '.venv', '.venv-rea', 'video-projects', 'inbox', 'outbox', 'staging', 'tmp', 'archives', 'renders', 'worktrees']);
function walk(dir) { return readdirSync(dir, { withFileTypes: true }).flatMap(e => ignore.has(e.name) || e.name === '.env' ? [] : e.isDirectory() ? walk(join(dir,e.name)) : [join(dir,e.name)]); }
const files = walk(root);
// No media ships with the kit.
const publicMedia = new Set(['gemini/overlay/docs/tutorial/tutorial-instalacion-video.mp4', 'docs/tutorial/tutorial-instalacion-video.mp4']);
// Every skill named in the CLAUDE.md map must exist.
const guide = readFileSync(join(root,'CLAUDE.md'),'utf8');
for (const m of guide.matchAll(/\| `([a-z0-9-]+)` \|/g)) if (!existsSync(join(root,'.claude/skills',m[1],'SKILL.md'))) fail(`CLAUDE.md maps to a missing skill: ${m[1]}`);
// Every brand has both files; every style folder has a SKILL.md.
for (const b of readdirSync(join(root,'brands'),{withFileTypes:true})) if (b.isDirectory()) for (const f of ['DESIGN.md','tokens.css']) if (!existsSync(join(root,'brands',b.name,f))) fail(`Brand ${b.name} is missing ${f}`);
for (const tier of ['drafts','core']) for (const s of readdirSync(join(root,'styles',tier),{withFileTypes:true})) if (s.isDirectory() && !existsSync(join(root,'styles',tier,s.name,'SKILL.md'))) fail(`Style ${tier}/${s.name} is missing SKILL.md`);
JSON.parse(readFileSync(join(root,'kit.config.json'),'utf8'));
const registry = JSON.parse(readFileSync(join(root,'style-library/registry.json')));
let cards = 0;
const ids = new Set();
for (const style of registry.styles) for (const card of style.cards) {
  cards++;
  if (ids.has(card.id)) fail(`Duplicate card: ${card.id}`); ids.add(card.id);
  const path = join(root,'style-library',card.file);
  if (!existsSync(path)) { fail(`Missing card: ${card.file}`); continue; }
  const html = readFileSync(path,'utf8');
  for (const slot of card.slots) {
    const literal = html.includes(`data-slot="${slot}"`) || html.includes(`data-slot='${slot}'`);
    // Two legacy cards construct slots synchronously in JS; validate those in preview.
    const generated = html.includes('setAttribute("data-slot"') && html.includes(`"${slot}"`);
    if (!literal && !generated) fail(`Missing slot ${slot}: ${card.file}`);
  }
  for (const match of html.matchAll(/(?:src|href)=["']([^"']+)["']/g)) {
    const value=match[1];
    if (/^(https?:|data:|#)/.test(value)) continue;
    if (!existsSync(resolve(dirname(path), value))) fail(`Missing card dependency ${value}: ${card.file}`);
  }
}
if (cards !== registry.cardCount) fail('Registry count is stale');
const syntax = new Map();
const scripts = files.filter(p => /\.(mjs|js)$/.test(p));
const checkSyntax = p => new Promise((done, failed) => {
  const child = spawn(process.execPath, ['--check', p], { stdio: ['ignore', 'ignore', 'pipe'] });
  let stderr = '';
  child.stderr.setEncoding('utf8').on('data', d => { stderr += d; });
  child.on('error', failed).on('close', status => { syntax.set(p, { status, stderr }); done(); });
});
await Promise.all(Array.from({ length: 4 }, async () => { while (scripts.length) await checkSyntax(scripts.shift()); }));
for (const p of files) {
  const rel = relative(root,p).replaceAll('\\','/');
  if (/\.(mp4|mov|wav|mp3|m4a|zip|pyc|pem|key)$/i.test(p) && !publicMedia.has(rel)) fail(`Private/binary material in distribution: ${rel}`);
  if (/(codex|fable)/i.test(rel) ) fail(`Forbidden name in path: ${rel}`);
  const bytes=readFileSync(p); if(bytes.includes(0)) continue;
  const text=bytes.toString('utf8');
  // Report locations, never the value of a suspected credential.
  if (/(?:sk-[A-Za-z0-9]{20,}|gh[pous]_[A-Za-z0-9]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY)/.test(text)) fail(`Possible credential: ${rel}`);
  if (/(?:[A-Z]:[\\/](?:Users|home)[\\/]|\/Users\/|\/home\/[a-z])/.test(text)) fail(`Machine-specific path: ${rel}`);
  if (syntax.has(p) && syntax.get(p).status !== 0) fail(`Syntax error: ${rel}\n${syntax.get(p).stderr}`);
  if (p.endsWith('SKILL.md')) {
    if (!/^---\r?\nname: [a-z0-9-]+\r?\ndescription: [\s\S]+?\r?\n---/.test(text)) fail(`Invalid skill frontmatter: ${rel}`);
    for(const m of text.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)) {
      const target=m[1].split('#')[0];
      if (!target || /^(https?:|mailto:)/.test(target) || /[<>]/.test(target)) continue;
      if(!existsSync(resolve(dirname(p),target))) fail(`Broken skill resource ${target}: ${rel}`);
    }
  }
}
console.log(`Checked ${files.length} distribution files, ${registry.styles.length} styles, ${cards} cards, and the skill tree; ${errors} errors.`);
process.exitCode=errors ? 1 : 0;
