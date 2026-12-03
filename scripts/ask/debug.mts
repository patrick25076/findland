import { defaultDeps, promptFor, keywords } from "../../src/ask/ask-business";

// Shows what each step returns for one question: the pages found and each page's raw answer.
const [site, question] = [process.argv[2], process.argv[3]];
const d = defaultDeps();
const kw = keywords(question);
for (const q of [question, kw, `${kw} FAQ information`]) console.log(q, (await d.search(q, site)).map((r) => r.url));
const urls = process.argv.slice(4);
if (urls.length) for (const p of await d.fetchAnswers(urls, promptFor(question))) console.log(p.url, JSON.stringify(p.structured));
process.exit(0);
