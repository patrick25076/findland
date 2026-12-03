import { DoorSchema, type Door } from "@/contracts/door";
import { DoorCard } from "@/doors/card/door-card";

// Two made-up businesses on .example addresses, to check the card with different logos and colours.
const readAt = "2026-12-03T08:00:00.000Z";

function svgLogo(bg: string, fg: string, letter: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" rx="12" fill="${bg}"/><text x="32" y="44" font-family="Arial" font-size="34" font-weight="bold" text-anchor="middle" fill="${fg}">${letter}</text></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

function sample(id: string, name: string, site: string, logo: string, status: Door["status"], services: string[], area: string, hours: string): Door {
  return DoorSchema.parse({
    id,
    name,
    town: "Rovaniemi",
    website: site,
    offers: services.map((s) => ({ name: s })),
    hours,
    bookingMethod: "phone",
    status,
    facts: [
      ...services.map((s) => ({ about: "offer", value: s, sourceUrl: `${site}/palvelut`, readAt })),
      { about: "area", value: area, sourceUrl: `${site}/yhteystiedot`, readAt },
      { about: "hours", value: hours, sourceUrl: `${site}/yhteystiedot`, readAt },
      { about: "phone", value: "+358 40 000 0001", sourceUrl: `${site}/yhteystiedot`, readAt },
      { about: "logo", value: logo, sourceUrl: site, readAt },
    ],
  });
}

const samples: Door[] = [
  sample(
    "sample-ounas-putki",
    "Ounas Putki Oy",
    "https://ounas-putki.example",
    svgLogo("#e8590c", "#ffffff", "O"),
    "claimed",
    ["Leaking pipes and taps", "Water heater install", "Emergency call-outs"],
    "Rovaniemi and 30 km around",
    "Mon to Fri 7:00 to 16:00",
  ),
  sample(
    "sample-napapiiri-lvi",
    "Napapiirin LVI",
    "https://napapiiri-lvi.example",
    svgLogo("#ffffff", "#1971c2", "N"),
    "unclaimed",
    ["Bathroom renovation", "Drain cleaning"],
    "Rovaniemi town centre",
    "Mon to Sat 8:00 to 18:00",
  ),
];

export default function CardPreview() {
  return (
    <>
      <h1 className="text-2xl font-bold">Business card preview</h1>
      {samples.map((d) => (
        <DoorCard key={d.id} door={d} />
      ))}
    </>
  );
}
