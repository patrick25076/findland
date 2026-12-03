> ## Documentation Index
> Fetch the complete documentation index at: https://docs.boat.dev/llms.txt
> Use this file to discover all available pages before exploring further.

# Public URLs

> Expose a port of a sandbox on a stable public HTTPS URL, protect it with a token, rename its subdomain, or open a raw TCP or UDP port.

Run a service in your sandbox. boat gives it a stable public HTTPS URL.

## Quick path

The API examples use `BOAT_API_BASE=https://boat.dev/api/v1`.

**1. Start your app in the background**

Start the app as a detached process on an explicit port. A normal command stops after 30 seconds, and a dev server never ends.

```bash CLI theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
boat exec bx_f7k2q9hd --cwd my-repo --detach "npm run dev -- --host 0.0.0.0 --port 3000"
```

```bash curl theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
curl -sS -X POST "$BOAT_API_BASE/sandboxes/bx_f7k2q9hd/commands" \
  -H "Authorization: Bearer $BOAT_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"command":"npm run dev -- --host 0.0.0.0 --port 3000","cwd":"my-repo","detached":true}'
```

```ts TypeScript theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
await sandbox.command({
  sandboxId: "bx_f7k2q9hd",
  command: "npm run dev -- --host 0.0.0.0 --port 3000",
  cwd: "my-repo",
  detached: true,
});
```

```python Python theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
from boat_sdk.models.command_request import CommandRequest

sandbox.command("bx_f7k2q9hd", CommandRequest(
    command="npm run dev -- --host 0.0.0.0 --port 3000",
    cwd="my-repo",
    detached=True,
))
```

