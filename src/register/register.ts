import { z } from "zod";

/** One company as the Finnish company register (PRH) holds it. */
export type RegisteredCompany = {
  businessId: string;
  /** Current legal name. */
  name: string;
  /** Current legal name, trade names and other names still in force. */
  names: string[];
  since: number;
  active: boolean;
};

export interface Register {
  /** Exact lookup by business ID. Null when the register has no such company. */
  byBusinessId(businessId: string): Promise<RegisteredCompany | null>;
}

const TIMEOUT_MS = 4000;
const API = "https://avoindata.prh.fi/opendata-ytj-api/v3/companies";

const NameSchema = z.object({
  name: z.string(),
  type: z.string().optional(),
  endDate: z.string().nullish(),
});

const CompanySchema = z.object({
  businessId: z.object({ value: z.string(), registrationDate: z.string().nullish() }),
  names: z.array(NameSchema).default([]),
  companySituations: z.array(z.unknown()).default([]),
  tradeRegisterStatus: z.string().nullish(),
  status: z.string().nullish(),
  registrationDate: z.string().nullish(),
  endDate: z.string().nullish(),
});

const AnswerSchema = z.object({ companies: z.array(CompanySchema) });

function toCompany(c: z.infer<typeof CompanySchema>): RegisteredCompany | null {
  const current = c.names.filter((n) => !n.endDate);
  const legal = current.find((n) => n.type === "1") ?? current[0];
  const dates = [c.registrationDate, c.businessId.registrationDate].filter((d): d is string => !!d).sort();
  const since = Number(dates[0]?.slice(0, 4));
  if (!legal || !Number.isInteger(since) || since < 1800) return null;
  return {
    businessId: c.businessId.value,
    name: legal.name,
    names: current.map((n) => n.name),
    since,
    // Code lists REK_KDI and STATUS3: "1" = in the trade register, "2" = business ID valid.
    active: c.tradeRegisterStatus === "1" && c.status === "2" && !c.endDate && c.companySituations.length === 0,
  };
}

export const prhRegister: Register = {
  async byBusinessId(businessId) {
    const started = performance.now();
    const log = (ok: boolean, detail: string) =>
      console.log(`[prh] businessId ${businessId} ${Math.round(performance.now() - started)}ms ${ok ? "ok" : "error"} ${detail}`);
    try {
      const res = await fetch(`${API}?businessId=${encodeURIComponent(businessId)}`, {
        headers: { accept: "application/json", "user-agent": "findland" },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const { companies } = AnswerSchema.parse(await res.json());
      const exact = companies.filter((c) => c.businessId.value === businessId);
      log(true, `${exact.length} found`);
      return exact.length === 1 ? toCompany(exact[0]) : null;
    } catch (err) {
      log(false, (err as Error).message);
      throw err;
    }
  },
};

export const fakeRegister: Register = {
  async byBusinessId(businessId) {
    if (businessId !== "0892158-4") return null;
    return {
      businessId,
      name: "Lapland Safaris Group Oy",
      names: ["Lapland Safaris Group Oy", "Lapin Safarit", "Arctic Safaris"],
      since: 1992,
      active: true,
    };
  },
};

/** The real register needs no key. USE_REAL_PRH=0 switches to the fake (network down). */
export function register(): Register {
  return process.env.USE_REAL_PRH === "0" ? fakeRegister : prhRegister;
}
