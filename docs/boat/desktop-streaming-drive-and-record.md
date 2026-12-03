> ## Documentation Index
> Fetch the complete documentation index at: https://docs.boat.dev/llms.txt
> Use this file to discover all available pages before exploring further.

# Drive and record the desktop

> Let the agents of a sandbox use its desktop, mix shell commands with prompts, and record the screen to an MP4.

## Drive the desktop with a prompt

The coding agents of the sandbox drive the same screen that you stream. Each harness on a sandbox has built-in `computer` tools. These tools take screenshots, click, type, scroll and start apps. You only send a prompt:

```bash CLI theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
boat prompt bx_f7k2q9hd "Open example.com in Chrome and tell me the page title"
```

```bash curl theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
curl -sS -X POST "$BOAT_API_BASE/sandboxes/bx_f7k2q9hd/prompt" \
  -H "Authorization: Bearer $BOAT_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"prompt":"Open example.com in Chrome and tell me the page title"}'
```

```ts TypeScript theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
await sandbox.prompt({
  sandboxId: "bx_f7k2q9hd",
  prompt: "Open example.com in Chrome and tell me the page title",
});
```

```python Python theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
from boat_sdk.models.prompt_request import PromptRequest

sandbox.prompt("bx_f7k2q9hd", PromptRequest(
    prompt="Open example.com in Chrome and tell me the page title",
))
```

A prompt needs a connected AI key or subscription first. Without it, the API returns `409 provider_not_configured`. Read [Keys and subscriptions](https://docs.boat.dev/integrated-agents/keys.md).

Open a stream in one window. Watch the agent work in it.

* You install nothing.
* You register nothing.
* Each harness already has the tools.

For the full tool list, the tool names per harness and the health check, read [Computer use](https://docs.boat.dev/integrated-agents/computer-use.md).

## Mix shell commands and prompts

Shell commands also work on the same screen. You can use them together with prompts. For example, open a page yourself, then give the sandbox a visual task:

```bash CLI theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
boat exec bx_f7k2q9hd 'DISPLAY=:0 google-chrome-stable "https://example.com" & sleep 2; wmctrl -a Chrome'
boat prompt bx_f7k2q9hd "Complete the checkout flow in the open browser window"
```

```bash curl theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
curl -sS -X POST "$BOAT_API_BASE/sandboxes/bx_f7k2q9hd/commands" \
  -H "Authorization: Bearer $BOAT_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"command":"DISPLAY=:0 google-chrome-stable \"https://example.com\" & sleep 2; wmctrl -a Chrome"}'
```

```ts TypeScript theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
await sandbox.command({
  sandboxId: "bx_f7k2q9hd",
  command: 'DISPLAY=:0 google-chrome-stable "https://example.com" & sleep 2; wmctrl -a Chrome',
});
```

```python Python theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
sandbox.command("bx_f7k2q9hd", CommandRequest(
    command='DISPLAY=:0 google-chrome-stable "https://example.com" & sleep 2; wmctrl -a Chrome',
))
```

> [!WARNING]
>
> A sandbox has one screen. Each conversation on the sandbox drives that same screen. If two agents click at the same time, they interfere with each other. Give each parallel GUI task its own sandbox, or run the tasks one after the other.

## Record the screen

`ascii-record-desktop` records the live desktop to an MP4 from inside the sandbox. Use it to make a demo or to keep evidence of a GUI run.

```bash CLI theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
boat exec bx_f7k2q9hd "ascii-record-desktop start /home/user/demo.mp4"
# ... drive the desktop ...
boat exec bx_f7k2q9hd "ascii-record-desktop stop"
boat scp bx_f7k2q9hd:/home/user/demo.mp4 ./demo.mp4
```

```bash curl theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
curl -sS -X POST "$BOAT_API_BASE/sandboxes/bx_f7k2q9hd/commands" \
  -H "Authorization: Bearer $BOAT_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"command":"ascii-record-desktop start /home/user/demo.mp4"}'

# ... drive the desktop ...

curl -sS -X POST "$BOAT_API_BASE/sandboxes/bx_f7k2q9hd/commands" \
  -H "Authorization: Bearer $BOAT_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"command":"ascii-record-desktop stop"}'

curl -L -o demo.mp4 "$BOAT_API_BASE/sandboxes/bx_f7k2q9hd/artifacts?path=demo.mp4" \
  -H "Authorization: Bearer $BOAT_API_KEY"
```

```ts TypeScript theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
await sandbox.command({
  sandboxId: "bx_f7k2q9hd",
  command: "ascii-record-desktop start /home/user/demo.mp4",
});
// ... drive the desktop ...
await sandbox.command({ sandboxId: "bx_f7k2q9hd", command: "ascii-record-desktop stop" });
const video = await sandbox.artifact({ sandboxId: "bx_f7k2q9hd", path: "demo.mp4" });
```

```python Python theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
from boat_sdk.models.command_request import CommandRequest

sandbox.command("bx_f7k2q9hd", CommandRequest(
    command="ascii-record-desktop start /home/user/demo.mp4",
))
# ... drive the desktop ...
sandbox.command("bx_f7k2q9hd", CommandRequest(command="ascii-record-desktop stop"))
video = sandbox.artifact("bx_f7k2q9hd", "demo.mp4")
```

* Stop the recording before you download the file. Until then, the MP4 is not complete.
* Run `ascii-record-desktop status` to see if a recording runs.
* The tool keeps its old name, `ascii-record-desktop`.

To share a recording without a download, serve its folder from the sandbox. Then expose the folder with a URL that needs a token:

```bash theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
boat exec bx_f7k2q9hd --detach "cd ~ && python3 -m http.server 8099 --bind 0.0.0.0"
boat host bx_f7k2q9hd 8099
```


This documentation is built and hosted on [Mintlify](https://mintlify.com), a developer documentation platform.