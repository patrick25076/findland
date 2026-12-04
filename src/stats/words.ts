// Today's use in plain words, for /stats and the strip on /live. One place, so both say the same thing.
import type { Usage } from "@/stats/usage";

export type StatLine = { label: string; value: string; small?: string };
export type StatsView = { day: string; line: string; lines: StatLine[]; assistants: StatLine[]; note: string; readAt: string };

const isSearch = (tool: string) => /^(find_|compare_|search)/.test(tool);
const isAvailability = (tool: string) => /availab/.test(tool);
const isBooking = (tool: string) => tool === "request_booking";

function sum(u: Usage, pick: (tool: string) => boolean): number {
  return Object.entries(u.byTool).reduce((n, [tool, c]) => (pick(tool) ? n + c : n), 0);
}

const n = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

export function statsView(u: Usage): StatsView {
  const searches = sum(u, isSearch);
  const checks = sum(u, isAvailability);
  const bookings = sum(u, isBooking);
  const rest = u.calls - searches - checks - bookings;
  const none = u.calls === 0;
  return {
    day: u.day,
    readAt: u.readAt,
    line: none
      ? "The connector today: no calls yet."
      : `The connector today: ${n(u.callers, "caller")}, ${n(searches, "search", "searches")}, ${n(checks, "availability check")}, ${n(bookings, "booking request")}. ` +
        `ChatGPT ${u.byClient.ChatGPT}, Claude ${u.byClient.Claude}. Other clients, counted apart: ${u.byClient.other}.`,
    lines: [
      {
        label: "Different callers today",
        value: String(u.callers),
        small:
          u.callers === 0 && u.unmarked > 0
            ? `${u.unmarked} ${u.unmarked === 1 ? "call" : "calls"} came with no mark of who was calling, so we cannot say how many callers that was`
            : none
              ? "Nobody has used the connector yet today"
              : u.unmarked > 0
                ? `An estimate, within about 1 in 100, of the callers whose assistant names them (ChatGPT does). ${u.unmarked} ${u.unmarked === 1 ? "call" : "calls"} came with no such id and ${u.unmarked === 1 ? "is" : "are"} not in this figure`
                : "An estimate, within about 1 in 100",
      },
      { label: "Searches", value: String(searches), small: searches ? undefined : "No searches yet today" },
      { label: "Availability checks", value: String(checks), small: checks ? undefined : "No availability checks yet today" },
      { label: "Booking requests", value: String(bookings), small: bookings ? undefined : "No booking requests yet today" },
      { label: "Other questions and follow-ups", value: String(rest), small: "Reading one business, checking a booking, asking a business a question" },
    ],
    assistants: [
      { label: "From ChatGPT", value: String(u.byClient.ChatGPT) },
      { label: "From Claude", value: String(u.byClient.Claude) },
      { label: "Scripts and other clients", value: String(u.byClient.other), small: "Counted apart: left out of every figure on the left" },
      ...(u.before
        ? [
            { label: "Earlier today, from ChatGPT", value: String(u.before.ChatGPT), small: "Counted before our own test clients were split out, so it includes our own tests. Read from the first counter, as it was" },
            { label: "Earlier today, from Claude", value: String(u.before.Claude), small: "Same: includes our own tests" },
            { label: "Earlier today, from other clients", value: String(u.before.other), small: "Mostly our own scripts" },
          ]
        : []),
    ],
    note:
      "What is counted: every time an assistant uses a FindLand tool, one is added to a counter for that tool, that hour and that assistant. " +
      "A caller is one assistant on one network address. ChatGPT and Claude call from their own servers, so this is not an exact count of people. " +
      "Calls from our own test scripts are left out. Calls from other clients, such as scripts or other assistants, are counted apart and not in the figures above. " +
      "Tests we do by hand in ChatGPT and Claude are still counted there, so these figures include our own team's testing. No personal data is kept: no names, no questions, no network addresses." +
      (u.shared ? "" : " This copy runs without the shared store, so it only counts its own calls."),
  };
}
