import { prhRegister } from "@/register/register";
import { namesAgree } from "@/register/registered-fact";
const cases: [string, string, string][] = [
  ["Kiviniemi Rent", "kiviniemirent", "1039821-9"], ["Autovuokraamo Rovaniemi & Oulu", "", "3471722-9"],
  ["Mainoa Craft & Design Shop", "mainoa", "2328720-0"], ["Arctic GM", "arcticgm", "3367488-8"],
  ["LAURI", "laurihouse", "2860272-4"], ["SIXT", "sixt", "2275518-0"], ["Rese", "rese", "2841301-8"],
  ["Wild Nordic", "wildnordic", "2122839-7"], ["LVI-PITKÄLÄ ROVANIEMI OY", "lvipitkala", "3289296-3"],
  ["LVI-PITKÄLÄ ROVANIEMI OY", "lvipitkala", "2588144-9"], ["Apukka Resort", "apukkaresort", "2997132-9"],
  ["Apukka Resort", "apukkaresort", "0192187-2"], ["Mika Keskitalo", "mikakeskitalo", "3583823-3"],
  ["Polarised Tours", "", "3398524-8"], ["Tahvon Paja", "", "2979273-4"],
];
(async () => {
  for (const [door, dom, id] of cases) {
    const c = await prhRegister.byBusinessId(id);
    console.log("##", door, id, c?.active, JSON.stringify(c?.names), "agree:", c?.names.filter((n) => namesAgree(n, door) || (!!dom && namesAgree(n, dom))));
  }
})();
