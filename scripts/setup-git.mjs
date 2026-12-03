#!/usr/bin/env node
// Git settings every clone of this repo needs. Runs on `pnpm install` (prepare) and when a Claude session starts.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const git = (args) => spawnSync(`git ${args}`, { shell: true, encoding: 'utf8' });
if ((git('rev-parse --is-inside-work-tree').stdout || '').trim() !== 'true') process.exit(0);
if (existsSync('.githooks')) git('config core.hooksPath .githooks'); // push guard: main only moves forward
git('config pull.rebase true'); // never a merge commit from a pull
git('config rerere.enabled true'); // remember how a conflict was solved
git('config merge.conflictStyle zdiff3'); // show the common ancestor in conflicts
git('config fetch.prune true');
