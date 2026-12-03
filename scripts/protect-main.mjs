#!/usr/bin/env node
// Run ONCE by the repo owner after the first push to GitHub:  node scripts/protect-main.mjs
// Asks GitHub itself to refuse force pushes and deletion of main, for every person and every tool.
// Direct pushes stay allowed. Needs the `gh` CLI signed in as a repo admin. NOT TESTED before the event:
// if it fails, the local push guard (.githooks/pre-push) still protects everyone who ran `pnpm install`.
import { spawnSync } from 'node:child_process';

const body = {
  name: 'main only moves forward',
  target: 'branch',
  enforcement: 'active',
  conditions: { ref_name: { include: ['~DEFAULT_BRANCH'], exclude: [] } },
  rules: [{ type: 'non_fast_forward' }, { type: 'deletion' }],
};
const r = spawnSync('gh api -X POST repos/{owner}/{repo}/rulesets --input -', {
  shell: true, encoding: 'utf8', input: JSON.stringify(body),
});
if (r.status === 0) console.log('GitHub now blocks force pushes and deletion of main.');
else console.error(`Could not create the rule:\n${r.stderr || r.stdout}\nThe local push guard still applies.`);
process.exit(r.status ?? 1);
