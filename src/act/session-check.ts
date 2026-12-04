// What is on the signed in session machine, without reading a cookie, a token or a password:
//   node --env-file-if-exists=.env.local --import tsx src/act/session-check.ts
// It prints the machine's state, whether Chrome is up, and for the browser profile only file names, sizes and
// times, and per site the NUMBER of cookies and how many are kept on disk (never a name or a value).
import { actMachines } from "@/act/drive";
import { SESSION_KEY, SESSION_PROFILE } from "@/act/session";
import { sharedStore } from "@/store/shared";

async function main() {
  const raw = await sharedStore.getCached(SESSION_KEY);
  if (!raw) return console.log("no session saved");
  const saved = JSON.parse(raw) as { machineId: string; site: string; createdAt: string; stopped: boolean };
  const machines = actMachines();
  console.log(`session on ${saved.site}, machine ${saved.machineId}, state ${await machines.stateOf(saved.machineId)}, since ${saved.createdAt}`);
  const sh = async (label: string, cmd: string) => {
    const r = await machines.run(saved.machineId, cmd, { timeoutSeconds: 20 });
    console.log(`--- ${label}\n${(r.stdout + r.stderr).trim()}`);
  };
  await sh("chrome up (debug port answers)", "curl -sf http://127.0.0.1:9222/json/version >/dev/null && echo yes || echo no");
  await sh("profile files (names, sizes, times only)", `cd ${SESSION_PROFILE}/Default 2>/dev/null && ls -l --time-style=+%H:%M:%S Cookies Cookies-journal 'Login Data' 'Web Data' 2>&1 | awk '{print $5, $6, $7}'; date +%H:%M:%S`);
  await sh("cookie counts per site (no names, no values)", `python3 - <<'EOF'\nimport sqlite3\nc = sqlite3.connect("file:${SESSION_PROFILE}/Default/Cookies?mode=ro&immutable=1", uri=True)\nfor host, n, kept in c.execute("select host_key, count(*), sum(is_persistent) from cookies where host_key like '%getyourguide%' group by host_key"):\n    print(host, n, "kept on disk:", kept)\nEOF`);
  await sh("disk free", "df -h /home/user | tail -1");
}
void main().then(() => process.exit(0));
