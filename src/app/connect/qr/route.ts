// findland.app/connect/qr: one big QR code of https://findland.app/connect, for holding a laptop up in the train.
// The image is a static file (public/connect/qr.svg), made once with the open-source "qrcode" package.
const HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Scan to add FindLand to your assistant</title>
  <meta name="description" content="A QR code that opens findland.app/connect: add FindLand to ChatGPT or Claude in a minute.">
  <meta name="theme-color" content="#05070c"><meta name="color-scheme" content="dark">
  <link rel="icon" href="/favicon.ico?v=2" sizes="48x48"><link rel="icon" href="/edition/assets/favicon-f.svg" type="image/svg+xml">
  <link rel="preload" href="/edition/assets/bricolage.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="/edition/styles.css"><link rel="stylesheet" href="/edition/edition.css"><link rel="stylesheet" href="/connect/connect.css">
</head>
<body class="edition">
  <main class="qr-screen">
    <div class="qr-copy">
      <a href="/connect" aria-label="FindLand connect page"><img src="/edition/assets/findland.svg" alt="FindLand" width="280" height="63"></a>
      <h1>Scan. Add it to your assistant.</h1>
      <p class="qr-address">findland.app/connect</p>
      <p class="qr-note">Works in ChatGPT and Claude. No sign in, about a minute.</p>
    </div>
    <img class="qr-code" src="/connect/qr.svg" alt="QR code for https://findland.app/connect" width="900" height="900">
  </main>
</body></html>`;

export function GET() {
  return new Response(HTML, { headers: { "content-type": "text/html; charset=utf-8" } });
}
