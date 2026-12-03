import { z } from "zod";
import { findOutdoor } from "@/outdoor/outdoor";

export const OutdoorInput = z.object({
  query: z.string().optional().describe('What the guest wants to do outdoors, e.g. "ski track", "hiking trail", "ice rink", "viewpoint"'),
  town: z.string().optional().describe("Town in Finland, e.g. Rovaniemi"),
  limit: z.number().int().min(1).max(20).optional().describe("How many places, 1 to 20. Default 10"),
});

// Read-only. Public outdoor places from Lipas: information only, free to use, nothing to book.
export async function findOutdoorPlaces(input: z.infer<typeof OutdoorInput>) {
  const town = input.town ?? "Rovaniemi";
  const found = await findOutdoor(town, input.query, input.limit ?? 10);
  if (!found) return { error: `No outdoor places known for ${town} yet. Rovaniemi has them.` };
  return {
    ...found,
    note: "Public outdoor places, information only. They are not businesses and cannot be booked. For guided tours use find_businesses.",
    places: found.places.map((p) => ({
      id: p.id,
      name: p.name,
      type: p.type,
      kmFromCentre: p.kmFromCentre,
      lat: p.lat,
      lng: p.lng,
      lengthKm: p.lengthKm,
      lit: p.lit,
      address: p.address,
      website: p.website,
      bookable: false,
      sourceUrl: p.sourceUrl,
    })),
  };
}
