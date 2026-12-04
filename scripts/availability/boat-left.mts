// Lists the boat machines that are not deleted, with their label, so a machine left running is seen.
// node --env-file-if-exists=.env.local --import tsx scripts/availability/boat-left.mts
import { getBoat } from "../../browser/boat/machines";

const left = (await getBoat().list()).filter((m) => m.state !== "deleted");
console.log("machines not deleted:", left.length);
for (const m of left) console.log(JSON.stringify(m).slice(0, 300));
