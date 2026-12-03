> ## Documentation Index
> Fetch the complete documentation index at: https://docs.boat.dev/llms.txt
> Use this file to discover all available pages before exploring further.

# Desktop streaming

> Open the Linux desktop of a sandbox in your browser, watch an agent use it, embed it in your app, or record it.

Each sandbox has a Linux desktop that you open in your browser. Use it for these tasks:

* Look at a running app.
* Use Chrome.
* Debug Electron apps.
* Control GUI tools that are hard to use over SSH.

The agents of the sandbox drive the same screen with the built-in [`computer` tools](https://docs.boat.dev/integrated-agents/computer-use). You can watch a prompt do GUI work live.

## Open the desktop

Run this command on your computer. It opens a desktop URL that is already signed in. Integrations get the same URL through the SDK or the API (`BOAT_API_BASE=https://boat.dev/api/v1`). Open the URL within 10 minutes. Read [Embed the desktop and secure its URL](https://docs.boat.dev/desktop-streaming/urls-and-security.md).

```bash CLI theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
boat desktop bx_f7k2q9hd
```

```bash curl theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
curl -sS -X POST "$BOAT_API_BASE/sandboxes/bx_f7k2q9hd/desktop?theme=light" \
  -H "Authorization: Bearer $BOAT_API_KEY"
```

```ts TypeScript theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
const desktop = await sandbox.desktop({ sandboxId: "bx_f7k2q9hd", theme: "light" });
console.log(desktop.desktopUrl);
```

```python Python theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
desktop = sandbox.desktop("bx_f7k2q9hd", theme="light")
print(desktop.desktop_url)
```

You can also open the desktop from the [Sandboxes](https://boat.dev/dashboard?tab=sandboxes) tab of the dashboard while the sandbox runs.

> [!NOTE]
>
> The desktop works only while the sandbox runs. Resume a stopped sandbox first. If the sandbox is still starting, the API returns `desktop_not_ready`. Retry a few seconds later.

## Ways to view the sandbox

| View | What you see | Command |
| - | - | - |
| Desktop (default) | The full desktop over Moonlight (WebRTC), 1920x1080 at 60 fps | `boat desktop <id>` |
| Browser | Only Chrome, 1920x1080 at 60 fps | `boat browser <id>` |

## Learn more

> [card] [Browser-only view](https://docs.boat.dev/desktop-streaming/browser-only.md)
>
> Show only Chrome. Use more than one Chrome profile.

> [card] [Drive and record the desktop](https://docs.boat.dev/desktop-streaming/drive-and-record.md)
>
> Let an agent use the screen. Record the screen to an MP4.

> [card] [Desktop background](https://docs.boat.dev/desktop-streaming/background.md)
>
> Put your own PNG on the desktop.

> [card] [Embed the desktop and secure its URL](https://docs.boat.dev/desktop-streaming/urls-and-security.md)
>
> What a desktop URL looks like, how long it works, how to embed it, and how to keep it safe.

## Related

* [Computer use for the sandbox's agents](https://docs.boat.dev/integrated-agents/computer-use.md)
* [SSH](https://docs.boat.dev/ssh-access.md)
* [Public URLs](https://docs.boat.dev/hosting)
* [Machines](https://docs.boat.dev/machines.md)


This documentation is built and hosted on [Mintlify](https://mintlify.com), a developer documentation platform.