// Every company the Finnish company register (PRH, open data, CC BY 4.0) lists in a town, kept small:
// name, business ID, line of business and the website the company itself gave the register.
// Run:  pnpm dlx tsx scripts/tours/register.ts
// Writes data/towns/rovaniemi.register.json. scripts/tours/build.ts reads profiles only for the ones with a website.
import { writeFileSync } from "node:fs";

const API = "https://avoindata.prh.fi/opendata-ytj-api/v3/companies";
const TOWN = "Rovaniemi";
const OUT = "data/towns/rovaniemi.register.json";

type Raw = {
  businessId: { value: string };
  names?: { name: string; type?: string; endDate?: string | null }[];
  mainBusinessLine?: { type?: string; descriptions?: { languageCode: string; description: string }[] };
  website?: { url?: string };
  tradeRegisterStatus?: string | null;
  status?: string | null;
  endDate?: string | null;
  companySituations?: unknown[];
};

async function page(n: number): Promise<{ totalResults: number; companies: Raw[] }> {
  for (let attempt = 0; ; attempt++) {
    const started = performance.now();
    try {
      const res = await fetch(`${API}?location=${TOWN}&page=${n}`, {
        headers: { accept: "application/json", "user-agent": "findland" },
        signal: AbortSignal.timeout(20_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const j = await res.json();
      console.log(`[prh] companies in ${TOWN} page ${n} ${Math.round(performance.now() - started)}ms ok ${j.companies.length} rows`);
      return j;
    } catch (e) {
      console.log(`[prh] companies in ${TOWN} page ${n} ${Math.round(performance.now() - started)}ms error ${(e as Error).message}`);
      if (attempt >= 2) throw e;
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

async function main() {
  const first = await page(1);
  const all = [...first.companies];
  for (let n = 2; all.length < first.totalResults && n <= 80; n++) {
    const p = await page(n);
    if (p.companies.length === 0) break;
    all.push(...p.companies);
    await new Promise((r) => setTimeout(r, 300));
  }
  const companies = all.map((c) => {
    const current = (c.names ?? []).filter((x) => !x.endDate);
    const legal = current.find((x) => x.type === "1") ?? current[0];
    const trade = current.filter((x) => x !== legal).map((x) => x.name);
    return {
      businessId: c.businessId.value,
      name: legal?.name ?? "",
      ...(trade.length ? { tradeNames: trade.slice(0, 4) } : {}),
      // Code lists REK_KDI and STATUS3: "1" = in the trade register, "2" = business ID valid.
      active: c.tradeRegisterStatus === "1" && c.status === "2" && !c.endDate && (c.companySituations ?? []).length === 0,
      line: c.mainBusinessLine?.type,
      lineText: c.mainBusinessLine?.descriptions?.find((d) => d.languageCode === "3")?.description,
      website: c.website?.url?.trim() || undefined,
    };
  });
  const active = companies.filter((c) => c.active);
  const out = {
    town: TOWN,
    source: "Finnish Patent and Registration Office (PRH), open data of the Business Information System (YTJ), CC BY 4.0",
    sourceUrl: `${API}?location=${TOWN}`,
    readAt: new Date().toISOString(),
    listed: companies.length,
    active: active.length,
    activeWithWebsite: active.filter((c) => c.website).length,
    // Housing companies (line 68) share their property manager's site: counted, not kept.
    housingCompaniesWithWebsite: active.filter((c) => c.website && c.line?.startsWith("68")).length,
    companies: active
      .filter((c) => c.website && !c.line?.startsWith("68"))
      .map((c) => ({ businessId: c.businessId, name: c.name, tradeNames: c.tradeNames, line: c.line, lineText: c.lineText, website: c.website })),
  };
  writeFileSync(OUT, JSON.stringify(out, null, 1) + "\n");
  console.log(`${out.listed} companies listed in ${TOWN}, ${out.active} active in the trade register, ${out.activeWithWebsite} of those gave the register a website`);
}

main();
