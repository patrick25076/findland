> ## Documentation Index
> Fetch the complete documentation index at: https://docs.boat.dev/llms.txt
> Use this file to discover all available pages before exploring further.

# Outbound

> Block every connection that a sandbox opens, or allow only the domains and IP ranges that you list.

| Mode | The sandbox can connect to |
| - | - |
| `open` (default) | Everything |
| `deny` | Nothing |
| `allow` | Only the entries that you list, at most 100 |

In every mode, boat keeps what the sandbox needs from boat: snapshots, restores, the [boat API](#the-boat-api) and the AI credentials proxy. `boat exec` and files work in every mode.

## Set the mode

```bash CLI theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
boat new --network deny
boat new --network allow --allow github.com --allow '*.npmjs.org'

boat network set bx_f7k2q9hd allow --allow github.com --allow 192.0.43.0/24
boat network set bx_f7k2q9hd open
boat network set bx_f7k2q9hd deny --wait      # wait until the host enforces it
```

```bash curl theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
curl -sS -X PUT "$BOAT_API_BASE/sandboxes/bx_f7k2q9hd/network" \
  -H "Authorization: Bearer $BOAT_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"mode":"allow","allow":["github.com","*.npmjs.org"]}'
```

```ts TypeScript theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
await boat.create({ ttlSeconds: 3600, network: { mode: "deny" } });
await boat.setNetworkPolicy({ sandboxId, mode: "allow", allow: ["github.com"] });
```

```python Python theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
from boat_sdk.models.create_sandbox_request import CreateSandboxRequest
from boat_sdk.models.network_policy_request import NetworkPolicyRequest

boat.create(create_sandbox_request=CreateSandboxRequest(ttl_seconds=3600, network=NetworkPolicyRequest(mode="deny")))
boat.set_network_policy(sandbox_id, NetworkPolicyRequest(mode="allow", allow=["github.com"]))
```

`$BOAT_API_BASE` is `https://boat.dev/api/v1`.

* A new sandbox has its policy before anyone can use it.
* A change on a running sandbox also ends the open connections that the new mode does not allow.
* A change of the mode keeps the [inbound](https://docs.boat.dev/network-policy/inbound.md) setting.
* For many sandboxes, set the mode on an [environment](https://docs.boat.dev/network-policy/environments.md).
* Public URLs and the desktop work in every mode. You do not list them.

## Entries of an allow list

| Entry | Example | Allows |
| - | - | - |
| Domain | `github.com` | TCP 443 and 80 to that name |
| Wildcard | `*.github.com` | The same, for `github.com` and every subdomain |
| IP address or CIDR range | `192.0.43.0/24` | Every protocol and port |

* Write a domain without a scheme, a port or a path. Use punycode (`xn--...`) for an international name.
* One dot at the end of a domain is accepted: `github.com.` is saved as `github.com`.
* An IP address or a range must be public.
* An IPv4-mapped IPv6 address is saved as its IPv4 address: `::ffff:192.0.43.8` becomes `192.0.43.8`.
* A domain entry does not allow SSH. For `git` over SSH or a database, add the IP range, or use HTTPS.
* DNS in the sandbox answers only for the names that you allow.
* Do not list `boat.dev`. boat refuses an entry that covers the boat API.

boat refuses a bad policy with `400 invalid_network_policy`. The message names the entry. Mode `allow` without an entry gets the same error: to block everything, use `deny`.

## What common tools need

| Tool | Entries |
| - | - |
| Git and GitHub | `github.com`, `*.githubusercontent.com` |
| npm | `registry.npmjs.org` |
| pip | `pypi.org`, `files.pythonhosted.org` |
| apt | The mirror in `/etc/apt/sources.list.d` |
| Docker Hub | `registry-1.docker.io`, `auth.docker.io`, `production.cloudfront.docker.com` |
| Claude Code | `api.anthropic.com` |
| Codex | `api.openai.com`, `chatgpt.com` |

With the [AI credentials proxy](https://docs.boat.dev/ai-credentials.md#the-ai-credentials-proxy) on, agents reach the model through boat. Then do not list the AI provider.

## The boat API

A sandbox with `deny` or `allow` still reaches the boat API. boat limits what code inside can do there. `network.apiBound` shows it.

| `apiBound` | The sandbox | Code inside can |
| - | - | - |
| `true` | Has `deny` or `allow` | Act only as this sandbox. Any other key gets `403 sandbox_bound`. |
| `false` | Got `deny` or `allow` while it ran, and boat could not bind it | Use any boat key, until the next start |
| `null` | Is stopped or still starts | Nothing yet |

boat binds a running sandbox when it gets `deny` or `allow`. No restart is necessary. A shell that was open before the change still holds the old address of the boat API: open a new shell.

`false` is rare: the sandbox started before this feature. To bind it, restart it:

```bash theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
boat stop bx_f7k2q9hd && boat resume bx_f7k2q9hd
```

Inside a bound sandbox, use the `boat` CLI or `$ASCII_API_URL`. `https://boat.dev` does not answer there. Your keys work as before from every other place. This includes [a key for one sandbox](https://docs.boat.dev/api-keys/create-and-list.md#a-key-for-one-sandbox).

## Public ports

Code in a sandbox with `deny` or `allow` cannot make a port public. A public URL is a way out for data: anyone on the internet can download what the code serves.

| Who asks | Private URL (with a token) | Public URL |
| - | - | - |
| Code in the sandbox (`host 3000`) | Yes | No: `403 public_port_restricted` |
| You, from outside (`boat host bx_f7k2q9hd 3000 --public`) | Yes | Yes |

* When a running sandbox gets `deny` or `allow`, boat takes down the public URLs that code inside it made. The private URLs and the URLs that you made public from outside stay.
* Inbound stays `open` by default: code with root can still open a port on the address of the sandbox itself. To stop that too, set [`inbound: boat-only`](https://docs.boat.dev/network-policy/inbound).


This documentation is built and hosted on [Mintlify](https://mintlify.com), a developer documentation platform.