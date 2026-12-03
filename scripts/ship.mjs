#!/usr/bin/env node
// Ship the current work to main: commit, rebase on origin/main, check, fast-forward push.
// One command for every person and every agent:  pnpm ship "area: what changed"
// It never forces, never pushes a failing check, and tells you what landed on main while you worked.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const run = (cmd, show = false) =>
  spawnSync(cmd, { shell: true, encoding: 'utf8', stdio: show ? 'inherit' : 'pipe' });
const out = (cmd) => (run(cmd).stdout || '').trim();
const stop = (code, text) => {
  console.error(`\nSHIP STOPPED: ${text}`);
  process.exit(code);
};
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

const msg = process.argv.slice(2).join(' ').trim();
const gitDir = out('git rev-parse --absolute-git-dir');
if (!gitDir) stop(1, 'not inside a git repository.');
const rebasing = () => existsSync(join(gitDir, 'rebase-merge')) || existsSync(join(gitDir, 'rebase-apply'));
const conflictHelp = (files) =>
  `rebase conflict in:\n${files}\nOpen each file, keep both sides' intent, remove the conflict markers, ` +
  '`git add` the files, then run pnpm ship again (it continues the rebase for you). Conflict in ' +
  'src/contracts or a folder you do not own: `git rebase --abort` and ask your human.';

// 0. A rebase left open by an earlier ship: finish it here, so nobody has to run git rebase by hand.
while (rebasing()) {
  const unresolved = out('git diff --name-only --diff-filter=U');
  if (unresolved) stop(2, conflictHelp(unresolved));
  const markers = out('git grep -lE "^(<<<<<<<|>>>>>>>) " --cached');
  if (markers) stop(2, `conflict markers are still inside:\n${markers}\nClean them, \`git add\` the files, ship again.`);
  const c = run('git -c core.editor=true rebase --continue');
  if (c.status !== 0 && !out('git diff --name-only --diff-filter=U')) {
    stop(2, `could not continue the rebase:\n${c.stderr || c.stdout}`);
  }
}

// 1. Commit what is here.
if (out('git status --porcelain')) {
  if (!msg) stop(1, 'there are uncommitted changes. Run: pnpm ship "area: what changed"');
  run('git add -A');
  const staged = out('git diff --cached --name-only').split('\n').filter(Boolean);
  const secret = staged.filter((f) => /(^|\/)\.env($|\.)/.test(f) && !/\.env\.example$/.test(f));
  if (secret.length) {
    run(`git reset -q -- ${secret.map((f) => `"${f}"`).join(' ')}`);
    stop(1, `refusing to commit secret files: ${secret.join(', ')}. Add them to .gitignore.`);
  }
  const c = run(`git commit -q -m ${JSON.stringify(msg)}`);
  if (c.status !== 0) stop(1, `commit failed:\n${c.stderr || c.stdout}`);
}

// 2. Rebase, check, push. Retry when someone else shipped first.
let checked = false;
for (let attempt = 1; attempt <= 8; attempt++) {
  const f = run('git fetch -q origin main');
  if (f.status !== 0) stop(1, `cannot reach origin:\n${f.stderr}`);
  if (out('git rev-list --count origin/main..HEAD') === '0') {
    console.log('Nothing to ship: main already has everything from this branch.');
    process.exit(0);
  }
  const base = out('git merge-base HEAD origin/main');
  const incoming = out(`git log --oneline ${base}..origin/main`);
  const incomingFiles = out(`git diff --name-only ${base}..origin/main`).split('\n').filter(Boolean);
  const mine = new Set(out(`git diff --name-only ${base}..HEAD`).split('\n').filter(Boolean));
  // After a lost push race the check runs again only when the new commits could break this work:
  // shared shapes, dependencies, or a file this branch also changed. Otherwise push at once.
  const risky = incomingFiles.some(
    (p) => p.startsWith('src/contracts/') || p === 'package.json' || p === 'pnpm-lock.yaml' || mine.has(p),
  );

  if (incoming) {
    const r = run('git rebase origin/main');
    if (r.status !== 0) {
      stop(2, conflictHelp(out('git diff --name-only --diff-filter=U')));
    }
    console.log(`\nLanded on main while you worked (${incoming.split('\n').length}):`);
    console.log(incoming.split('\n').slice(0, 15).join('\n'));
    if (incomingFiles.some((p) => p.startsWith('src/contracts/'))) {
      console.log('NOTE: src/contracts changed. Read the new shapes before your next task.');
    }
    if (incomingFiles.some((p) => p === 'package.json' || p === 'pnpm-lock.yaml')) {
      console.log('Dependencies changed, installing...');
      run('pnpm install --frozen-lockfile --prefer-offline');
    }
  }

  if (!checked || risky) {
    const check = run('pnpm -s check', true);
    if (check.status !== 0) stop(1, 'the check failed. Nothing was pushed. Fix it and ship again.');
    checked = true;
  }

  const p = run('git push origin HEAD:main');
  if (p.status === 0) {
    console.log(`\nSHIPPED to main: ${out('git log --oneline -1')}`);
    process.exit(0);
  }
  const why = `${p.stderr}${p.stdout}`;
  if (/rejected|fetch first|non-fast-forward|not a fast-forward|failed to push/i.test(why)) {
    console.log(`Someone shipped first. Rebasing and trying again (${attempt}).`);
    sleep(300 + Math.floor(Math.random() * 1500));
    continue;
  }
  stop(1, `push failed:\n${why}`);
}
stop(1, 'main kept moving for 8 tries. Wait a minute and ship again.');
