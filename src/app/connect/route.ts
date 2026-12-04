// findland.app/connect: the page a person opens from the QR code. The address, the steps for ChatGPT and
// Claude, and five things to ask. Menu names were read on the official help pages on 4 December 2026
// (sources in tasks/join1.md).
import { ADD_TO_CLAUDE, page } from "@/edition-site/shell";

const BODY = `    <link rel="stylesheet" href="/connect/connect.css">
    <section class="page-head connect-top" aria-labelledby="connect-title"><div class="wrap">
      <h1 id="connect-title">Add FindLand to your assistant.</h1>
      <p class="lede">One address, no sign in, about a minute. Then ask about your weekend in Rovaniemi.</p>
      <div class="mcp-url"><code id="mcp-url">https://<wbr>mcp.findland.app/mcp</code><button class="button bright" type="button" id="copy-mcp" aria-label="Copy the address">Copy</button></div>
    </div></section>

    <section class="story first" aria-label="Steps"><div class="wrap connect-ways">
      <div>
        <h2>In ChatGPT</h2>
        <ol class="connect-steps">
          <li><span>Open <a href="https://chatgpt.com/plugins" target="_blank" rel="noopener">chatgpt.com/plugins</a> in your browser.</span></li>
          <li><span>Press the plus button, then <b>Add custom MCP server</b>.</span></li>
          <li><span>Name it FindLand. Under <b>Connection</b>, paste the address. It needs no sign in.</span></li>
          <li><span>Tick <b>I understand and want to continue</b>, then press <b>Create as a plugin</b>.</span></li>
          <li><span>Start a new chat, type @ and pick FindLand.</span></li>
        </ol>
        <p class="connect-fine">ChatGPT adds custom MCP servers on the web only. Business, Enterprise and Edu plans get every tool, and Pro gets read-only access. No Plugins page? Use the older path: Workspace settings, then Apps, then Create.</p>
      </div>
      <div>
        <h2>In Claude</h2>
        <ol class="connect-steps">
          <li><span>Press <a class="button bright small" href="${ADD_TO_CLAUDE}" target="_blank" rel="noopener">Add to Claude</a> Claude opens with FindLand filled in.</span></li>
          <li><span>Press <b>Continue</b>. Under <b>Authentication</b>, choose <b>No sign in</b>.</span></li>
          <li><span>Press <b>Add</b>.</span></li>
          <li><span>In a chat, press the plus button, open <b>Connectors</b> and turn FindLand on.</span></li>
        </ol>
        <p class="connect-fine">By hand: open <a href="https://claude.ai/customize/connectors" target="_blank" rel="noopener">Customize, then Connectors</a>, press Add, then <b>Add custom connector</b>, and paste the address.</p>
      </div>
    </div></section>

    <section class="story travel connect-asks" aria-labelledby="asks-title"><div class="wrap">
      <div class="story-head"><h2 id="asks-title">Five things to ask.</h2><p class="lede">Every fact in an answer links to where it was read, most often the business’s own website.</p></div>
      <ul class="asks">
        <li>“Find a northern lights tour in Rovaniemi for tonight.”</li>
        <li>“Book a husky safari for two in Rovaniemi on Saturday at 11.”</li>
        <li>“Plan three days in Rovaniemi for two, flying in from Helsinki.”</li>
        <li>“Compare two snowmobile tours in Rovaniemi for Saturday.”</li>
        <li>“Find a reindeer farm visit for a family of four on Sunday.”</li>
      </ul>
      <p class="connect-fine">FindLand does not contact a business for you and takes no payment for a tour. It tells you how each business takes bookings, and you book with the business itself. <a href="/stats">Use today</a> · <a href="/support">Help</a> · <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a></p>
    </div></section>`;

export function GET() {
  return page({
    path: "/connect",
    title: "Add FindLand to ChatGPT or Claude in a minute",
    description:
      "The FindLand connector address, the steps to add it to ChatGPT and Claude, and five things to ask for a weekend in Rovaniemi. No sign in.",
    body: BODY,
  });
}
