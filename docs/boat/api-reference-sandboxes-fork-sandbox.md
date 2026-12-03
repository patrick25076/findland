> ## Documentation Index
> Fetch the complete documentation index at: https://docs.boat.dev/llms.txt
> Use this file to discover all available pages before exploring further.

# Fork sandbox

> Provision a new sandbox from an existing one. Send an `Idempotency-Key` header to make this call safe to retry after a lost response without creating a second billable fork.



## OpenAPI

````yaml openapi/boat-v1.yaml POST /sandboxes/{sandboxId}/fork
openapi: 3.1.0
info:
  title: Boat Public API v1
  version: 1.0.0
  description: >
    Public JSON API for creating, operating, prompting, observing, and exposing
    sandboxes from backend services, CI jobs, hosted workers, and Boat
    automation products.


    The v1 reference intentionally documents the developer integration surface
    only. Dashboard billing actions are not part of v1.
servers:
  - url: https://boat.dev/api/v1
security:
  - BoatBearerAuth: []
tags:
  - name: Boat
    description: >-
      Unified Boat account, setup, lifecycle, prompting, event history, desktop
      access, and SSH operations.
paths:
  /sandboxes/{sandboxId}/fork:
    post:
      tags:
        - Boat
      summary: Fork sandbox
      description: >-
        Provision a new sandbox from an existing one. Send an `Idempotency-Key`
        header to make this call safe to retry after a lost response without
        creating a second billable fork.
      operationId: fork
      parameters:
        - $ref: '#/components/parameters/SandboxId'
        - $ref: '#/components/parameters/IdempotencyKey'
      requestBody:
        required: false
        content:
          application/json:
            schema:
              type: object
              properties:
                labels:
                  type: object
                  additionalProperties:
                    type: string
                  description: >-
                    Labels of the fork. The fork never takes the source's
                    labels. Same rules as `CreateSandboxRequest.labels`.
                failFast:
                  type: boolean
                  default: false
                  description: >-
                    Pass `true` to fork only if a machine is ready right now.
                    Within about 1.5 s you get the usual `202`, or `503`
                    `no_ready_machine` with no fork created and nothing counted
                    against your start limits.
                monitoring:
                  type: boolean
                  description: >-
                    `false` creates the fork with monitoring off: Boat keeps no
                    command or process output, process list or CPU/RAM samples
                    for it. Omitted, the fork keeps the source sandbox's
                    setting. `true` turns it on for the fork, unless the account
                    has monitoring off by default (`409`
                    `monitoring_off_for_account`).
                network:
                  $ref: '#/components/schemas/NetworkPolicyRequest'
                env:
                  type: object
                  additionalProperties:
                    type: string
                  description: >-
                    Replaces the env the fork would otherwise inherit from the
                    source sandbox. With `noEnv: true` the fork inherits none,
                    so this is all it gets. Same validation rules as
                    `CreateSandboxRequest.env`.
                environment:
                  type: string
                  description: >-
                    Optionally pin the fork to a different named sandbox
                    environment. Omit to inherit the source sandbox's
                    environment. Unknown names are rejected with
                    `unknown_environment`.
                  examples:
                    - base
                    - customer-demos
                noEnv:
                  type: boolean
                  description: >-
                    Make the fork no-env (see `CreateSandboxRequest.noEnv`). A
                    fork of a no-env sandbox is always no-env regardless of this
                    field. With `true`, the fork does not inherit the
                    per-sandbox env of the source (it gets only `env` of this
                    request), and third-party credential files are removed from
                    its disk (see `keepFiles`).
                keepFiles:
                  type: boolean
                  default: false
                  description: >-
                    Only with `noEnv: true`. Keep the third-party credential
                    files that the fork copies from the source (for example
                    `~/.aws/credentials`, the tokens in `~/.npmrc`, `~/.netrc`,
                    Docker logins, Google Cloud credentials). Without it, they
                    are removed before the fork is reachable.
                type:
                  type: string
                  enum:
                    - small
                    - default
                    - large
                    - xlarge
                  description: >-
                    Machine size for the fork. Omit to inherit the source
                    sandbox's type. `xlarge` needs the $100/month plan or higher
                    (403 `machine_class_plan_required`). The source sandbox is
                    never modified. Shrinking is rejected with `type_too_small`
                    when the source's data would not fit the smaller disk.
                ttlSeconds:
                  oneOf:
                    - type: integer
                      minimum: 1
                      maximum: 2592000
                    - type: 'null'
                  default: 3600
                  description: >-
                    Auto-stop for the fork, in seconds. Omit for the 1 hour
                    default; the fork does NOT inherit the source sandbox's TTL,
                    so forking a sandbox that has auto-stop disabled still gives
                    you a fork that stops itself. `null` disables auto-stop,
                    which means nothing will ever stop this sandbox for you.
      responses:
        '202':
          description: Fork started. The response `id` is the new forked sandbox id.
          headers:
            RateLimit-Policy:
              $ref: '#/components/headers/RateLimitPolicy'
            RateLimit:
              $ref: '#/components/headers/RateLimit'
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/SandboxActionResponse'
              examples:
                forking:
                  value:
                    ok: true
                    type: sandbox.forking
                    id: bx_abcdef23
                    status: forking
                    sandbox:
                      id: bx_abcdef23
                      name: Sandbox fork
                      state: provisioning
                      desktopAvailable: false
                      snapshotAvailable: false
        '401':
          $ref: '#/components/responses/Unauthorized'
        '402':
          $ref: '#/components/responses/PaymentRequired'
        '403':
          $ref: '#/components/responses/EnvironmentForbidden'
        '404':
          $ref: '#/components/responses/NotFound'
        '409':
          $ref: '#/components/responses/Conflict'
        '429':
          $ref: '#/components/responses/RateLimited'
        '503':
          $ref: '#/components/responses/NoReadyMachine'
