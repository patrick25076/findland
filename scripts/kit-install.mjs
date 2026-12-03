#!/usr/bin/env node
// Run ONCE by the repo owner right after the project is created:  node scripts/kit-install.mjs
// Adds the ship command, the push guard and the ignore lines. Safe to run again.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, chmodSync } from 'node:fs';

const run = (cmd) => spawnSync(cmd, { shell: true, encoding: 'utf8', stdio: 'inherit' });

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
pkg.scripts = pkg.scripts || {};
pkg.scripts.ship = 'node scripts/ship.mjs';
pkg.scripts.prepare = 'node scripts/setup-git.mjs';
// Next.js 15.5+ keeps some global types (LayoutProps, PageProps) in generated files. A fresh worktree has none,
// so the type check must generate them first or it fails on files nobody touched.
const isNext = Boolean((pkg.dependencies || {}).next);
if (!pkg.scripts.typecheck) pkg.scripts.typecheck = isNext ? 'next typegen && tsc --noEmit' : 'tsc --noEmit';
if (!pkg.scripts.check) pkg.scripts.check = 'pnpm -s typecheck';
writeFileSync('package.json', `${JSON.stringify(pkg, null, 2)}\n`);

const want = ['node_modules', '.env', '.env.local', '.env.*.local', '.next', '.vercel', '.claude/worktrees/',
  '.claude/settings.local.json', '.playwright-mcp/'];
const have = existsSync('.gitignore') ? readFileSync('.gitignore', 'utf8') : '';
const lines = have.split(/\r?\n/);
const missing = want.filter((w) => !lines.includes(w));
if (missing.length) writeFileSync('.gitignore', `${have.replace(/\s*$/, '')}\n\n# hack kit\n${missing.join('\n')}\n`);

// Tells Vercel this is a Next.js app however the Vercel project gets created. A project made from the command
// line in an empty folder has no framework set; with this file the deploy worked in the rehearsal.
if (isNext && !existsSync('vercel.json')) {
  writeFileSync('vercel.json', `${JSON.stringify({ framework: 'nextjs' }, null, 2)}\n`);
}

try { chmodSync('.githooks/pre-push', 0o755); } catch {}
run('git add --chmod=+x .githooks/pre-push');
run('node scripts/setup-git.mjs');
console.log('\nKit installed. Everyone ships with: pnpm ship "area: what changed"');
console.log('Next: add a smoke test of the demo path to the "check" script as soon as one exists (keep it under 60 s).');
console.log('After the first push to GitHub: node scripts/protect-main.mjs');
