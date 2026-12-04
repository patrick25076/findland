// One real call, to see the shape of a choice answer and the price of one business.
//   pnpm dlx tsx --env-file-if-exists=.env.local scripts/keenable/decisions-probe.mts
import { decide } from "../../src/openai/decisions";

const text =
  "Husky safari 10 km. Price/person: EUR 240. Price/Child: 3-12 yrs.: EUR 165. Prices include return transport from your hotel in Rovaniemi. " +
  "Season: DEC 2026 – 3rd APRIL 2027. Total duration including transportation is approx. 3,5 hours.";
const r = await decide(
  text,
  [
    { type: "predicate", name: "husky", instructions: "Does this business itself run husky or sled dog rides?" },
    { type: "predicate", name: "restaurant", instructions: "Is this business a restaurant?" },
    {
      type: "choice",
      name: "hotel_pickup",
      instructions: "Is pickup from the hotel included in the price?",
      choices: [{ value: "yes" }, { value: "no" }, { value: "not stated", description: "The text does not say" }],
    },
  ],
  "probe",
);
console.log(JSON.stringify(r.raw, null, 1).slice(0, 3000));
console.log(r.answers);
process.exit(0);
