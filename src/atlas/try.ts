// Run one of the three tools by hand:
//   pnpm dlx tsx src/atlas/try.ts get_there '{"from":"Helsinki","date":"2026-12-11","people":2}'
// ATLAS_FAKE=1 answers from the recorded files, with no network.
const [tool, json] = process.argv.slice(2);

async function main() {
  const input = JSON.parse(json ?? "{}");
  const t0 = Date.now();
  let out: unknown;
  if (tool === "get_there") out = await (await import("@/atlas/get-there")).getThere(input);
  else if (tool === "local_conditions") out = await (await import("@/atlas/conditions")).localConditions(input);
  else if (tool === "plan_weekend") out = await (await import("@/atlas/plan")).planWeekend(input);
  else throw new Error("tool must be get_there, local_conditions or plan_weekend");
  console.log(JSON.stringify(out, null, 2));
  console.error(`${tool} ${Date.now() - t0}ms`);
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