> [!NOTE]
>
> An app on `0.0.0.0` needs no flag. An app on `localhost`, `127.0.0.1` or `::1` needs `--localhost` in the next step (`"localhost": true` in the API). See [Services that listen on localhost](https://docs.boat.dev/hosting/how-it-works.md#services-that-listen-on-localhost).

**2. Host the port**

```bash CLI theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
boat host bx_f7k2q9hd 3000 --title "App preview"
```

```bash curl theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
curl -sS -X POST "$BOAT_API_BASE/sandboxes/bx_f7k2q9hd/host" \
  -H "Authorization: Bearer $BOAT_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"port":3000,"title":"App preview"}'
```

```ts TypeScript theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
const hosted = await sandbox.hostPort({ sandboxId: "bx_f7k2q9hd", port: 3000, title: "App preview" });
console.log(hosted.url);
```

```python Python theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
from boat_sdk.models.host_port_request import HostPortRequest

hosted = sandbox.host_port("bx_f7k2q9hd", HostPortRequest(port=3000, title="App preview"))
print(hosted.url)
```

Inside the sandbox, `host 3000` does the same thing.

**3. Open the URL**

The call returns the URL. A new URL is protected by default and includes a `_token` query parameter:

```text theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
https://<sandbox-subdomain>-3000.on.boat.dev?_token=<access-token>
```

Open it in a browser. To get a URL without a token, add `--public` (`"public": true` in the API). Code in a sandbox with an outbound [network policy](https://docs.boat.dev/network-policy/outbound.md#public-ports) cannot use `--public`.

## Who can open a protected URL

* Anyone who has the full URL with `_token` can open it.
* boat does not ask for a boat sign-in. boat does not check the organization.
* Treat the full URL like a password.

The `_token` URL answers with a redirect that sets a cookie and removes the token from the address. A browser follows it, so the token does not stay in the address bar. The cookie lasts 7 days; after that, open the full URL again. For `curl`, keep the cookie:

```bash theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
curl -L -c cookies.txt -b cookies.txt "https://<sandbox-subdomain>-3000.on.boat.dev?_token=<access-token>"
```

An API client can send the token as a cookie header instead:

```bash theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
curl -H "Cookie: _port_auth=<access-token>" "https://<sandbox-subdomain>-3000.on.boat.dev/api/health"
```

### Show a protected URL in an iframe

In an iframe on another site, the `_port_auth` cookie is a third-party cookie. Browsers can block it, and the frame then stays blank. The same URL works in its own tab.

* To embed a preview, host the port with `--public`.
* Or put your own server in front of the URL. Your server sends `Cookie: _port_auth=<access-token>` to boat. Read [WebSockets and writes from another site](#websockets-and-writes-from-another-site).

### WebSockets and writes from another site

A browser sends the `_port_auth` cookie by itself. So another site could open a WebSocket or send a write to your protected URL. To stop this, boat checks the `Origin` header when a request uses the cookie.

boat checks each WebSocket and each write (`POST`, `PUT`, `PATCH`, `DELETE`). boat does not check `GET`, `HEAD` and `OPTIONS`.

| `Origin` header of the request | Result |
| - | - |
| The URL of the port itself, `https://<sandbox-subdomain>-3000.on.boat.dev` | Passes |
| No `Origin` header | Passes |
| Another site | `403`, with `cross-origin websocket denied` or `cross-origin request denied` |

A public port (`--public`) has no check.

If your own server is in front of the URL, the browser sends the `Origin` of your site. Do one of these:

* For a WebSocket, put the token in the address. boat then accepts each `Origin`:

  ```text theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
  wss://<sandbox-subdomain>-3000.on.boat.dev/ws?_token=<access-token>
  ```

* For a write, send the URL of the port as `Origin`, or remove the `Origin` header. A write with `_token` in the address gets a redirect, not your app.

### Replace a leaked token

boat has no rotate command. Do these two calls one after the other:

```bash theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
boat host bx_f7k2q9hd 3000 --public   # removes the old token
boat host bx_f7k2q9hd 3000            # makes a new token and prints the new URL
```

* The old `_token` URL stops working.
* Between the two calls, the URL is open without a token. Stop the app first if this is a problem.
* `host hide` also ends the link. A later `host` prints a new URL.

## Facts

| Fact | Value |
| - | - |
| URL format | `https://<sandbox-subdomain>-<port>.on.boat.dev` |
| Ports per sandbox | Up to 50 |
| Default access | Protected, with `_token` |
| Address your app listens on | `0.0.0.0`, or `localhost` with `--localhost` |
| Host from your computer | `boat host <sandbox-id> <port>`, or `POST /sandboxes/{id}/host` |
| Host from inside the sandbox | `host <port>` |
| After a stop and resume | The URL stays the same. Start your app again. |
| Ports that boat uses | 22, 6080, 8090, 8911, 47984 to 48010. Do not run your app on them. |
| Custom domain | Not supported. See [Custom domain](#custom-domain). |
| Raw TCP or UDP | Through the sandbox IP address. See [Raw TCP or UDP ports](#raw-tcp-or-udp-ports). |

## Choose the subdomain

Every sandbox has one subdomain. All its public URLs use it. To change it, update the sandbox:

```bash curl theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
curl -sS -X PATCH "$BOAT_API_BASE/sandboxes/bx_f7k2q9hd" \
  -H "Authorization: Bearer $BOAT_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"subdomain":"acme-staging"}'
```

```ts TypeScript theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
await sandbox.update({ sandboxId: "bx_f7k2q9hd", subdomain: "acme-staging" });
```

```python Python theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
from boat_sdk.models.update_sandbox_request import UpdateSandboxRequest

sandbox.update("bx_f7k2q9hd", UpdateSandboxRequest(subdomain="acme-staging"))
```

* The CLI has no flag for this.
* Use 3 to 40 lowercase letters, digits and single hyphens.
* The subdomain cannot end with `-desktop` or with `-<number>`: `400 invalid_subdomain`. boat keeps these endings for the desktop URL and the port URLs.
* This rule is for the subdomain only. The name that `boat rename` sets is a label. It is not in a URL, and it can have any ending.
* `409 subdomain_taken` means another sandbox uses the name.
* The sandbox must be running or fully stopped. Else the API returns `sandbox_busy`.
* Each hosted port moves to the new name, for example `acme-staging-3000.on.boat.dev`.
* The old URLs stop working. The `_token` values stay the same.

## Custom domain

boat does not support custom domains.

* A CNAME record to an `on.boat.dev` name does not work. boat routes and issues TLS certificates only for `on.boat.dev` names.
* An A record to the sandbox IP address breaks at the next resume, because the IP address changes.

To show the app on your own domain, run your own reverse proxy or CDN in front of the public URL. The proxy must send the `on.boat.dev` host name to boat.

## Raw TCP or UDP ports

The public URL carries HTTPS and WebSockets only. For another protocol, open the port in the sandbox firewall and connect to the sandbox IP address.

**1. Open the port**

```bash theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
boat ssh bx_f7k2q9hd "sudo ufw allow 27015/udp"
```

Use `27015/tcp` for TCP.

**2. Get the address**

```bash theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
boat info bx_f7k2q9hd
```

Connect to `ip` on your port.

* The IP address changes at each resume. Get it again after a resume.
* Snapshots do not keep firewall rules. Open the port again after each resume and fork.
* `boat host <id> <port> --public` also opens that TCP port on the IP address. boat opens it again after a resume.
* A sandbox with [`inbound: boat-only`](https://docs.boat.dev/network-policy/inbound) accepts a raw port only from the addresses in its list. With an empty list, it accepts no raw port.
* Some sandboxes have no public IPv4 address. Then `boat info` shows `sshEndpoint`, and `ip` is an IPv6 address. Only clients with IPv6 can reach a raw port there.

## Learn more

> [card] [Expose a port: host commands](https://docs.boat.dev/hosting/host-cli.md)
>
> `boat host`, `host`, `host list`, `host url` and `host hide`, with all options.

> [card] [How public URLs work](https://docs.boat.dev/hosting/how-it-works.md)
>
> How boat routes a request to your sandbox.

> [card] [Firewall rules](https://docs.boat.dev/hosting/firewall.md)
>
> Add firewall rules and block outbound traffic without breaking boat.

> [card] [Forward a port to your computer](https://docs.boat.dev/ssh-access.md#forward-a-port)
>
> Reach a sandbox port on your own `localhost`, with no public URL.

## Related

* [SSH](https://docs.boat.dev/ssh-access.md)
* [Security for platforms](https://docs.boat.dev/security.md)
* [Long-running tasks](https://docs.boat.dev/long-running-tasks.md)
* [Desktop streaming](https://docs.boat.dev/desktop-streaming)


This documentation is built and hosted on [Mintlify](https://mintlify.com), a developer documentation platform.