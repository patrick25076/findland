#!/usr/bin/env node
// Runs when a Claude session starts in this repo or in one of its worktrees.
// Makes a fresh worktree usable (dependencies, push guard) and prints the current state of main.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const run = (cmd) => spawnSync(cmd, { shell: true, encoding: 'utf8' });
const out = (cmd) => (run(cmd).stdout || '').trim();

if (out('git rev-parse --is-inside-work-tree') !== 'true') process.exit(0);
run('node scripts/setup-git.mjs');
if (existsSync('package.json') && existsSync('pnpm-lock.yaml') && !existsSync('node_modules')) {
  run('pnpm install --frozen-lockfile --prefer-offline');
}
run('git fetch -q origin main');
const branch = out('git rev-parse --abbrev-ref HEAD');
const behind = out('git rev-list --count HEAD..origin/main') || '0';
const recent = out('git log --oneline -8 origin/main');
console.log(`Branch: ${branch}. Behind main by ${behind} commit(s).`);
console.log('Ship finished work with: pnpm ship "area: what changed". Never push by hand, never force.');
if (recent) console.log(`Latest on main:\n${recent}`);
