// Read the Finnish company register (PRH open data, CC BY 4.0) by postcode for one Lapland town and keep
// the active companies of the lines a traveller uses. The register's location filter is the postal city,
// not the municipality, so the postcodes of the town registry are asked one by one.
// Run: ./node_modules/.bin/tsx scripts/lapland/prh.ts levi
// Writes data/prh/<key>-prh-<date>.json. Companies only: the c/o line of an address is never kept.
import { mkdirSync, writeFileSync } from "node:fs";
import { laplandTown } from "@/lapland/towns";

const API = "https://avoindata.prh.fi/opendata-ytj-api/v3/companies";
const t = laplandTown(process.argv[2]);
if (!t) {
  console.error("Usage: prh.ts <town key>");
  process.exit(1);
}

type Raw = {
  businessId: { value: string; registrationDate?: string };
  names?: { name: string; type?: string; endDate?: string | null }[];
  mainBusinessLine?: { type?: string; descriptions?: { languageCode: string; description: string }[] };
  website?: { url?: string };
  companyForms?: { type?: string; descriptions?: { languageCode: string; description: string }[] }[];
  addresses?: { type?: number; street?: string; buildingNumber?: string; postCode?: string; postOffices?: { city: string; languageCode: string }[] }[];
  tradeRegisterStatus?: string | null;
  status?: string | null;
  endDate?: string | null;
  companySituations?: unknown[];
};

// Lines (TOL 2008): 55 stays, 56 food, 79 travel and tour operators, 93 sports and recreation, taxis and
// transfers, equipment rental, ski schools, saunas and spas. Shops (47) are kept only with a website.
const LINES = /^(55|56|79|93|4932|4939|7721|7729|8551|9604|5030|7712)/;
const SHOPS = /^(4764|4771|4778|4789|4776)/;

async function page(postCode: string, n: number): Promise<{ totalResults: number; companies: Raw[] }> {
  for (let attempt = 0; ; attempt++) {
    const started = performance.now();
    try {
      const res = await fetch(`${API}?postCode=${postCode}&page=${n}`, {
        headers: { accept: "application/json", "user-agent": "findland" },
        signal: AbortSignal.timeout(25_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const j = (await res.json()) as { totalResults: number; companies: Raw[] };
      console.log(`[prh] postcode ${postCode} page ${n} ${Math.round(performance.now() - started)}ms ok ${j.companies.length} rows`);
      return j;
    } catch (e) {
      console.log(`[prh] postcode ${postCode} page ${n} ${Math.round(performance.now() - started)}ms error ${(e as Error).message}`);
      if (attempt >= 2) throw e;
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

async function main() {
  const all: Raw[] = [];
  for (const code of t!.postcodes) {
    const first = await page(code, 1);
    all.push(...first.companies);
    for (let n = 2; (n - 1) * 100 < first.totalResults && n <= 60; n++) {
      await new Promise((r) => setTimeout(r, 400));
      all.push(...(await page(code, n)).companies);
    }
  }
  const seen = new Set<string>();
  const rows = [];
  let inactive = 0;
  for (const c of all) {
    if (seen.has(c.businessId.value)) continue;
    seen.add(c.businessId.value);
    const active = c.tradeRegisterStatus === "1" && c.status === "2" && !c.endDate && (c.companySituations ?? []).length === 0;
    if (!active) {
      inactive++;
      continue;
    }
    const line = c.mainBusinessLine?.type ?? "";
    const website = c.website?.url?.trim() || undefined;
    if (!(LINES.test(line) || (SHOPS.test(line) && website))) continue;
    const current = (c.names ?? []).filter((x) => !x.endDate);
    const legal = current.find((x) => x.type === "1") ?? current[0];
    const trade = current.filter((x) => x !== legal).map((x) => x.name);
    const visit = (c.addresses ?? []).find((a) => a.type === 1);
    rows.push({
      businessId: c.businessId.value,
      name: legal?.name ?? "",
      ...(trade.length ? { tradeNames: trade.slice(0, 4) } : {}),
      line,
      lineText: c.mainBusinessLine?.descriptions?.find((d) => d.languageCode === "3")?.description,
      form: c.companyForms?.[0]?.descriptions?.find((d) => d.languageCode === "3")?.description,
      formCode: c.companyForms?.[0]?.type,
      website,
      address: visit?.street ? `${visit.street} ${visit.buildingNumber ?? ""}, ${visit.postCode} ${visit.postOffices?.[0]?.city ?? ""}`.replace(/\s+/g, " ").replace(" ,", ",") : undefined,
      registered: c.businessId.registrationDate,
    });
  }
  mkdirSync("data/prh", { recursive: true });
  const out = `data/prh/${t!.key}-prh-${new Date().toISOString().slice(0, 10)}.json`;
  writeFileSync(
    out,
    JSON.stringify(
      {
        town: t!.key,
        source: "Finnish Patent and Registration Office (PRH), open data of the Business Information System (YTJ), CC BY 4.0",
        sourceUrl: `${API}?postCode=${t!.postcodes.join(",")}`,
        readAt: new Date().toISOString(),
        listed: seen.size,
        inactive,
        kept: rows.length,
        companies: rows,
      },
      null,
      1,
    ) + "\n",
  );
  console.log(`${t!.key}: ${seen.size} companies listed, ${inactive} not active, ${rows.length} kept (${rows.filter((r) => r.website).length} with a website) -> ${out}`);
}
main();
