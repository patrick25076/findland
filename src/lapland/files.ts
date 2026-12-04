// The per-town files of the Lapland towns, key -> parsed file. The lead adds one import line per town when
// its file ships, for example:
//   import levi from "../../data/towns/levi.merged.json";   ...   export const LAPLAND_FILES = { levi };
import type { TownDoor } from "@/town/town";
import { TownDoorSchema } from "@/town/town";

export type LaplandFile = { doors: unknown[] };

// One import pair per live town: its doors and its booking-engine read.
import levi from "../../data/towns/levi.merged.json";
import leviEngines from "../../data/towns/levi.engines.json";

import yllas from "../../data/towns/yllas.merged.json";
import yllasEngines from "../../data/towns/yllas.engines.json";
import saariselka from "../../data/towns/saariselka.merged.json";
import saariselkaEngines from "../../data/towns/saariselka.engines.json";

import inari from "../../data/towns/inari.merged.json";
import inariEngines from "../../data/towns/inari.engines.json";

import ivalo from "../../data/towns/ivalo.merged.json";
import ivaloEngines from "../../data/towns/ivalo.engines.json";

import luosto from "../../data/towns/luosto.merged.json";
import luostoEngines from "../../data/towns/luosto.engines.json";

import pyha from "../../data/towns/pyha.merged.json";
import pyhaEngines from "../../data/towns/pyha.engines.json";

import sodankyla from "../../data/towns/sodankyla.merged.json";
import sodankylaEngines from "../../data/towns/sodankyla.engines.json";

import kemi from "../../data/towns/kemi.merged.json";
import kemiEngines from "../../data/towns/kemi.engines.json";

import kilpisjarvi from "../../data/towns/kilpisjarvi.merged.json";
import kilpisjarviEngines from "../../data/towns/kilpisjarvi.engines.json";

import kemijarvi from "../../data/towns/kemijarvi.merged.json";
import kemijarviEngines from "../../data/towns/kemijarvi.engines.json";

import tornio from "../../data/towns/tornio.merged.json";
import tornioEngines from "../../data/towns/tornio.engines.json";

import utsjoki from "../../data/towns/utsjoki.merged.json";
import utsjokiEngines from "../../data/towns/utsjoki.engines.json";

import hetta from "../../data/towns/hetta.merged.json";
import hettaEngines from "../../data/towns/hetta.engines.json";

import muonio from "../../data/towns/muonio.merged.json";
import muonioEngines from "../../data/towns/muonio.engines.json";

import pello from "../../data/towns/pello.merged.json";
import pelloEngines from "../../data/towns/pello.engines.json";
import ranua from "../../data/towns/ranua.merged.json";
import ranuaEngines from "../../data/towns/ranua.engines.json";

import salla from "../../data/towns/salla.merged.json";
import sallaEngines from "../../data/towns/salla.engines.json";

import posio from "../../data/towns/posio.merged.json";
import posioEngines from "../../data/towns/posio.engines.json";

export const LAPLAND_FILES: Record<string, LaplandFile> = { levi, yllas, saariselka, inari, ivalo, luosto, pyha, sodankyla, kemi, kilpisjarvi, kemijarvi, tornio, utsjoki, hetta, muonio, pello, ranua, salla, posio };
export const LAPLAND_ENGINES: { doors: unknown }[] = [leviEngines, yllasEngines, saariselkaEngines, inariEngines, ivaloEngines, luostoEngines, pyhaEngines, sodankylaEngines, kemiEngines, kilpisjarviEngines, kemijarviEngines, tornioEngines, utsjokiEngines, hettaEngines, muonioEngines, pelloEngines, ranuaEngines, sallaEngines, posioEngines];

/** For tests: put a fixture file in place of a town's file. Pass undefined to remove it again. */
export function injectLaplandFile(key: string, file: LaplandFile | undefined) {
  if (file) LAPLAND_FILES[key] = file;
  else delete LAPLAND_FILES[key];
}

const parsed = new WeakMap<LaplandFile, TownDoor[]>();

/** The valid doors of one town file (rows that fail the schema are left out). */
export function lapDoors(file: LaplandFile | undefined): TownDoor[] {
  if (!file) return [];
  let doors = parsed.get(file);
  if (!doors) {
    doors = file.doors.flatMap((d) => {
      const p = TownDoorSchema.safeParse(d);
      return p.success ? [p.data] : [];
    });
    parsed.set(file, doors);
  }
  return doors;
}

/** The door with this id in any Lapland town file. */
export function lapDoorById(id: string): TownDoor | undefined {
  for (const file of Object.values(LAPLAND_FILES)) {
    const d = lapDoors(file).find((x) => x.id === id);
    if (d) return d;
  }
  return undefined;
}