components:
  parameters:
    SandboxId:
      name: sandboxId
      in: path
      required: true
      schema:
        type: string
        pattern: ^bx_[23456789abcdefghjkmnpqrstuvwxyz]{8}$
      description: Public Sandbox id returned by create/list/get sandbox calls.
    IdempotencyKey:
      name: Idempotency-Key
      in: header
      required: false
      schema:
        type: string
        maxLength: 255
      description: >-
        Optional exactly-once key for creating a sandbox. Send your own opaque,
        account-unique value (a UUID) to make `POST /sandboxes` safe to retry
        when the response is lost (network timeout, 5xx): the first request
        creates the sandbox and binds it to the key; every later request with
        the **same account, key, and request body** returns that same sandbox
        instead of creating a second, billable one. Behavior: keys are retained
        for **24 hours**; a concurrent or early retry while the first sandbox is
        still being minted returns `409` `idempotency_in_progress` (retry
        shortly, same key); reusing a key with a **different body** returns
        `409` `idempotency_key_reused`; timeouts and 5xx are safe to retry with
        the same key; a create that fails before the sandbox exists releases the
        key within ~2 minutes so a retry can create the sandbox. Omit the header
        to keep the default (non-idempotent) behavior.
  schemas:
    NetworkPolicyRequest:
      type: object
      description: >-
        What the sandbox may connect to. Send `mode`, `inbound` or both: at
        least one. The side that the request does not name stays as it is.
        `inbound` and `inboundAllow` are one side. A sandbox that sets one side
        has its own policy and no longer follows its environment; `mode:
        environment` makes it follow again. On create, omitted means the policy
        of its environment; with `from`, the policy that the saved snapshot's
        sandbox had. On fork, omitted means what the source sandbox has. An API
        key without the `network.write` action always gets the policy that the
        sandbox would have without this field, a tighter one included: any other
        value is refused with 403 `api_key_action_forbidden`. A bad policy is
        refused with 400 `invalid_network_policy`. When no host can enforce a
        policy now, create and fork answer 409 `network_policy_unsupported`. A
        CI runner is always `open` and follows no environment.
      additionalProperties: false
      properties:
        mode:
          type: string
          enum:
            - open
            - deny
            - allow
            - environment
          description: >-
            `open`: no limit. `deny`: the sandbox opens no connection. `allow`:
            it connects only to the entries of `allow`. `environment`: no policy
            of its own; the sandbox follows the policy of its environment (open
            when the environment sets none). This is the default on create. In
            an organization environment that sets a policy, only owners and
            admins can give a sandbox another policy: members get 403
            `network_policy_managed`.
        allow:
          type: array
          maxItems: 100
          items:
            type: string
          description: >-
            With mode `allow`, 1 to 100 entries; empty or omitted with any other
            mode. An empty list with no `mode`, or with mode `open` or `deny`,
            means no list. Each entry is a domain (`github.com`), a wildcard
            (`*.github.com`, which covers the domain itself and every
            subdomain), a public IP address or a public CIDR range. No scheme,
            port or path. A domain entry allows TCP 443 (matched by TLS SNI) and
            TCP 80 (matched by HTTP Host). An IP or CIDR entry allows every
            protocol and port.
          examples:
            - - github.com
              - '*.githubusercontent.com'
              - 192.0.43.0/24
        inbound:
          type: string
          enum:
            - open
            - boat-only
          description: >-
            Who can connect to the sandbox. `open`: anyone on the internet, on
            the ports that the sandbox opens. `boat-only`: only boat. The host
            drops every other connection to the sandbox, so code inside cannot
            make a port public. SSH, editors, port forwards, the desktop and raw
            ports stop: their routes answer 403 `inbound_closed`. A caller
            outside the sandbox (a session, or an API key that does not live in
            a sandbox) can still publish a port with `POST
            /sandboxes/{id}/host`. Commands and files through the API keep
            working. Omitted on PUT: the sandbox keeps what it has. Omitted on
            create or fork: what the sandbox inherits, else `open`. A change of
            `inbound` is a change of the policy: the same rules on keys and on
            organization environments apply. With `boat-only`, the addresses of
            `inboundAllow` keep SSH and raw ports.
        inboundAllow:
          type: array
          maxItems: 50
          items:
            type: string
          description: >-
            The public addresses that can still connect directly to the sandbox
            when `inbound` is `boat-only`. Each entry is a public IPv4 or IPv6
            address, or a public CIDR range. No domain, port or path. At most 50
            entries. Private ranges, reserved ranges and `/0` are refused with
            400 `invalid_network_policy`. A listed address reaches SSH and the
            raw ports of the sandbox. The desktop, the browser stream, signed
            file URLs and `host <port>` inside the sandbox stay off: they answer
            403 `inbound_closed`. A list with entries needs `inbound: boat-only`
            in the same request. A request that names `inbound` without
            `inboundAllow` empties the list. An empty list means no list. A
            request that names neither keeps both.
          examples:
            - - 192.0.43.7
              - 2001:500:88:200::/64
        inboundAllowAdd:
          type: array
          maxItems: 50
          items:
            type: string
          description: >-
            Only on `PUT /sandboxes/{sandboxId}/network`: not on create, fork or
            environments. The entries to add to the list that the sandbox has.
            The entry rules of `inboundAllow` apply. It needs `inbound:
            boat-only` in the same request. Do not send it together with an
            `inboundAllow` that has entries. boat adds the entries when the
            write runs. Two callers that each add an address both keep their
            address. An address that another caller removed stays removed. An
            open sandbox becomes `boat-only` with these entries only. A result
            of more than 50 entries is refused with 400
            `invalid_network_policy`. The answer shows the whole list in
            `network.inboundAllow` when the request has `include=inboundAllow`.
          examples:
            - - 192.0.43.8
      examples:
        - mode: deny
        - mode: deny
          inbound: boat-only
        - inbound: boat-only
        - inbound: boat-only
          inboundAllow:
            - 192.0.43.7
            - 2001:500:88:200::/64
        - inbound: boat-only
          inboundAllowAdd:
            - 192.0.43.8
        - mode: allow
          allow:
            - github.com
            - registry.npmjs.org
        - mode: environment
    SandboxActionResponse:
      allOf:
        - $ref: '#/components/schemas/SuccessBase'
        - type: object
          required:
            - id
            - status
          properties:
            type:
              type: string
              examples:
                - sandbox.stopping
            id:
              type: string
            status:
              type: string
              examples:
                - archiving
            sandbox:
              oneOf:
                - $ref: '#/components/schemas/Sandbox'
                - type: 'null'
            forced:
              type: boolean
              description: >-
                On stop, true when this stop discards work written after the
                last snapshot.
            operation:
              oneOf:
                - $ref: '#/components/schemas/StopOperation'
                - type: 'null'
              description: >-
                On stop, the stop operation (also on a sandbox that is already
                stopping or stopped).
            statusUrl:
              type:
                - string
                - 'null'
              description: >-
                On stop, the path that reads this stop operation, for example
                `/api/v1/sandboxes/bx_23456789/stops/stop_0123456789abcdef`.
            giftLimitNotice:
              type: string
              description: >-
                Present on resume or fork when a fair-use cap on a gifted
                account shortened the requested auto-stop time.
            conversationId:
              type: string
              description: On interrupt, the conversation whose turn was interrupted.
    SuccessBase:
      type: object
      required:
        - ok
        - type
      properties:
        ok:
          type: boolean
          examples:
            - true
        type:
          type: string
          description: Stable success envelope discriminator added by v1.
    Sandbox:
      type: object
      required:
        - id
        - name
        - state
        - desktopAvailable
        - snapshotAvailable
      properties:
        id:
          type: string
          pattern: ^bx_[23456789abcdefghjkmnpqrstuvwxyz]{8}$
          examples:
            - bx_23456789
        name:
          type: string
          examples:
            - Boat 2026-05-31 12:00
        state:
          type: string
          enum:
            - init
            - provisioning
            - provisioned
            - cloning
            - ready
            - idle
            - running
            - archiving
            - archived
            - error
            - cancelled
          description: >-
            `cancelled` is terminal: a create or fork that could not get a
            machine was removed. `GET /sandboxes/{sandboxId}` reports it once,
            with only `id`, `state` and `error`, then answers 404.
        error:
          type:
            - string
            - 'null'
          description: Why the sandbox is stopped, failed or cancelled, or null.
        dataExpiredAt:
          type:
            - string
            - 'null'
          format: date-time
          description: >-
            When boat deleted the snapshot data after this sandbox was stopped
            for at least 14 days. Resume and fork then fail with `409
            snapshot_data_expired`. Null while the data is kept.
        stoppedAt:
          type:
            - string
            - 'null'
          format: date-time
          description: >-
            When the sandbox last stopped, by any cause: your stop, its
            auto-stop, a plan limit or Boat. Null while the sandbox is not
            stopped.
        labels:
          type: object
          additionalProperties:
            type: string
          description: The labels set at create or fork. Empty when none were set.
        health:
          type: string
          enum:
            - ok
            - degraded
          description: >-
            `degraded` when the machine is alive but Boat cannot fully reach it
            (for example a firewall rule inside the sandbox blocks the tunnel).
            The sandbox keeps running.
        healthReason:
          type:
            - string
            - 'null'
          description: Why the sandbox is degraded, or null.
        degradedSince:
          type:
            - string
            - 'null'
          format: date-time
          description: When the sandbox became degraded, or null.
        hydrated:
          type: boolean
          description: >-
            True once every file of the sandbox's snapshot is on its disk. A
            resumed or forked sandbox is usable before that: its files keep
            copying in the background, and its docker volumes move onto the real
            disk near the end. Its docker containers start earlier; at that
            point their volume mounts move onto the real disk in place, without
            a restart. The `sandbox.hydrated` webhook fires at the same moment
            this turns true. A sandbox that restored nothing is hydrated from
            the start.
        hydratedAt:
          type:
            - string
            - 'null'
          format: date-time
          description: When the last resume or fork finished copying files in, or null.
        hydration:
          description: >-
            Restore progress while `hydrated` is false, on GET /sandboxes/{id}
            only. Null in lists, after hydration, or when the sandbox does not
            answer within 1.5 s.
          oneOf:
            - type: 'null'
            - type: object
              required:
                - phase
                - entriesDone
                - entriesTotal
                - percent
              properties:
                phase:
                  type: string
                  description: >-
                    Restore step: `dvol` (docker volumes), `sysdelta` (system
                    files), `images` (saved docker images), `hydrating` (the
                    home directory), `reconciling` (the last check). `degraded`
                    and `stuck` mean a step failed and is retried.
                entriesDone:
                  type: integer
                  description: Files, directories and links copied in so far.
                entriesTotal:
                  type:
                    - integer
                    - 'null'
                  description: >-
                    Files, directories and links this restore copies in. Null
                    for the first seconds, until the system files are counted.
                percent:
                  type:
                    - integer
                    - 'null'
                  description: >-
                    entriesDone of entriesTotal, 0-99. Files you change during
                    the restore are yours, not copied, so it can stop short of
                    99; `hydrated` is the end signal.
        type:
          type: string
          enum:
            - small
            - default
            - large
            - xlarge
          description: >-
            Current machine size: what the sandbox was created with, or the size
            it was last resumed or forked onto.
        vcpu:
          type: integer
          description: vCPUs guaranteed by this sandbox's type.
          examples:
            - 4
        memoryGB:
          type: integer
          description: RAM in GB guaranteed by this sandbox's type.
          examples:
            - 8
        billingMultiplier:
          type: number
          description: >-
            Rate at which this sandbox consumes machine time. 0.5 for `small`, 1
            for `default`, 2 for `large`, and 50/9 (about 5.56) for `xlarge`.
          examples:
            - 1
        machineProvider:
          type: string
          enum:
            - baremetal
          deprecated: true
          description: Always `baremetal`. Every sandbox runs on bare metal.
        url:
          type:
            - string
            - 'null'
          format: uri
          description: >-
            Machine URL when assigned. Null when `network.inbound` is
            `boat-only`.
        ip:
          type:
            - string
            - 'null'
          description: Machine IPv6 or IPv4 address when assigned.
        sshEndpoint:
          type:
            - string
            - 'null'
          description: >-
            Public IPv4 `host:port` that forwards to the sandbox SSH server. Set
            only when the machine has no public IPv4 of its own; null otherwise.
            Connect with `ssh -p <port> user@<host>`. Null when
            `network.inbound` is `boat-only` and the sandbox has no inbound
            list. Set again when the list has an entry. The sandbox object never
            holds the list: read it from `GET
            /sandboxes/{sandboxId}/network?include=inboundAllow`.
          examples:
            - 203.0.113.10:22001
        createdAt:
          type:
            - string
            - 'null'
          format: date-time
        updatedAt:
          type:
            - string
            - 'null'
          format: date-time
        archiveAfter:
          type:
            - string
            - 'null'
          format: date-time
          description: >-
            When the sandbox stops by itself (the stop starts within about 5
            seconds), or null when auto-stop is disabled. A sandbox whose agent
            is working gets a fresh full TTL, and this time moves forward.
        ttlSeconds:
          type:
            - integer
            - 'null'
          description: >-
            The auto-stop length as last set on create, resume, fork or PATCH,
            or null when auto-stop is disabled.
        desktopAvailable:
          type: boolean
        desktopUrl:
          type:
            - string
            - 'null'
          format: uri
          description: Secret-bearing desktop stream URL when available. Redact from logs.
        snapshots:
          type: boolean
          description: False when the sandbox was created with snapshots off.
        monitoring:
          type: boolean
          description: False when the sandbox was created with monitoring off.
        network:
          $ref: '#/components/schemas/SandboxNetwork'
        snapshotAvailable:
          type: boolean
        snapshotCompletedAt:
          type:
            - string
            - 'null'
          format: date-time
          description: >-
            Timestamp of the most recent successfully completed snapshot, or
            null.
        snapshotVerifiedAt:
          type:
            - string
            - 'null'
          format: date-time
          description: >-
            Last time a snapshot confirmed the sandbox's saved state, including
            checks that found nothing new to save. Falls back to
            `snapshotCompletedAt`; null if never.
        team:
          type:
            - object
            - 'null'
          description: >-
            The organization billed for this sandbox, or null when the owner is
            billed.
          required:
            - id
            - name
          properties:
            id:
              type: string
            name:
              type: string
        createdBy:
          type:
            - string
            - 'null'
          description: >-
            Display name (or email) of the person who created the sandbox.
            Organization members see every sandbox the organization pays for, so
            this says whose it is.
        createdById:
          type:
            - string
            - 'null'
          description: Account id of the person who created the sandbox.
        access:
          type: string
          enum:
            - owner
            - use
            - view
          description: >-
            What you may do with this sandbox. `owner`: you created it. `use`: a
            teammate's organization sandbox that is `shared` (see `visibility`),
            so you can open, run commands in, prompt, resume and stop it.
            `view`: a teammate's organization sandbox that is `private`, so you
            can see it and stop it until they share it (`POST
            /sandboxes/{sandboxId}/share`).
        holdsCreatorLogins:
          type: boolean
          description: >-
            True while the sandbox still holds its creator's personal logins
            (GitHub token, model logins, secrets). Other members can only see
            such a sandbox.
        visibility:
          type:
            - string
            - 'null'
          enum:
            - shared
            - private
            - null
          description: >-
            Organization sandboxes only; null for a personal sandbox. `shared`:
            every member can use it. It holds none of its creator's personal
            logins (`noEnv`, shared and restarted, or created on an environment
            that passes nothing) and its creator did not make it private.
            `private`: only its creator can use it. It holds their logins, or
            its creator made it private (`POST /sandboxes/{sandboxId}/unshare`,
            or the organization's `newSandboxesPrivate` default).
        cost:
          type: object
          description: >-
            Only with `include=cost` on `GET /sandboxes`. Machine time this
            sandbox used this calendar month (UTC), at list price. Same meter as
            `GET /sandboxes/{sandboxId}/usage`.
          required:
            - since
            - seconds
            - dollars
          properties:
            since:
              type: string
              format: date-time
              description: The 1st of this month, 00:00 UTC.
            seconds:
              type: integer
              description: Billable machine-seconds, size multiplier applied.
            dollars:
              type: number
              description: seconds / secondsPerDollar, at list price.
        wipePendingUntilRestart:
          type: boolean
          description: >-
            True once the sandbox is shared but not restarted yet. Its creator's
            logins are wiped at its next start, and the organization can use it
            from then on.
        subdomain:
          type:
            - string
            - 'null'
          description: >-
            The sandbox's stable three-word subdomain slug (e.g.
            "frazil-pneuma-rallye"), or null before one is assigned.
        lastSnapshotAttemptAt:
          type:
            - string
            - 'null'
          format: date-time
          description: >-
            Timestamp of the most recent snapshot attempt of any status (queued,
            in_progress, completed, failed, cancelled), or null. Use with
            snapshotCompletedAt to detect snapshots that keep failing.
        lastSnapshotStatus:
          type:
            - string
            - 'null'
          enum:
            - queued
            - in_progress
            - completed
            - failed
            - cancelled
            - null
          description: >-
            Status of the most recent snapshot attempt, or null if none. A value
            other than completed while snapshotCompletedAt stays stale indicates
            failing snapshots.
        lastReboot:
          type:
            - object
            - 'null'
          description: >-
            The last time the sandbox's kernel restarted on its machine, or null
            if it never did. Every process running at that time ended. `crash`
            means the system log ended with no shutdown, for example after a
            kernel panic.
          properties:
            at:
              type: string
              format: date-time
            reason:
              type: string
              enum:
                - crash
                - clean
                - unknown
        setupStatus:
          type:
            - string
            - 'null'
          enum:
            - pending
            - running
            - done
            - failed
            - null
          description: >-
            Outcome of the create-time `setupScript`: `pending` (stored, not yet
            started), `running` (executing on the sandbox in the background),
            `done` (exit code 0) or `failed` (non-zero exit, or the sandbox lost
            track of the process). Null when the sandbox was created without a
            setup script.
        setupError:
          type:
            - string
            - 'null'
          description: >-
            Short failure detail (exit code plus a stderr tail) when
            `setupStatus` is `failed`; while `pending`, may carry the last
            start/upload error from a retry in progress. Otherwise null.
        environment:
          type:
            - string
            - 'null'
          description: >-
            Name of the sandbox environment this sandbox is running, or null if
            it is attached to none (a `noEnv` sandbox, or one whose environment
            was deleted). A sandbox freezes onto one environment version when it
            starts and keeps it for life, so this is what the sandbox actually
            holds, not what the environment says today.
          examples:
            - base
        environmentVersion:
          type:
            - integer
            - 'null'
          description: >-
            Version number of `environment` that this sandbox is pinned to.
            Compare it against the environment's latest version to see whether
            an upgrade is pending: a sandbox below the latest is still running
            the older configuration until someone calls `POST
            /environments/{environmentId}/upgrade`.
          examples:
            - 3
        stop:
          description: >-
            The last stop you requested (`POST /sandboxes/{sandboxId}/stop`), or
            null if you never stopped this sandbox.
          oneOf:
            - $ref: '#/components/schemas/StopOperation'
            - type: 'null'
    StopOperation:
      type: object
      required:
        - id
        - status
        - requestedAt
        - lastAttemptAt
        - error
        - endedAt
      properties:
        id:
          type: string
          description: >-
            Stable id of this stop. Calling stop again while it is pending
            returns the same id.
          examples:
            - stop_3f9a1c2e7b4d5a60
        status:
          type: string
          enum:
            - pending
            - failing
            - completed
            - superseded
          description: >-
            `pending`: accepted, the sandbox is archiving. `failing`: the last
            attempt failed (see `error`); it is retried automatically until the
            sandbox archives. Running commands or prompts does not cancel it.
            `completed`: the sandbox is archived. `superseded`: a resume ended
            it before it completed.
        requestedAt:
          type:
            - string
            - 'null'
          format: date-time
          description: >-
            When the stop was accepted. On the sandbox, null once it has ended.
            Read by id (`GET /sandboxes/{sandboxId}/stops/{stopId}`), it is
            kept.
        lastAttemptAt:
          type:
            - string
            - 'null'
          format: date-time
          description: When the last archival attempt ended.
        error:
          type:
            - string
            - 'null'
          description: >-
            Why the last attempt failed, while `status` is `failing`. Otherwise
            null.
        endedAt:
          type:
            - string
            - 'null'
          format: date-time
          description: When the stop completed or was superseded.
        forced:
          type: boolean
          description: >-
            True when a force (`--force`) ended this stop. The sandbox kept its
            last completed snapshot, and changes after it are discarded.
    ErrorEnvelope:
      type: object
      required:
        - ok
        - type
        - status
        - code
        - message
        - error
        - requestId
      properties:
        ok:
          type: boolean
          examples:
            - false
        type:
          type: string
          examples:
            - sandbox.error
        status:
          type: integer
          examples:
            - 409
        code:
          type: string
          examples:
            - provider_not_configured
        message:
          type: string
          examples:
            - Prompting is locked until Codex is configured on the Agents page.
        requestId:
          type: string
          examples:
            - req_01HX...
        error:
          type: object
          required:
            - code
            - message
            - status
          properties:
            code:
              type: string
            message:
              type: string
            status:
              type: integer
            details:
              type: object
              additionalProperties: true
    SandboxNetwork:
      type: object
      description: The sandbox's outbound network policy.
      required:
        - mode
        - allow
        - status
        - updatedAt
      properties:
        mode:
          type: string
          enum:
            - open
            - deny
            - allow
        allow:
          type: array
          items:
            type: string
          description: The canonical entries. Empty unless mode is `allow`.
        status:
          type: string
          enum:
            - enforced
            - pending
            - none
          description: >-
            `enforced`: the sandbox's host confirmed this policy. `pending`:
            saved, and not on the host yet. A running sandbox keeps its previous
            rules until then; a stopped one gets this policy before its next
            start. `none`: the mode is `open`.
        inbound:
          type: string
          enum:
            - open
            - boat-only
          description: >-
            Who can connect to the sandbox. `open`: anyone on the internet.
            `boat-only`: only boat, and the addresses of `inboundAllow`; the
            host drops every other connection to the sandbox. `status` covers
            both directions.
        inboundAllow:
          type: array
          items:
            type: string
          description: >-
            The public addresses that can connect directly to the sandbox when
            `inbound` is `boat-only`: SSH and raw ports. The canonical entries.
            Only when the request has `include=inboundAllow` on a network policy
            route. It is then always an array, and empty when there is no list.
            The sandbox object never holds it.
          examples:
            - - 192.0.43.7
              - 2001:500:88:200::/64
        pendingReason:
          type: string
          enum:
            - host
            - transfer
          description: >-
            Only with status `pending`. `host`: the host has not confirmed the
            policy yet. `transfer`: the host enforces the policy, and a restore
            or a snapshot still runs. Until it ends, the storage servers of boat
            stay reachable over TLS.
        apiBound:
          type:
            - boolean
            - 'null'
          description: >-
            True when this sandbox reaches the boat API only as itself, with the
            credentials boat put in it. boat refuses every other key, sign-in or
            session from inside it with 403 `sandbox_bound`. Every sandbox that
            starts restricted is bound, and boat binds a running sandbox when it
            gets `deny` or `allow`. False on a running sandbox that boat could
            not bind while it ran (it started before this feature): its next
            start binds it. Null while the sandbox has no machine, or while boat
            prepares one.
        source:
          type: string
          enum:
            - environment
            - sandbox
            - default
          description: >-
            Where the policy comes from. `environment`: the policy of its
            environment version. `sandbox`: a policy set on this sandbox.
            `default`: neither sets one, so the sandbox is open.
        updatedAt:
          type:
            - string
            - 'null'
          format: date-time
          description: When the policy was last set, or null if never.
  headers:
    RateLimitPolicy:
      description: >-
        IETF `RateLimit-Policy` (draft-ietf-httpapi-ratelimit-headers). `"ip"`
        is the per-IP request limit. Create, resume and fork also list your
        machine start limits: `"starts-minute";q=<n>;w=60,
        "starts-hour";q=<n>;w=3600, "starts-day";q=<n>;w=86400`. Accounts
        without start limits get no start policies. Starts paid from the wallet
        past these limits do not change them.
      schema:
        type: string
        examples:
          - >-
            "ip";q=600;w=60, "starts-minute";q=12;w=60,
            "starts-hour";q=60;w=3600, "starts-day";q=200;w=86400
    RateLimit:
      description: >-
        IETF `RateLimit`: what is left of each policy. On create, resume and
        fork it also names the start window with the fewest starts left, after
        this request: `r` starts left, `t` seconds until the window is full
        again (the windows slide, so `t` is the window length unless the next
        free start is known).
      schema:
        type: string
        examples:
          - '"ip";r=599;t=60, "starts-hour";r=5;t=3600'
    RetryAfter:
      description: >-
        Seconds to wait before you retry. Every `429` sends it: the time the
        limit frees, or the length of its window when that time is not known. A
        concurrent-sandbox cap sends `30` (a sandbox can stop at any moment).
        The trial compute cap sends `3600`: it frees only with a plan.
      schema:
        type: integer
        minimum: 1
  responses:
    Unauthorized:
      description: Missing or invalid bearer token.
      content:
        application/json:
          schema:
            $ref: '#/components/schemas/ErrorEnvelope'
          examples:
            unauthorized:
              value:
                ok: false
                type: sandbox.error
                status: 401
                code: unauthorized
                message: Unauthorized
                error:
                  code: unauthorized
                  message: Unauthorized
                  status: 401
                requestId: req_01HX...
    PaymentRequired:
      description: >-
        Account cannot currently create or operate sandboxes. The error body may
        include a dashboard billing URL, but billing actions are not part of the
        v1 API.
      content:
        application/json:
          schema:
            $ref: '#/components/schemas/ErrorEnvelope'
    EnvironmentForbidden:
      description: >-
        `environment_forbidden`: the organization limits this environment to
        other members. Ask an owner or admin to add you. Other `403` codes can
        also apply.
      content:
        application/json:
          schema:
            $ref: '#/components/schemas/ErrorEnvelope'
          examples:
            environmentForbidden:
              value:
                ok: false
                type: sandbox.error
                status: 403
                code: environment_forbidden
                message: You cannot use this environment.
                error:
                  code: environment_forbidden
                  message: You cannot use this environment.
                  status: 403
                requestId: req_01HX...
    NotFound:
      description: Resource not found.
      content:
        application/json:
          schema:
            $ref: '#/components/schemas/ErrorEnvelope'
    Conflict:
      description: Request conflicts with current account or sandbox state.
      content:
        application/json:
          schema:
            $ref: '#/components/schemas/ErrorEnvelope'
    RateLimited:
      description: >-
        Machine start or concurrent-sandbox limit reached. Create, fork and
        resume each count as one machine start against your plan's start limits
        (see the Billing guide; `rate_limited`, naming the window and the
        `limit` that applied). With money in the wallet after the first payment,
        starts above a limit are paid, up to `startLimitsWithWallet`; the body
        carries `startLimitsWithWallet`, null when extra starts are not
        available. A sandbox that would exceed your plan's concurrent-sandbox
        cap is refused with `limit_reached`, or `member_limit_reached` when an
        organization owner has capped you below the plan. Every `429` carries
        `Retry-After`.
      headers:
        Retry-After:
          $ref: '#/components/headers/RetryAfter'
        RateLimit-Policy:
          $ref: '#/components/headers/RateLimitPolicy'
        RateLimit:
          $ref: '#/components/headers/RateLimit'
      content:
        application/json:
          schema:
            $ref: '#/components/schemas/ErrorEnvelope'
    NoReadyMachine:
      description: >-
        The box could not start. `no_ready_machine`: a `failFast` create, fork
        or resume found no ready machine of that type; nothing was started,
        billed, or counted, and a resumed sandbox stays stopped.
        `service_unavailable`: your box could not start. Retry in a few minutes.
      content:
        application/json:
          schema:
            $ref: '#/components/schemas/ErrorEnvelope'
  securitySchemes:
    BoatBearerAuth:
      type: http
      scheme: bearer
      bearerFormat: sandbox_api_key
      description: >-
        Boat bearer token in the form `boat_...`. Service API keys authenticate
        sandbox operations.

````

This documentation is built and hosted on [Mintlify](https://mintlify.com), a developer documentation platform.