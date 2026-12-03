> ## Documentation Index
> Fetch the complete documentation index at: https://docs.boat.dev/llms.txt
> Use this file to discover all available pages before exploring further.

# Readiness and resume speed

> What ready means, what already works at ready, what comes a few seconds later (Docker, services, system files), and how to wait for each in a script.

A sandbox is **ready** when the API reports its state as `ready`, `idle` or `running`. From then on, commands, SSH and prompts work at once.

`boat new`, `boat fork` and `boat resume` return when the sandbox is ready and a first command works. In a script, you can run your next command right after them.

## Ready, in one table

| State (API) | CLI and dashboard show | Commands | Billed |
| - | - | - | - |
| `provisioning` | `provisioning` | Wait (see below) | No |
| `provisioned` | `starting` | Wait (see below) | Yes |
| `cloning` | `cloning` | Wait (see below) | Yes |
| `ready`, `idle`, `running` | same | **Run at once** | Yes |
| `archiving` | `stopping` | Refused | No |
| `archived` | `stopped` | Refused | No |
| `error` | `error` | Refused | No |

> [!NOTE]
>
> The CLI and the dashboard show `provisioned` as `starting`. At `provisioned`, the machine is up, but boat still applies your environment, secrets and repositories.

A command that you send while the sandbox starts does not fail. The API holds it for up to 60 seconds and runs it when the sandbox is ready. After 60 seconds, it answers `409 sandbox_starting`. Send it again.

A command sent to a stopped sandbox, or to one in `error`, fails with `409 sandbox_not_ready`. Resume the sandbox first.

## What works at ready

| Part | At `ready` |
| - | - |
| Commands, SSH, prompts | Work |
| Environment variables and secret files | Set |
| Files in `/home/user` | All visible. Content downloads in the background. A read of a file waits for that file only |
| Repositories of the environment | Cloned |
| Public URLs | Normally open. A port can answer a moment later |
| The IP address | New. It changes at every resume and fork |

## What comes a few seconds after ready

On a resume, a fork or a deploy from a saved snapshot, boat restores in the background. These parts come after `ready`:

