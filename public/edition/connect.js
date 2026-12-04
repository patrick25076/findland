// Copy the MCP address; select it when the clipboard is unavailable.
(() => {
  const button = document.getElementById('copy-mcp');
  const code = document.getElementById('mcp-url');
  if (!button || !code) return;
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(code.textContent.trim());
      button.textContent = 'Copied';
      setTimeout(() => { button.textContent = 'Copy'; }, 1600);
    } catch {
      const range = document.createRange();
      range.selectNodeContents(code);
      getSelection().removeAllRanges();
      getSelection().addRange(range);
    }
  });
})();
// "Try in ChatGPT" and "Try in your agent": copy the address as the link opens, and say what to do next.
(() => {
  const URL_MCP = 'https://mcp.findland.app/mcp';
  const note = document.getElementById('try-note');
  const say = {
    chatgpt: 'Address copied. In ChatGPT on the web: open Plugins, press +, then Add custom MCP server, and paste it.',
    claude: 'Claude opens with FindLand filled in. Press Add. The address is copied too.',
    agent: 'Address copied: ' + URL_MCP + '. Paste it where your agent adds an MCP server.',
  };
  document.querySelectorAll('[data-copy-mcp]').forEach((a) => a.addEventListener('click', () => {
    navigator.clipboard?.writeText(URL_MCP).catch(() => {});
    if (note) note.textContent = say[a.dataset.copyMcp] || '';
    if (a.classList.contains('nav-cta')) { const t = a.textContent; a.textContent = 'Address copied'; setTimeout(() => { a.textContent = t; }, 3500); }
  }));
})();
