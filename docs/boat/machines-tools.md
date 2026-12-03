> ## Documentation Index
> Fetch the complete documentation index at: https://docs.boat.dev/llms.txt
> Use this file to discover all available pages before exploring further.

# Base image and pre-installed tools

> The OS image of every sandbox and the versions of its languages, Docker, coding agents and utilities. Root access and how to install more.

Every sandbox starts from the same base image: Ubuntu 24.04 LTS, Linux 6.8, x86\_64. The tools below are ready when you first connect.

## Root and sudo

* You work as the user `user`, in `/home/user`.
* Passwordless `sudo` gives full root. Install more with `sudo apt-get install -y <package>`.
* To keep what you install for new sandboxes, save a [saved snapshot](https://docs.boat.dev/snapshots/templates.md). Read [Environment, setup script or saved snapshot?](https://docs.boat.dev/environments/choose.md).

## Languages and runtimes

Versions measured on a new sandbox on 2026-10-13. Run `<tool> --version` in your sandbox for the live value.

| Tool | Version | Notes |
| - | - | - |
| `node` / `npm` / `nvm` | Node.js 24.18 | Default. nvm also has Node 22. The apt Node.js 20 stays for compatibility. |
| `bun` / `bunx` | 1.3.14 | |
| `deno` | 2.9.4 | |
| `pnpm` | 10.34.5 | |
| `python3` / `pip` / `venv` | Python 3.12.3 | Ubuntu's Python |
| `uv` | 0.12.0 | |
| `go` | 1.23.4 | |
| `rustc` / `cargo` / `rustup` | 1.97.1 | Stable toolchain |
| `java` / `mvn` / `gradle` | OpenJDK 11.0.31, Maven 3.8.7, Gradle 8.12 | Install JDK 17 or 21 with `apt-get` if you need it |
| `kotlin` / `kotlinc` | 2.1.0 | |
| `scala` / `scalac` / `sbt` | Scala 3.3.8, sbt 1.13.0 | |
| `ruby` / `gem` / `bundle` | 4.0.1 | |
| `php` / `composer` | PHP 8.4.24 | |
| `erl` / `elixir` | Erlang/OTP 25, Elixir 1.14.0 | |
| `dotnet` | .NET SDK 8.0.129 | |
| `R` | 4.6.1 | |
| `gcc` / `g++` / `clang` / `cmake` / `ninja` | GCC 13.3, Clang 18.1.3, CMake 3.31.3 | |

## Docker

| Tool | Version |
| - | - |
| `docker` | Docker 29.7.0 with BuildKit |
| `docker compose` | Compose 5.3.1 |

* `user` runs `docker` without `sudo`.
* Docker can start a few seconds after the sandbox is `ready`. Wait for it in scripts: `until docker info >/dev/null 2>&1; do sleep 1; done`.
* The layer cache is per machine. Read [Docker builds across resume and fork](https://docs.boat.dev/snapshots/whats-saved.md#docker-builds).

## Coding agents

boat updates these to their latest release when it prepares each machine. Run `<tool> --version` for the exact version.

| Tool | Description |
| - | - |
| `claude` | Claude Code CLI |
| `codex` | OpenAI Codex CLI |
| `pi` | Pi coding agent ([pi.dev](https://pi.dev)) |
| `opencode` | OpenCode terminal coding agent |
| `hermes` | Hermes Agent by Nous Research. Browser tools are not pre-installed: `hermes` offers to add them. |
| `openclaw` | OpenClaw CLI. The gateway does not start by itself: run `openclaw gateway`. |
| `agent` / `cursor-agent` | Cursor CLI agent |
| `prime-agent` | Prime Intellect's Prime Agent |
| `kimi` | Kimi Code CLI by Moonshot AI |
| `vibe` | Mistral Vibe by Mistral AI (`--provider mistral`) |
| `host` | Expose localhost services to the internet |
| `lux` | Desktop and browser automation with demo recording |
| `boat` | boat CLI inside the sandbox |

* These tools are installed system-wide, in `/usr/local` and `/opt`.
* They take no space in your snapshots. They come back after a stop and resume.
* Each harness signs in with its own `login` command.
* `boat prompt` and the Agents & Proxying tab drive seven of them. Read [Harnesses and models](https://docs.boat.dev/integrated-agents/harnesses-and-models.md).
* You can install your own copy, for example with `npm i -g` or the vendor installer into `~/.local/bin`. Your copy hides the pre-installed one. Your snapshots keep it as usual.

## Version control

| Tool | Version |
| - | - |
| `git` | 2.43.0. Install a newer one if your CI actions need it. |
| `gh` | 2.97.0 |

## Utilities

| Tool | Version |
| - | - |
| `rg` (ripgrep) | 14.1.0 |
| `jq` | 1.7 |
| `curl` | Ubuntu 24.04 package |
| `google-chrome-stable` | Chrome 151 |
| `ffmpeg` | 6.1.1 |
| `xdotool`, `wmctrl` | Ubuntu 24.04 packages |

## Defaults that affect CI jobs

| Setting | Value | What to do |
| - | - | - |
| `LANG` and `LC_ALL` | `en_US.UTF-8` | `sort` orders lines differently from a `C.UTF-8` machine. To match one, set `LC_ALL=C.UTF-8` in your job. |
| `git` | 2.43 | If your CI actions need a newer version, install it. |


This documentation is built and hosted on [Mintlify](https://mintlify.com), a developer documentation platform.