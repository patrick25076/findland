// findland.app/support: the help page and the public documentation of the connector. The app directories of
// ChatGPT and Claude each ask for a support address, setup and usage instructions and example prompts.
import { page } from "@/edition-site/shell";
import { SUPPORT_EMAIL } from "@/pay/pages";

// The issue tracker works today. The mail address is shown once the lead confirms that mail to it arrives
// (4 December: findland.app had no mail record), by setting SUPPORT_EMAIL_LIVE=1.
const ISSUES = "https://github.com/patrick25076/findland/issues";

function body(mailWorks: boolean): string {
  const mail = mailWorks ? ` Or write to <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>.` : "";
  return `    <link rel="stylesheet" href="/connect/connect.css">
    <section class="page-head connect-top" aria-labelledby="support-title"><div class="wrap">
      <h1 id="support-title">Help with FindLand.</h1>
      <p class="lede">How to add it, what to ask, what it does and does not do, and how to reach the team.</p>
    </div></section>

    <section class="story first" aria-label="Help"><div class="wrap connect-ways">
      <div>
        <h2>Reach us</h2>
        <ol class="connect-steps">
          <li><span>Open <a href="${ISSUES}" target="_blank" rel="noopener">a new issue on our public tracker</a> and say what you asked and what came back.${mail}</span></li>
          <li><span>The tracker is public. Leave out names, phone numbers and booking details. If your question is private, say so and we give you a private way to continue.</span></li>
          <li><span>A security problem: open an issue that says only “security report” and we answer with a private address.</span></li>
          <li><span>A business that wants its listing changed or removed: use <a href="/owners">the owners page</a>.</span></li>
        </ol>
      </div>
      <div>
        <h2>Set it up</h2>
        <ol class="connect-steps">
          <li><span>The address is <b>https://mcp.findland.app/mcp</b>. It needs no account and no sign in.</span></li>
          <li><span>The steps for ChatGPT and Claude are on <a href="/connect">the connect page</a>.</span></li>
          <li><span>It does not show up in a chat: start a new chat and turn FindLand on there.</span></li>
          <li><span>An answer says a limit is reached: the free use for the day is over. It starts again at midnight, Finnish time.</span></li>
        </ol>
      </div>
    </div></section>

    <section class="story travel connect-asks" aria-labelledby="ask-title"><div class="wrap">
      <div class="story-head"><h2 id="ask-title">What to ask.</h2><p class="lede">FindLand answers about businesses and the outdoors in Finland, today mostly Rovaniemi.</p></div>
      <ul class="asks">
        <li>“Find a husky safari in Rovaniemi for two on Saturday.”</li>
        <li>“Compare northern lights tours in Rovaniemi by price.”</li>
        <li>“Will I see the northern lights in Rovaniemi tonight?”</li>
        <li>“Does this tour include hotel pickup?”</li>
        <li>“A free outdoor place near Rovaniemi for a walk.”</li>
      </ul>
    </div></section>

    <section class="story connect-asks" aria-label="What it does and does not do"><div class="wrap connect-ways">
      <div>
        <h2>What it does</h2>
        <p class="connect-fine">It finds businesses, reads their own websites and shows each fact with the page it came from and the time it was read. It compares prices, checks free places in a business’s own booking calendar where it can read one, and tells you how each business takes bookings.</p>
      </div>
      <div>
        <h2>What it does not do</h2>
        <p class="connect-fine">It does not take payment for a tour and holds no seat. You book and pay with the business itself. A forecast is a forecast, never a promise. Where FindLand could not read something, the answer says so.</p>
        <p class="connect-fine"><a href="/privacy">Privacy</a> · <a href="/terms">Terms</a> · <a href="/stats">Use today</a></p>
      </div>
    </div></section>`;
}

export function GET() {
  return page({
    path: "/support",
    title: "Help with FindLand: setup, what to ask and how to reach us",
    description: "How to add the FindLand connector to ChatGPT or Claude, example questions, what it does and does not do, and how to reach the team.",
    body: body(process.env.SUPPORT_EMAIL_LIVE === "1"),
  });
}
