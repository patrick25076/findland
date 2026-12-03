// SELECT answers as rows. A flat table comes back as `rows[N]{a,b,c}:` followed by one comma separated line per
// row, strings in JSON quotes. A table too large for one answer comes back as a preview: it is read page by page.
import { select } from "./select";

export type Row = Record<string, string | null>;
const PAGE = 60;

/** One row of SELECT's table answer: values split on commas, strings in JSON quotes. */
export function splitRow(line: string): (string | null)[] {
  const out: (string | null)[] = [];
  let i = 0;
  while (i <= line.length) {
    if (line[i] === '"') {
      let j = i + 1;
      while (j < line.length && line[j] !== '"') j += line[j] === "\\" ? 2 : 1;
      try {
        out.push(JSON.parse(line.slice(i, j + 1)));
      } catch {
        out.push(line.slice(i + 1, j));
      }
      i = j + 2;
    } else {
      let j = line.indexOf(",", i);
      if (j === -1) j = line.length;
      const v = line.slice(i, j).trim();
      out.push(v === "null" || v === "" ? null : v);
      i = j + 1;
    }
  }
  return out;
}

export function parseRows(text: string): Row[] {
  const lines = text.split("\n");
  const head = lines.findIndex((l) => /^rows\[\d+\]\{/.test(l));
  if (head === -1) return [];
  const cols = /\{([^}]*)\}/.exec(lines[head])![1].split(",");
  const rows: Row[] = [];
  for (const line of lines.slice(head + 1)) {
    if (!line.startsWith("  ")) break;
    const v = splitRow(line.trim());
    rows.push(Object.fromEntries(cols.map((c, i) => [c, v[i] ?? null])));
  }
  return rows;
}

export const quote = (s: string) => `'${s.replace(/'/g, "''")}'`;

/** Runs one query and returns every row, the id of the saved fetch or search set, and how many queries it took. */
export async function selectRows(query: string, what: string): Promise<{ rows: Row[]; sourceSet?: string; queries: number; warning?: string }> {
  const answer = await select(query, what);
  const sourceSet = /(?:Fetch|Search) result set: (\w+)/.exec(answer)?.[1];
  const warning = /WARNING: [^"\n]*/.exec(answer)?.[0];
  if (!/This is a preview/.test(answer)) return { rows: parseRows(answer), sourceSet, queries: 1, warning };
  const id = /result_set_id: (\w+)/.exec(answer)?.[1];
  const total = Number(/total_rows: (\d+)/.exec(answer)?.[1] ?? 0);
  const rows: Row[] = [];
  let queries = 1;
  for (let offset = 0; id && offset < total; offset += PAGE) {
    queries += 1;
    rows.push(...parseRows(await select(`SELECT *\nFROM ${id}\nLIMIT ${PAGE} OFFSET ${offset}`, `${what} rows ${offset}+`)));
  }
  return { rows, sourceSet, queries, warning };
}
