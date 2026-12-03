import { CompareTableSchema, type CompareTable } from "@/contracts/compare";
import { tableKey } from "@/compare/kinds";
import { sharedStore } from "@/store/shared";

const KEEP_SECONDS = 14 * 24 * 3600;
const MEMORY_MS = 30_000;

const memory = new Map<string, { at: number; table: CompareTable | null }>();

export async function readTable(town: string, kind: string): Promise<CompareTable | null> {
  const key = tableKey(town, kind);
  const hit = memory.get(key);
  if (hit && Date.now() - hit.at < MEMORY_MS) return hit.table;
  const raw = await sharedStore.getCached(key);
  let table: CompareTable | null = null;
  if (raw) {
    const parsed = CompareTableSchema.safeParse(JSON.parse(raw));
    if (parsed.success) table = parsed.data;
    else console.log(`compare ${key}: stored table does not match the shape`);
  }
  memory.set(key, { at: Date.now(), table });
  return table;
}

export async function writeTable(table: CompareTable): Promise<void> {
  const key = tableKey(table.town, table.kind);
  await sharedStore.setCached(key, JSON.stringify(CompareTableSchema.parse(table)), KEEP_SECONDS);
  memory.delete(key);
}