| Part | When | How to wait for it |
| - | - | - |
| Your changes in `/usr`, `/etc`, `/opt`, `/var`, `/srv`, `/root` | Visible at `ready`, like `/home/user`. A read of a file waits for that file only. The content is on the local disk a few seconds later. Files that a program opened before then keep working | Nothing to do. To wait for all of it, wait for Docker or your service, below |
| Docker and your containers | A few seconds after `ready`. The containers you had come back, and the ones that ran start again. Boat does not run `docker compose up`, build images or wait for health checks | `docker info` answers |
| Docker images | Loaded in the background after `ready`. They usually appear in `docker images` about 2 seconds later. No docker command waits for them. An image you build, pull or tag before they load stays yours | Nothing to do |
| Systemd services that you enabled | After the system files | `systemctl is-active <service>` |
| Repository setup scripts | They start at `ready`, at every start | Wait for what the script makes, for example a file or a port. Read [Setup scripts](https://docs.boat.dev/setup.md) |
| Per-sandbox setup script (`--setup-file`) | It starts after `ready`, one time | `setupStatus` in `boat info` is `done` or `failed` |
| The rest of the file content | In the background | `hydrated` is `true`, or the `sandbox.hydrated` webhook |

A new sandbox, made with `boat new` and no `--from`, restores nothing. Docker and services start with the machine.

Some users see the first outbound connection fail in the first second after `ready`. Retry a failed first connection.

## Wait in a script

The common case needs no wait. Run your command after `boat new` or `boat resume`:

```bash theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
ID=$(boat new --json | jq -r 'select(.event == "ready") | .id')
boat exec "$ID" "cd my-repo && npm test"
```

Wait for Docker:

```bash theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
boat exec "$ID" --timeout 120 "until docker info >/dev/null 2>&1; do sleep 1; done"
```

Wait for a systemd service:

```bash theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
boat exec "$ID" --timeout 120 "until systemctl is-active --quiet my-app; do sleep 1; done"
```

Wait until every file is downloaded:

```bash theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
until [ "$(boat info "$ID" --json | jq -r .sandbox.hydrated)" = "true" ]; do sleep 2; done
```

With the API, poll `GET /sandboxes/{sandboxId}` and read `sandbox.state` and `sandbox.hydrated`. Or subscribe to the `sandbox.ready` and `sandbox.hydrated` [webhooks](https://docs.boat.dev/webhooks.md).

Wait for a stop:

`boat stop` returns at `stopping`. Poll `boat info` until the state is `stopped`. Read [Wait for the stop in a script](https://docs.boat.dev/snapshots/stop.md#wait-for-the-stop-in-a-script).

## How fast a sandbox comes back

A resume, a fork or a deploy is ready in **a few seconds, whatever the size of the disk**. You see all your files at once. boat downloads their content in the background.

| What | What happens |
| - | - |
| Every resume, fork and deploy | It runs on a new machine. boat downloads your files again in the background, even if the sandbox had all its files before the stop. `hydrated` is `false` until the download ends. |
| During the download | `GET /v1/sandboxes/{id}` returns `hydration`: the step, `entriesDone` of `entriesTotal` (files, folders and links) and a `percent`. Use `hydrated` as the end signal, not `percent`. |
| A file that is not downloaded yet | When you open or read it, boat gets that file first. Then you get the right bytes. |
| End of the download | `hydrated` becomes `true`, `hydratedAt` is set, and the `sandbox.hydrated` webhook fires. Docker volumes move to the local disk at this point. |
| Files of the base image | They are already on every machine. boat downloads only the files that differ from the image. |
| Paths in `.boatignore` | boat does not save them, so it does not download them. Read [Leave files out](https://docs.boat.dev/snapshots/whats-saved.md#leave-files-out-with-boatignore). |
| A resume during `stopping` | boat takes back the same machine. Nothing is downloaded. |

A restore does not need space for a second copy of your disk. boat removes each downloaded part when it has used it. The [restore limits of each machine](https://docs.boat.dev/machines.md) count the size of your files, not the smaller download size.

Permissions, owners, times and extended attributes come back with your files and folders. Two of them come back later:

* **Extended attributes of a file** come back when the content of that file arrives. Folders have theirs from the start.
* **Folder modification times** come back when the download ends. Each new file in a folder changes the time of that folder, so boat sets the time last.

Inode numbers and change times (`ctime`) are new on the new machine. Git keeps them in its index, so boat updates the Git index of each repository under `/home/user` (up to 4 folders deep) when the sandbox starts. Your first `git status` or `git switch` then does not read every file again. boat also downloads each `.git` folder first. If a Git command already runs, boat leaves that repository alone.

The time to a working app depends on what your app reads first. Large first reads, Docker images and services that start late add seconds. The next section makes the first start faster.

## Make the first start faster

When a sandbox starts from a snapshot, it records which files open first. It keeps this list in `~/.ascii/playbook.json`. At the next start, boat downloads these files first. Your app then works before the rest of the disk arrives. `ready` does not wait for these files.

The list is a normal file. It goes into the snapshot, so forks and deploys get it too.

**A saved snapshot learns from its deploys.** Each sandbox that you create `from` a saved snapshot of your account or org records the files it opens while it starts. When its download ends, boat keeps that list with the saved snapshot. The next sandboxes that you create from the same name download these files first. You do nothing for this: the list follows what your sandboxes really open, and it stays when you save the name again. Sandboxes that another account creates with a share code use the list, but they do not change it.

To give a brand-new saved snapshot a list before its first deploy, record it yourself. The list is recorded **only while a sandbox starts from a snapshot**. Do these steps in this order:

**1. Start the sandbox from a snapshot**

Resume a stopped sandbox, or deploy one from the saved snapshot that you want to update. A new, empty sandbox has nothing to record.

```bash theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
boat resume bx_f7k2q9hd
```

**2. Start your app at once**

Run your normal start command at once, while files still download. boat records each file that your app opens, in order. boat does not record files that open after the download ends.

```bash theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
boat exec bx_f7k2q9hd --detach "cd my-repo && npm run dev"
```

**3. Wait for the download to end, then save**

boat writes the list when the download ends. Save after that. If you save too early, the saved snapshot does not have this run.

```bash theme={"theme":{"light":"github-light","dark":"github-dark-default"}}
until [ "$(boat info bx_f7k2q9hd --json | jq -r .sandbox.hydrated)" = "true" ]; do sleep 2; done
boat snapshot bx_f7k2q9hd web-stack
```

Each run adds to the list. It does not replace it. The newest run counts most. Each time you repeat these steps, the saved snapshot starts a little faster. The list holds the first 20,000 paths.


This documentation is built and hosted on [Mintlify](https://mintlify.com), a developer documentation platform.