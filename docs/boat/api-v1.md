> ## Documentation Index
> Fetch the complete documentation index at: https://docs.boat.dev/llms.txt
> Use this file to discover all available pages before exploring further.

# API overview

> The boat HTTP API: base URL, bearer authentication, a create-run-stop example, errors, limits and retries, pagination, idempotency, and every endpoint by group.

The base URL is `https://boat.dev/api/v1`. Send your API key as a bearer token. For typed clients, use the [Python SDK](https://docs.boat.dev/sdks/python.md) or the [TypeScript SDK](https://docs.boat.dev/sdks/typescript.md).

> [!NOTE]
>
> Used the `box` API before? Read [Migrating from Box](https://docs.boat.dev/migrating-from-box).

## Quick path: create, run, stop

```bash theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
export BOAT_API_BASE="https://boat.dev/api/v1"
export BOAT_API_KEY="boat_..."   # from `boat api-key create` or the dashboard

# 1. Create a sandbox (auto-stop after 1 hour)
SANDBOX_ID=$(curl -sS -X POST "$BOAT_API_BASE/sandboxes" \
  -H "Authorization: Bearer $BOAT_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"ttlSeconds":3600}' | jq -r '.sandbox.id')

# 2. Run a command. It waits up to 60 s while the sandbox starts.
curl -sS -X POST "$BOAT_API_BASE/sandboxes/$SANDBOX_ID/commands" \
  -H "Authorization: Bearer $BOAT_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"command":"echo hi && uname -a"}' | jq '{exitCode, stdout}'

# 3. Stop it. Boat saves the disk and stops billing.
curl -sS -X POST "$BOAT_API_BASE/sandboxes/$SANDBOX_ID/stop" \
  -H "Authorization: Bearer $BOAT_API_KEY"
```

## Recommended flow

1. Create a boat API key with `boat api-key create <name> --preset ci` or in the dashboard.
2. Create a sandbox with `POST /sandboxes`. To continue earlier work, resume or fork a sandbox instead.
3. Poll `GET /sandboxes/{sandboxId}` until the state is `ready`, `idle` or `running`.
4. Run code with `POST /sandboxes/{sandboxId}/commands`. Send `stream: true` for live output, or `detached: true` for a long job.
5. To give work to an integrated agent, send `POST /sandboxes/{sandboxId}/prompt`. Read `GET /sandboxes/{sandboxId}/events` while it runs.
6. To expose a port, send `POST /sandboxes/{sandboxId}/host`. To watch the screen, send `POST /sandboxes/{sandboxId}/desktop`.
7. Stop, resume, fork or delete the sandbox as your retention policy requires.

The API does all that the boat CLI does, except billing, the wallet, seats and plans. For those, use `boat billing`, `boat wallet` or the dashboard. To run a high-frequency control loop, run your own daemon in the sandbox. See [the daemon pattern](https://docs.boat.dev/platform-guide/agents.md#bring-your-own-harness-the-daemon-pattern).

## Authentication

Send a boat API key as a bearer token on each request:

```bash theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
curl -sS "https://boat.dev/api/v1/sandboxes" \
  -H "Authorization: Bearer $BOAT_API_KEY"
```

* New keys start with `boat_`. Keys that start with `box_` still work.
* Create, rotate and revoke keys with `boat api-key`, the dashboard, or the [API key endpoints](#account-and-api-keys). See [API keys](https://docs.boat.dev/api-keys).
* A per-sandbox key works only on its sandbox. For reads across the account, use an account key.
* `PATCH /account/data-retention` refuses API keys. It needs a browser sign-in session.

> [!WARNING]
>
> Keep API keys and desktop URLs secret. Desktop and VNC URLs can contain access tokens. Redact them before you log or store them.

## Try it (playground)

Each reference page has a **Try it** panel.

* It sends real requests to production.
* Paste a `boat_...` key. Use a [scoped key](https://docs.boat.dev/api-keys/scopes.md) with a short expiry.
* A create, fork or resume starts a sandbox that bills your account. Stop or delete it when you are done.

## Response envelope

Each JSON response has `ok` and `type`:

```json theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
{
  "ok": true,
  "type": "sandbox.list",
  "sandboxes": []
}
```

| Field | Description |
| - | - |
| `ok` | `true` for success, `false` for failure. |
| `type` | Stable response discriminator, such as `sandbox.list`, `sandbox.created`, `sandbox.stopping` or `prompt.queued`. An error has `type: "sandbox.error"`. This is not the `sandbox.error` [webhook event](https://docs.boat.dev/webhooks.md). |

## Error model

The HTTP status is the primary signal. The body has a structured envelope:

```json theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
{
  "ok": false,
  "type": "sandbox.error",
  "status": 409,
  "code": "provider_not_configured",
  "message": "Prompting is locked until Codex is configured on the Agents page.",
  "error": {
    "code": "provider_not_configured",
    "message": "Prompting is locked until Codex is configured on the Agents page.",
    "status": 409,
    "details": {
      "provider": "codex",
      "setupUrl": "https://boat.dev/dashboard?tab=agents"
    }
  },
  "requestId": "req_..."
}
```

| Status | Typical codes | What to do |
| - | - | - |
| `400` | `invalid_json`, `prompt_required`, `provider_required`, `invalid_name`, `no_changes`, `invalid_path`, `invalid_timeout`, `invalid_env`, `unknown_environment`, `trial_auto_stop_required`, `fast_mode_not_supported`, `ultrafast_not_supported`, `invalid_speed` | Fix the request. |
| `400` | `invalid_query` | A list call got a query parameter that it does not know. Remove it. |
| `400` | `machine_not_running` (desktop, browser, port hosting, SSH key) | The sandbox has no running machine. Resume it, then retry. |
| `401` | `unauthorized` | Send a valid bearer token. |
| `402` | `billing_required`, `team_member_cap_reached` | Send the user to the returned billing URL. Or ask the organization owner to raise the member's usage cap. |
| `403` | `trial_machine_class_not_allowed`, `org_suspended` | The size needs a paid plan, or the organization wallet is suspended. See [Free trial](https://docs.boat.dev/free-trial.md). |
| `403` | `api_key_sandbox_forbidden`, `api_key_action_forbidden` | The key is limited to other sandboxes, or lacks the action. boat gives this answer for every sandbox ID that is not on the key, also for an ID that does not exist. See [Scopes](https://docs.boat.dev/api-keys/scopes.md). |
| `403` | `sandbox_bound` | The call comes from inside a sandbox that started with a network policy, with a credential that is not its own. Every route gives this answer. Run the call from outside. See [The boat API](https://docs.boat.dev/network-policy/outbound.md#the-boat-api). |
| `404` | `not_found`, `snapshot_not_found` | The sandbox, key or saved snapshot does not exist, or your account cannot see it. The two cases give the same answer on every route. Refresh your local state. |
| `413` | `file_too_large` | A file read is above 5 MiB. Get a link with `POST /sandboxes/{sandboxId}/files/download-url`. |
| `409` | `account_not_ready`, `provider_not_configured`, `sandbox_not_promptable`, `resume_failed`, `fork_failed`, `sandbox_resuming`, `sandbox_stopping`, `sandbox_securing`, `snapshots_disabled`, `idempotency_in_progress`, `idempotency_key_reused` | Resolve the prerequisite or the state conflict. |
| `409` | `sandbox_running_stop_first` | You asked a running sandbox to resume with a new size, environment or `noEnv`. Stop it, then resume with the change. |
| `409` | `machine_not_running`, `sandbox_starting`, `sandbox_not_ready` (commands, files, processes) | See [Commands, files and processes](#commands-files-and-processes). |
| `429` | `rate_limited`, `limit_reached`, `member_limit_reached`, `trial_compute_limit_reached`, `IP_RATE_LIMIT_EXCEEDED` | A limit is full. See [Limits and retries](#limits-and-retries). |
| `500` | `http_500` and other `*_failed` codes | Retry idempotent calls with jitter. Give the `requestId` when you contact support. |
| `502` | `sandbox_direct_failed` | See [Commands, files and processes](#commands-files-and-processes). |
| `503` | `no_ready_machine`, `service_unavailable`, `browser_not_ready`, `ssh_host_key_unavailable` | Retry after the `retryAfterSeconds` in the body, or after a few seconds. |

### Commands, files and processes

These calls go to the machine of the sandbox:

* `POST /sandboxes/{sandboxId}/commands`
* `GET` and `PUT /sandboxes/{sandboxId}/files`
* The process calls

A command sent while the sandbox starts (for example right after a resume) waits up to 60 seconds. It fails only if the sandbox is still not ready after that.

| Status | Code | Retryable | Meaning |
| - | - | - | - |
| `409` | `machine_not_running` | No | The sandbox has no machine. It is stopped, or it never started. Resume it, wait until `GET` reports `ready`, `idle` or `running`, then retry. |
| `409` | `sandbox_starting` | Yes | The sandbox was still starting after 60 seconds. Retry every few seconds. |
| `409` | `sandbox_not_ready` | No | The sandbox is in a state that cannot run commands, such as `error` or `archived`. Resume it first. |
| `502` | `sandbox_direct_failed` | See `error.details.retryable` | The machine did not complete the call. When `retryable` is `true`, send the call again. A file read or write gives the same result again. A command with message `sandbox_restoring` did not run. A command with a different message possibly ran: check its effect before you send it again. When `retryable` is `false`, the command can still be running. Do not run it again without a check. |
| `502` | `sandbox_direct_failed` with message `sandbox_restoring` | Yes | The sandbox mounts its files in the first seconds of a resume or fork. Retry after 1-3 seconds. |

Commands, files and processes need the boat agent inside the sandbox. When the agent does not answer, these calls fail with `502 sandbox_direct_failed`. `health` on `GET /sandboxes/{id}` changes to `degraded` about one minute later. Read [Degraded sandboxes](https://docs.boat.dev/webhooks.md#degraded-sandboxes).

The body has the flag in `error.details.retryable`:

```json theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
{
  "ok": false,
  "type": "sandbox.error",
  "status": 502,
  "code": "sandbox_direct_failed",
  "message": "sandbox_restoring",
  "error": {
    "code": "sandbox_direct_failed",
    "status": 502,
    "details": { "retryable": true, "message": "sandbox_restoring" }
  }
}
```

A synchronous command times out after 30 seconds by default. Set `timeoutSeconds` up to 600. For a server or a longer job, send `"detached": true`, then [attach](https://docs.boat.dev/long-running-tasks/background-commands.md#attach-to-a-background-process) to its output. A detached command has no time limit. The SDK helper `run_command` / `runCommand` does both steps.

A command takes three optional fields. They work with `stream` and with `detached`.

| Field | Effect |
| - | - |
| `env` | Variables for this command only. Maximum 32 KB and 1,000 variables. |
| `stdin` | Text that the command reads on its standard input. Maximum 5 MB. |
| `user` | The Linux user that runs the command, for example `root`. The default is the sandbox user. |

boat does not save `env` or `stdin` in the command history. Use them to give a secret to one command, with no file on the sandbox.

## Limits and retries

The full list of limits per plan is on [Limits](https://docs.boat.dev/limits.md). The ones that a program hits:

| Plan | Starts (create, fork, resume) per minute / hour / day | Sandboxes at once |
| - | - | - |
| \$20 | 12 / 60 / 200 | 100 |
| \$100 | 30 / 210 / 840 | 300 |
| \$500 | 65 / 420 / 1,680 | 1,000 |
| \$2000 | 90 / 600 / 2,400 | 2,000 |
| [Free trial](https://docs.boat.dev/free-trial.md) | 5 / 25 / 75 | 2 |

| Limit hit | Error |
| - | - |
| Starts | `429 rate_limited` |
| Sandboxes at once | `429 limit_reached` |
| More than 10,000 HTTP requests in 60 seconds from one IP address (an open stream counts once) | `429` with `code: IP_RATE_LIMIT_EXCEEDED` |

Organization limits grow with the seats. Read [Seats](https://docs.boat.dev/organizations/seats-and-limits.md#seats).

* Every `429` sends a `Retry-After` header in seconds. The body also carries the wait.
* Every answer carries the IP limit: `RateLimit-Policy: "ip";q=10000;w=60` and `RateLimit: "ip";r=<left>;t=60`.
* Create, resume and fork answers also carry your start limits: policies `starts-minute`, `starts-hour` and `starts-day`. Read [Limits and errors](https://docs.boat.dev/limits.md#retry-rules).
* `rate_limited` names the `window` (`minute`, `hour` or `day`) and the `limit`. The `starts` object shows what remains in each window.
* `IP_RATE_LIMIT_EXCEEDED` carries `retryAfter` in seconds.
* A `503` carries `retryAfterSeconds`.
* A refused start does not count against your start limits.
* Check before a batch: `GET /limits` returns `canStart` and `starts.minute.remaining`.

Pace a batch of starts to the minute limit. A retry loop does not help against an hour or day limit:

```python theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
import time

from boat_sdk.exceptions import ApiException

def create_with_backoff(boat, request, attempts=6):
    for attempt in range(attempts):
        try:
            return boat.create(create_sandbox_request=request)
        except ApiException as exc:
            if exc.status not in (429, 503):
                raise
            time.sleep(min(60, 2 ** attempt))
    raise RuntimeError("start limit still full")
```

## Pagination

List endpoints (`GET /sandboxes`, `GET /snapshots`, `GET /sandboxes/{sandboxId}/events`, `GET /repos` and others) use a cursor.

* `limit`: 1 to 200 items. The default is 100.
* `sort`: `desc` (newest first, the default) or `asc`.
* The response has `pageInfo`: `nextCursor`, `hasMore` and `limit`.
* To read the next page, send `cursor=<pageInfo.nextCursor>`. Stop when `hasMore` is `false`.
* `GET /sandboxes` also filters by `namePrefix`, `name` (exact match), `label=key=value` and `state`.
* `GET /saved-snapshots` also filters by `namePrefix` and `name`.
* A query parameter that the list does not know returns `400 invalid_query`.

```bash theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
cursor=""
while :; do
  page=$(curl -sS "$BOAT_API_BASE/sandboxes?limit=200${cursor:+&cursor=$cursor}" \
    -H "Authorization: Bearer $BOAT_API_KEY")
  echo "$page" | jq -r '.sandboxes[].id'
  [ "$(echo "$page" | jq -r '.pageInfo.hasMore')" = "true" ] || break
  cursor=$(echo "$page" | jq -r '.pageInfo.nextCursor')
done
```

## Idempotent sandbox creation

`POST /sandboxes` and `POST /sandboxes/{sandboxId}/fork` each make a new sandbox that bills when it succeeds. A response can get lost, for example on a timeout or a `5xx` after boat accepted the sandbox. Then you do not know if you can retry.

To make create and fork safe to retry, send an `Idempotency-Key` header. Use your own value that is unique in your account, for example a UUID.

1. The first request creates the sandbox and links it to the key.
2. Each retry with the **same account, key and request body** returns that same sandbox. It does not create a second sandbox that bills.

```bash theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
curl -sS -X POST "$BOAT_API_BASE/sandboxes" \
  -H "Authorization: Bearer $BOAT_API_KEY" \
  -H "Idempotency-Key: 6f9619ff-8b86-d011-b42d-00cf4fc964ff" \
  -H "Content-Type: application/json" \
  -d '{"from":"web-stack","noEnv":true,"ttlSeconds":1800}'
```

| Situation | Result |
| - | - |
| Retry after a lost `202` or a `5xx` | The same key returns the original sandbox. |
| Retry while the first sandbox is still being created | `409 idempotency_in_progress`. Retry shortly with the same key. |
| Same key, different request body | `409 idempotency_key_reused`. |
| Create that failed before the sandbox existed | The key releases within about 2 minutes, so a retry can create the sandbox. |

boat keeps keys for 24 hours. A key belongs to your account, so two accounts can use the same value. Without the header, create and fork are not idempotent. In the SDKs, pass `idempotency_key=` (Python) or `idempotencyKey` (TypeScript) to `create` and `fork`.

## Sandbox lifecycle

The API reports a stopped sandbox as `archived`. The CLI shows the same state as `stopped`.

| State | Meaning | Client behavior |
| - | - | - |
| `provisioning`, `provisioned`, `cloning` | The sandbox is being created or prepared. | Poll `GET /sandboxes/{sandboxId}`. A command sent now waits up to 60 seconds. |
| `ready`, `idle` | The sandbox accepts commands, prompts and access. | Run commands, prompt, open the desktop, SSH. |
| `running` | An integrated agent is working. | Read events. Commands also work. |
| `archiving` | The stop is in progress: boat saves the disk. | Poll until `archived`. |
| `archived` | The sandbox is stopped. Its disk is in a snapshot. | Resume or fork. |
| `error` | Start or runtime failed. | Resume or fork it, or delete it. See [Troubleshooting](https://docs.boat.dev/troubleshooting.md). |

> [!NOTE]
>
> `idle` and `running` show only work queued with `POST /sandboxes/{sandboxId}/prompt`. Processes that you start yourself do not change the state. A sandbox can show `idle` while your own program works inside it.

## Providers, models and reasoning

`POST /sandboxes/{sandboxId}/prompt` runs work through one of 7 agent harnesses (providers):

| Provider | Aliases | Notes |
| - | - | - |
| `codex` | | OpenAI Codex models |
| `claude-code` | `claude` | Claude Code models |
| `pi` | | Multi-model: Anthropic, OpenAI and OpenRouter or llmgateway models |
| `opencode` | | Multi-model |
| `prime-agent` | `prime` | Multi-model |
| `kimi` | `kimi-code` | Kimi Code CLI: Kimi models (subscription or Moonshot API key) |
| `mistral` | | Mistral Vibe: Mistral models (subscription or Mistral API key) |

`provider` is optional. Without it, boat uses the harness saved on the dashboard (Agents & Proxying).

**Models and reasoning efforts change over time.** Get them from the live catalog. Do not hardcode lists.

* `GET /provider-models` returns each model of each provider and the `reasoningEffort` levels that it accepts: `none`, `low`, `medium`, `high`, `xhigh`, `max`. Some models accept none.
* `boat prompt --help` prints the same catalog.
* `pi`, `opencode` and `prime-agent` also accept routed model ids like `openrouter:anthropic/claude-sonnet-4.5`.
* Without `model`, boat uses the default saved on the dashboard for that harness.

To run a prompt in fast mode, set `fast: true`. The model stays the same and answers faster. The provider bills it at its higher fast rate. Only models with `"fastMode": true` in `GET /provider-models` accept it. Other models return `400 fast_mode_not_supported`.

To run a prompt in Ultrafast, the fastest Codex tier, set `speed: "ultrafast"`. Only models with `"ultrafastMode": true` accept it. Other models return `400 ultrafast_not_supported`. `speed` also takes `standard` and `fast`. See [Ultrafast](https://docs.boat.dev/integrated-agents/harnesses-and-models.md#ultrafast).

Before the first prompt, connect a key or a subscription on the dashboard (Agents & Proxying). Without it, the API returns `409 provider_not_configured` with a setup URL.

> [!NOTE]
>
> A sandbox runs **many conversations in parallel**. `POST /prompt` takes `new` or `conversationId` and returns the `conversationId`. `GET /events` and `POST /interrupt` take a `conversation` filter. See [Integrated agents](https://docs.boat.dev/integrated-agents.md).

## Request examples

These examples are raw HTTP. Each feature page has the CLI, TypeScript and Python form: [Snapshots](https://docs.boat.dev/snapshots.md), [Environments](https://docs.boat.dev/environments.md), [Webhooks](https://docs.boat.dev/webhooks.md), [Data retention](https://docs.boat.dev/data-retention), [Desktop](https://docs.boat.dev/desktop-streaming), [Public URLs](https://docs.boat.dev/hosting). The examples use the variables from [Quick path](#quick-path-create-run-stop).

Create a sandbox without auto-stop:

```bash theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
curl -sS -X POST "$BOAT_API_BASE/sandboxes" \
  -H "Authorization: Bearer $BOAT_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"ttlSeconds":null}'
```

Read the state:

```bash theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
curl -sS "$BOAT_API_BASE/sandboxes/$SANDBOX_ID" \
  -H "Authorization: Bearer $BOAT_API_KEY" | jq -r '.sandbox.state'
```

Stream the output of a command as it runs (newline-delimited JSON):

```bash theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
curl -sS -N -X POST "$BOAT_API_BASE/sandboxes/$SANDBOX_ID/commands" \
  -H "Authorization: Bearer $BOAT_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"command":"npm test","timeoutSeconds":600,"stream":true}'
```

Give one command a variable, its input and a user:

```bash theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
curl -sS -X POST "$BOAT_API_BASE/sandboxes/$SANDBOX_ID/commands" \
  -H "Authorization: Bearer $BOAT_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"command":"./deploy.sh","env":{"DEPLOY_TOKEN":"..."},"stdin":"yes\n","user":"root"}'
```

Start a server in the background, then expose its port:

```bash theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
curl -sS -X POST "$BOAT_API_BASE/sandboxes/$SANDBOX_ID/commands" \
  -H "Authorization: Bearer $BOAT_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"command":"python3 -m http.server 8000","detached":true}'

curl -sS -X POST "$BOAT_API_BASE/sandboxes/$SANDBOX_ID/host" \
  -H "Authorization: Bearer $BOAT_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"port":8000,"public":true}' | jq -r '.url'
```

Prompt the agent to work in a repository:

```bash theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
curl -sS -X POST "$BOAT_API_BASE/sandboxes/$SANDBOX_ID/prompt" \
  -H "Authorization: Bearer $BOAT_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "provider": "codex",
    "prompt": "Run the tests, fix the failures, and commit the result."
  }'
```

Read the work events of the agent:

```bash theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
curl -sS "$BOAT_API_BASE/sandboxes/$SANDBOX_ID/events" \
  -H "Authorization: Bearer $BOAT_API_KEY"
```

Get a VNC desktop URL that needs no access token:

```bash theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
curl -sS -X POST "$BOAT_API_BASE/sandboxes/$SANDBOX_ID/desktop?vnc=1" \
  -H "Authorization: Bearer $BOAT_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"publicAccess":true}'
```

Delete a sandbox and its snapshots. The confirmation header must hold the exact sandbox id. The header name keeps the old brand. The call returns `202`, and you cannot cancel it:

```bash theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
curl -sS -X DELETE "$BOAT_API_BASE/sandboxes/$SANDBOX_ID" \
  -H "Authorization: Bearer $BOAT_API_KEY" \
  -H "X-Ascii-Confirm-Delete: $SANDBOX_ID"
```

Poll `GET /deletion-operations/{operationId}` until `status` is `completed`. See [Data retention and deletion](https://docs.boat.dev/data-retention).

## Endpoint reference

The OpenAPI file is [`/openapi/boat-v1.yaml`](https://docs.boat.dev/openapi/boat-v1.yaml). Generate a client for another language from it.

### Sandboxes

| Endpoint | Reference | CLI |
| - | - | - |
| `GET /sandboxes` | [List sandboxes](https://docs.boat.dev/api/reference/sandboxes/list-sandboxes.md) | `boat list` |
| `POST /sandboxes` | [Create sandbox](https://docs.boat.dev/api/reference/sandboxes/create-sandbox.md) | `boat new` |
| `GET /sandboxes/{sandboxId}` | [Get sandbox](https://docs.boat.dev/api/reference/sandboxes/get-sandbox.md) | `boat info` |
| `PATCH /sandboxes/{sandboxId}` | [Update sandbox](https://docs.boat.dev/api/reference/sandboxes/update-sandbox.md) | `boat extend` |
| `POST /sandboxes/{sandboxId}/stop` | [Stop sandbox](https://docs.boat.dev/api/reference/sandboxes/stop-and-archive-sandbox.md) | `boat stop` |
| `GET /sandboxes/{sandboxId}/stops/{stopId}` | [Get a stop](https://docs.boat.dev/api/reference/sandboxes/get-stop.md) | `boat stop --status` |
| `POST /sandboxes/{sandboxId}/resume` | [Resume sandbox](https://docs.boat.dev/api/reference/sandboxes/resume-sandbox.md) | `boat resume` |
| `POST /sandboxes/{sandboxId}/fork` | [Fork sandbox](https://docs.boat.dev/api/reference/sandboxes/fork-sandbox.md) | `boat fork` |
| `POST /sandboxes/{sandboxId}/recover` | [Recover sandbox](https://docs.boat.dev/api/reference/sandboxes/recover-sandbox.md) (deprecated) | `boat recover` |
| `POST /sandboxes/{sandboxId}/share` | [Share sandbox with the organization](https://docs.boat.dev/api/reference/sandboxes/share-sandbox.md) | `boat share` |
| `POST /sandboxes/{sandboxId}/unshare` | [Make an organization sandbox private](https://docs.boat.dev/api/reference/sandboxes/unshare-sandbox.md) | `boat unshare` |
| `GET /sandboxes/{sandboxId}/usage` | [Get sandbox usage](https://docs.boat.dev/api/reference/sandboxes/get-sandbox-usage.md) | `boat usage` |
| `DELETE /sandboxes/{sandboxId}` | [Delete sandbox](https://docs.boat.dev/api/reference/sandboxes/permanently-delete-sandbox-data.md) | `boat delete` |

### Commands

| Endpoint | Reference | CLI |
| - | - | - |
| `POST /sandboxes/{sandboxId}/commands` | [Run a command](https://docs.boat.dev/api/reference/agent/execute-sandbox-command.md) | `boat exec` |
| `GET /sandboxes/{sandboxId}/commands/{processId}` | [Get command status](https://docs.boat.dev/api/reference/agent/get-command-status.md) | `boat exec --status` |
| `GET /sandboxes/{sandboxId}/commands/{processId}/stream` | [Attach to a detached command](https://docs.boat.dev/api/reference/agent/attach-command.md) | `boat exec --attach` |
| `DELETE /sandboxes/{sandboxId}/commands/{processId}` | [Stop a detached command](https://docs.boat.dev/api/reference/agent/stop-command.md) | `boat exec --kill` |
| `GET /sandboxes/{sandboxId}/command-history` | [List the command history](https://docs.boat.dev/api/reference/agent/list-command-history.md) | `boat history` |
| `GET /sandboxes/{sandboxId}/command-history/{commandId}` | [Get a command from the history](https://docs.boat.dev/api/reference/agent/get-command.md) | `boat history <id> <cmd>` |
| `GET /sandboxes/{sandboxId}/command-history/{commandId}/logs` | [Read command logs](https://docs.boat.dev/api/reference/agent/read-command-logs.md) | `boat history <id> <cmd>` |
| `GET /sandboxes/{sandboxId}/processes` | [List sandbox processes](https://docs.boat.dev/api/reference/agent/list-sandbox-processes.md) | `boat ps` |

### Files and access

| Endpoint | Reference | CLI |
| - | - | - |
| `GET /sandboxes/{sandboxId}/files` | [Read a file](https://docs.boat.dev/api/reference/agent/read-sandbox-file.md) | `boat scp` |
| `PUT /sandboxes/{sandboxId}/files` | [Write a file](https://docs.boat.dev/api/reference/agent/write-sandbox-file.md) | `boat scp` |
| `DELETE /sandboxes/{sandboxId}/files` | [Delete a file](https://docs.boat.dev/api/reference/agent/delete-sandbox-file.md) | |
| `GET /sandboxes/{sandboxId}/files/list` | [List a directory](https://docs.boat.dev/api/reference/agent/list-sandbox-files.md) | |
| `GET /sandboxes/{sandboxId}/files/info` | [Get file details](https://docs.boat.dev/api/reference/agent/get-sandbox-file-info.md) | |
| `GET /sandboxes/{sandboxId}/files/search` | [Search files by name](https://docs.boat.dev/api/reference/agent/search-sandbox-files.md) | |
| `GET /sandboxes/{sandboxId}/files/find` | [Find text in files](https://docs.boat.dev/api/reference/agent/find-in-sandbox-files.md) | |
| `POST /sandboxes/{sandboxId}/files/folder` | [Create a directory](https://docs.boat.dev/api/reference/agent/create-sandbox-folder.md) | |
| `POST /sandboxes/{sandboxId}/files/move` | [Move or rename a file](https://docs.boat.dev/api/reference/agent/move-sandbox-file.md) | |
| `POST /sandboxes/{sandboxId}/files/permissions` | [Set file permissions](https://docs.boat.dev/api/reference/agent/set-sandbox-file-permissions.md) | |
| `POST /sandboxes/{sandboxId}/files/replace` | [Replace text in files](https://docs.boat.dev/api/reference/agent/replace-in-sandbox-files.md) | |
| `POST /sandboxes/{sandboxId}/files/upload-url` | [Get an upload URL](https://docs.boat.dev/api/reference/agent/create-upload-url.md) | |
| `POST /sandboxes/{sandboxId}/files/download-url` | [Get a download URL](https://docs.boat.dev/api/reference/agent/create-download-url.md) | |
| `GET /sandboxes/{sandboxId}/artifacts` | [Download a file](https://docs.boat.dev/api/reference/agent/download-sandbox-artifact.md) | `boat scp` |
| `POST /sandboxes/{sandboxId}/host` | [Expose a port on a public URL](https://docs.boat.dev/api/reference/agent/expose-a-port.md) | `boat host` |
| `POST /sandboxes/{sandboxId}/desktop` | [Get the desktop URL](https://docs.boat.dev/api/reference/agent/get-desktop-streaming-url.md) | `boat desktop` |
| `GET /sandboxes/{sandboxId}/network` | [Get a network policy](https://docs.boat.dev/api/reference/sandboxes/get-network-policy.md) | `boat network get` |
| `PUT /sandboxes/{sandboxId}/network` | [Set a network policy](https://docs.boat.dev/api/reference/sandboxes/set-network-policy.md) | `boat network set` |
| `POST /sandboxes/{sandboxId}/sshkey` | [Add an SSH key](https://docs.boat.dev/api/reference/agent/configure-sandbox-ssh-key.md) | `boat ssh` |

### Integrated agents

| Endpoint | Reference | CLI |
| - | - | - |
| `POST /sandboxes/{sandboxId}/prompt` | [Prompt the agent](https://docs.boat.dev/api/reference/agent/prompt-sandbox-agent.md) | `boat prompt` |
| `GET /sandboxes/{sandboxId}/prompts/{promptId}` | [Get prompt run status](https://docs.boat.dev/api/reference/agent/get-prompt-run-status.md) | |
| `GET /sandboxes/{sandboxId}/events` | [List sandbox events](https://docs.boat.dev/api/reference/agent/list-sandbox-events.md) | `boat events` |
| `GET /sandboxes/{sandboxId}/conversations` | [List conversations](https://docs.boat.dev/api/reference/agent/list-sandbox-conversations.md) | `boat conversations` |
| `POST /sandboxes/{sandboxId}/steer` | [Steer a running turn](https://docs.boat.dev/api/reference/agent/steer-a-running-turn.md) | `boat steer` |
| `POST /sandboxes/{sandboxId}/interrupt` | [Interrupt running work](https://docs.boat.dev/api/reference/agent/interrupt-running-agent-work.md) | `boat interrupt` |

### Snapshots

| Endpoint | Reference | CLI |
| - | - | - |
| `GET /snapshots` | [List snapshots](https://docs.boat.dev/api/reference/snapshots/list-snapshots.md) | `boat snapshots` |
| `GET /sandboxes/{sandboxId}/snapshots` | [List snapshots of a sandbox](https://docs.boat.dev/api/reference/snapshots/list-sandbox-snapshots.md) | `boat snapshots <id>` |
| `GET /sandboxes/{sandboxId}/snapshots/latest` | [Get the latest snapshot of a sandbox](https://docs.boat.dev/api/reference/snapshots/get-latest-sandbox-snapshot.md) | `boat snapshot latest` |
| `GET /snapshots/{snapshotId}/tree` | [Get snapshot file tree](https://docs.boat.dev/api/reference/snapshots/get-snapshot-tree.md) | `boat snapshot tree` |
| `GET /snapshots/{snapshotId}/files` | [Download a file or folder from a snapshot](https://docs.boat.dev/api/reference/snapshots/get-snapshot-file.md) | |
| `GET /snapshots/{snapshotId}/download` | [Get snapshot download](https://docs.boat.dev/api/reference/snapshots/get-snapshot-download.md) | `boat snapshot pull` |
| `DELETE /snapshots/{snapshotId}` | [Delete snapshot](https://docs.boat.dev/api/reference/snapshots/permanently-delete-snapshot-data.md) | `boat snapshot delete` |
| `DELETE /sandboxes/{sandboxId}/snapshots` | [Delete all snapshots of a sandbox](https://docs.boat.dev/api/reference/snapshots/delete-sandbox-snapshots.md) | `boat snapshot delete --all` |

### Saved snapshots

| Endpoint | Reference | CLI |
| - | - | - |
| `GET /saved-snapshots` | [List saved snapshots](https://docs.boat.dev/api/reference/snapshots/list-saved-snapshots.md) | |
| `POST /saved-snapshots` | [Save a saved snapshot](https://docs.boat.dev/api/reference/snapshots/save-saved-snapshot.md) | `boat snapshot <id> <name>` |
| `GET /saved-snapshots/{name}` | [Get a saved snapshot](https://docs.boat.dev/api/reference/snapshots/get-saved-snapshot.md) | |
| `DELETE /saved-snapshots/{name}` | [Delete a saved snapshot](https://docs.boat.dev/api/reference/snapshots/delete-saved-snapshot.md) | `boat snapshot rm` |
| `POST /saved-snapshots/{name}/shares` | [Share a saved snapshot](https://docs.boat.dev/api/reference/snapshots/create-snapshot-share.md) | `boat snapshot share` |
| `GET /saved-snapshots/{name}/shares` | [List share codes of a saved snapshot](https://docs.boat.dev/api/reference/snapshots/list-snapshot-shares.md) | `boat snapshot shares` |
| `DELETE /saved-snapshots/{name}/shares/{shareId}` | [Revoke a share code](https://docs.boat.dev/api/reference/snapshots/revoke-snapshot-share.md) | `boat snapshot unshare` |

### Environments and repositories

| Endpoint | Reference | CLI |
| - | - | - |
| `GET /environments` | [List environments](https://docs.boat.dev/api/reference/environments/list-sandbox-environments.md) | `boat env list` |
| `POST /environments` | [Create an environment](https://docs.boat.dev/api/reference/environments/create-sandbox-environment.md) | `boat env new` |
| `PUT /environments/{environmentId}` | [Update an environment](https://docs.boat.dev/api/reference/environments/update-sandbox-environment.md) | `boat env set` |
| `DELETE /environments/{environmentId}` | [Delete an environment](https://docs.boat.dev/api/reference/environments/delete-sandbox-environment.md) | `boat env rm` |
| `POST /environments/{environmentId}/upgrade` | [Upgrade sandboxes to the latest environment version](https://docs.boat.dev/api/reference/environments/upgrade-sandbox-environment.md) | `boat env upgrade` |
| `PUT /environments/{environmentId}/vars/{key}` | [Set environment variable](https://docs.boat.dev/api/reference/environments/set-environment-var.md) | `boat env set-var` |
| `DELETE /environments/{environmentId}/vars/{key}` | [Remove environment variable](https://docs.boat.dev/api/reference/environments/delete-environment-var.md) | `boat env rm-var` |
| `PUT /environments/{environmentId}/secret-files` | [Write environment secret file](https://docs.boat.dev/api/reference/environments/set-environment-secret-file.md) | `boat env set-file` |
| `DELETE /environments/{environmentId}/secret-files` | [Remove environment secret file](https://docs.boat.dev/api/reference/environments/delete-environment-secret-file.md) | `boat env rm-file` |
| `POST /environments/{environmentId}/repos` | [Add environment repository](https://docs.boat.dev/api/reference/environments/add-environment-repo.md) | `boat env add-repo` |
| `DELETE /environments/{environmentId}/repos/{repositoryId}` | [Remove environment repository](https://docs.boat.dev/api/reference/environments/delete-environment-repo.md) | `boat env rm-repo` |
| `GET /repos` | [List GitHub repositories](https://docs.boat.dev/api/reference/account/list-github-repositories-available-to-sandbox.md) | |
| `POST /repos` | [Select a repository](https://docs.boat.dev/api/reference/account/select-repository-for-sandboxes.md) | |
| `GET /secrets` | [Get account secrets (legacy)](https://docs.boat.dev/api/reference/account/get-boat-secrets-setup.md) | |
| `POST /secrets` | [Update account secrets (legacy)](https://docs.boat.dev/api/reference/account/update-boat-secrets-setup.md) | |

### AI credentials

| Endpoint | Reference | CLI |
| - | - | - |
| `GET /credential-profiles` | [List credential profiles](https://docs.boat.dev/api/reference/ai-credentials/list-credential-profiles.md) | `boat ai profiles` |
| `POST /credential-profiles` | [Create a credential profile](https://docs.boat.dev/api/reference/ai-credentials/create-credential-profile.md) | `boat ai profile new` |
| `PUT /credential-profiles/{profile}` | [Update a credential profile](https://docs.boat.dev/api/reference/ai-credentials/update-credential-profile.md) | `boat ai profile rename`, `default` |
| `DELETE /credential-profiles/{profile}` | [Delete a credential profile](https://docs.boat.dev/api/reference/ai-credentials/delete-credential-profile.md) | `boat ai profile rm` |
| `PUT /credential-profiles/{profile}/keys/{credential}` | [Set a credential profile API key](https://docs.boat.dev/api/reference/ai-credentials/set-credential-profile-api-key.md) | `boat ai profile set-key` |
| `DELETE /credential-profiles/{profile}/keys/{credential}` | [Remove a credential profile credential](https://docs.boat.dev/api/reference/ai-credentials/remove-credential-profile-credential.md) | `boat ai profile rm-key` |
| `GET /credential-profiles/{profile}/accounts/{credential}` | [List the accounts of a credential](https://docs.boat.dev/api/reference/ai-credentials/list-credential-accounts.md) | `boat ai accounts` |
| `POST /credential-profiles/{profile}/accounts/{credential}` | [Add another API key to a credential](https://docs.boat.dev/api/reference/ai-credentials/add-credential-account.md) | `boat ai add-account` |
| `PUT /credential-profiles/{profile}/accounts/{credential}/{account}/active` | [Switch a credential to another account](https://docs.boat.dev/api/reference/ai-credentials/switch-credential-account.md) | `boat ai switch` |
| `DELETE /credential-profiles/{profile}/accounts/{credential}/{account}` | [Forget an account of a credential](https://docs.boat.dev/api/reference/ai-credentials/forget-credential-account.md) | `boat ai forget-account` |
| `PUT /credential-profiles/{profile}/custom-apis/{name}` | [Set a custom API](https://docs.boat.dev/api/reference/ai-credentials/set-custom-api.md) | `boat ai profile set-api` |
| `DELETE /credential-profiles/{profile}/custom-apis/{name}` | [Remove a custom API](https://docs.boat.dev/api/reference/ai-credentials/remove-custom-api.md) | `boat ai profile rm-api` |
| `GET /ai-proxy` | [Get AI credentials proxy](https://docs.boat.dev/api/reference/ai-credentials/get-ai-credentials-proxy.md) | `boat ai proxy` |
| `PUT /ai-proxy` | [Turn the AI credentials proxy on or off](https://docs.boat.dev/api/reference/ai-credentials/turn-the-ai-credentials-proxy-on-or-off.md) | `boat ai proxy on` |
| `GET /ai-usage` | [Get AI usage](https://docs.boat.dev/api/reference/ai-credentials/get-ai-usage.md) | `boat ai usage` |
| `GET /sandboxes/{sandboxId}/ai-usage` | [Get sandbox AI usage](https://docs.boat.dev/api/reference/ai-credentials/get-sandbox-ai-usage.md) | `boat ai usage <id>` |
| `PUT /sandboxes/{sandboxId}/ai-access` | [Block or unblock sandbox AI access](https://docs.boat.dev/api/reference/ai-credentials/block-or-unblock-sandbox-ai-access.md) | `boat ai block` |

### Account and API keys

| Endpoint | Reference | CLI |
| - | - | - |
| `GET /me` | [Get current user](https://docs.boat.dev/api/reference/account/get-current-boat-user.md) | `boat status` |
| `GET /caller-address` | [Get the caller's address](https://docs.boat.dev/api/reference/account/get-caller-address.md) | `me` in `--allow-from me` |
| `GET /limits` | [Get account limits](https://docs.boat.dev/api/reference/account/get-boat-limits.md) | `boat limits` |
| `GET /orgs` | [List organizations](https://docs.boat.dev/api/reference/account/list-organizations.md) | `boat org list` |
| `PATCH /orgs/active` | [Set the active organization](https://docs.boat.dev/api/reference/account/set-active-organization.md) | `boat org switch` |
| `PATCH /orgs/{org}` | [Update organization settings](https://docs.boat.dev/api/reference/account/update-organization.md) | `boat org default-visibility` |
| `GET /api-keys` | [List API keys](https://docs.boat.dev/api/reference/account/list-api-keys.md) | `boat api-key list` |
| `POST /api-keys/scoped` | [Create a scoped API key](https://docs.boat.dev/api/reference/account/create-scoped-api-key.md) | `boat api-key create` |
| `POST /api-keys/{apiKeyId}/rotate` | [Rotate an API key](https://docs.boat.dev/api/reference/account/rotate-api-key.md) | `boat api-key rotate` |
| `DELETE /api-keys/{apiKeyId}` | [Revoke an API key](https://docs.boat.dev/api/reference/account/revoke-api-key.md) | `boat api-key revoke` |
| `GET /api-keys/{apiKeyId}/usage` | [Get API key usage](https://docs.boat.dev/api/reference/account/get-api-key-usage.md) | `boat api-key usage` |

### Webhooks and OpenTelemetry

| Endpoint | Reference | CLI |
| - | - | - |
| `GET /webhooks` | [List webhooks](https://docs.boat.dev/api/reference/account/list-webhooks.md) | `boat webhook list` |
| `POST /webhooks` | [Create webhook](https://docs.boat.dev/api/reference/account/create-webhook.md) | `boat webhook create` |
| `GET /webhooks/{webhookId}` | [Get webhook](https://docs.boat.dev/api/reference/account/get-webhook.md) | |
| `PATCH /webhooks/{webhookId}` | [Update webhook](https://docs.boat.dev/api/reference/account/update-webhook.md) | |
| `DELETE /webhooks/{webhookId}` | [Delete webhook](https://docs.boat.dev/api/reference/account/delete-webhook.md) | `boat webhook remove` |
| `POST /webhooks/{webhookId}/rotate` | [Rotate webhook signing secret](https://docs.boat.dev/api/reference/account/rotate-webhook-signing-secret.md) | `boat webhook rotate` |
| `GET /telemetry` | [Get OpenTelemetry export](https://docs.boat.dev/api/reference/account/get-opentelemetry-export.md) | `boat telemetry` |
| `PUT /telemetry` | [Set OpenTelemetry export](https://docs.boat.dev/api/reference/account/set-opentelemetry-export.md) | `boat telemetry set` |
| `DELETE /telemetry` | [Remove OpenTelemetry export](https://docs.boat.dev/api/reference/account/remove-opentelemetry-export.md) | `boat telemetry unset` |

boat sends 6 webhook events: `ready`, `error`, `archived` (stopped), `hydrated`, `degraded` and `recovered`. See [Webhooks](https://docs.boat.dev/webhooks.md).

### Data retention

| Endpoint | Reference | CLI |
| - | - | - |
| `GET /account/data-retention` | [Get account data-retention policy](https://docs.boat.dev/api/reference/account/get-account-data-retention-policy.md) | `boat data-retention status` |
| `PATCH /account/data-retention` | [Update account data-retention policy](https://docs.boat.dev/api/reference/account/update-account-data-retention-policy.md) | `boat data-retention enable` |
| `GET /deletion-operations/{operationId}` | [Get deletion operation](https://docs.boat.dev/api/reference/account/get-deletion-operation.md) | `boat deletion status` |


This documentation is built and hosted on [Mintlify](https://mintlify.com), a developer documentation platform.