import { z } from "zod";
import { DoorSchema } from "@/contracts/door";

export const PlacedSchema = z.enum(["geocoded", "near-centre", "osm"]);

export const TownDoorSchema = DoorSchema.extend({
  kind: z.string(),
  lat: z.number(),
  lng: z.number(),
  placed: PlacedSchema,
  logo: z.string().optional(),
  // Where the door came from in a merged town file. Missing means Keenable.
  source: z.enum(["keenable", "osm", "keenable+osm"]).optional(),
  // The municipality of a Lapland resort ("Kittilä" for Levi).
  municipality: z.string().optional(),
});
export type TownDoor = z.infer<typeof TownDoorSchema>;

export const TownSchema = z.object({
  town: z.string(),
  centre: z.object({ lat: z.number(), lng: z.number() }),
  builtAt: z.iso.datetime({ offset: true }),
  doors: z.array(TownDoorSchema),
});
export type Town = z.infer<typeof TownSchema>;

export type TownEvent =
  | { type: "start"; town: string; centre: { lat: number; lng: number }; sites: number }
  | { type: "door"; id: string; name: string; kind: string; lat: number; lng: number; bookingMethod: string; door: TownDoor }
  | { type: "skip"; site: string; reason: string }
  | { type: "done"; town: string; doors: number; seconds: number }
  | { type: "error"; message: string };
