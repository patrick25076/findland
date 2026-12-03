> ## Documentation Index
> Fetch the complete documentation index at: https://docs.boat.dev/llms.txt
> Use this file to discover all available pages before exploring further.

# List sandboxes

> Your sandboxes. In an organization's scope (the active wallet, `org`, or `X-Boat-Org`) the list also holds every sandbox that organization pays for, whoever created it; `createdBy` and `access` say whose it is and what you may do with it. An unknown query parameter is refused with `400 invalid_query`, which names it.



## OpenAPI

````yaml openapi/boat-v1.yaml GET /sandboxes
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
  /sandboxes:
    get:
      tags:
        - Boat
      summary: List sandboxes
      description: >-
        Your sandboxes. In an organization's scope (the active wallet, `org`, or
        `X-Boat-Org`) the list also holds every sandbox that organization pays
        for, whoever created it; `createdBy` and `access` say whose it is and
        what you may do with it. An unknown query parameter is refused with `400
        invalid_query`, which names it.
      operationId: sandboxes
      parameters:
        - $ref: '#/components/parameters/OrgId'
        - $ref: '#/components/parameters/OrgHeader'
        - $ref: '#/components/parameters/Limit'
        - $ref: '#/components/parameters/Cursor'
        - $ref: '#/components/parameters/Sort'
        - name: state
          in: query
          schema:
            type: string
          description: >-
            Comma-separated sandbox state filter, for example
            `ready,idle,running`.
        - name: name
          in: query
          schema:
            type: string
          description: Keep the sandboxes with exactly this name.
        - name: namePrefix
          in: query
          schema:
            type: string
          description: >-
            Keep sandboxes whose name starts with this text, for example
            `myapp-`. The match is literal.
        - name: stoppedBefore
          in: query
          schema:
            type: string
            format: date-time
          description: >-
            Keep stopped sandboxes that stopped before this ISO 8601 time. Every
            stop counts, auto-stops too.
        - name: dataExpired
          in: query
          schema:
            type: boolean
          description: >-
            `true` keeps sandboxes whose data retention deleted (`dataExpiredAt`
            is set). `false` keeps the others.
        - name: label
          in: query
          style: form
          explode: true
          schema:
            type: array
            items:
              type: string
          description: >-
            `key=value`. Repeat it to require several labels, for example
            `label=session%3Dabc&label=env%3Dprod`.
        - name: include
          in: query
          schema:
            type: string
            examples:
              - cost
              - cost,deletedCost
          description: >-
            Comma-separated. `cost` adds each sandbox's `cost` this calendar
            month (UTC), at list price. `deletedCost` adds wallet-wide machine
            time of deleted sandboxes this list would show (not for API keys
            limited to some sandboxes).
      responses:
        '200':
          description: Sandboxes owned by the authenticated Boat user.
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/SandboxListResponse'
              examples:
                sandboxes:
                  value:
                    ok: true
                    type: sandbox.list
                    sandboxes:
                      - id: bx_23456789
                        name: Sandbox 2026-05-31 12:00
                        state: idle
                        url: https://machine.on.boat.dev
                        ip: 203.0.113.10
                        createdAt: '2026-05-31T12:00:00Z'
                        updatedAt: '2026-05-31T12:05:00Z'
                        archiveAfter: '2026-05-31T13:00:00Z'
                        desktopAvailable: true
                        desktopUrl: https://desktop.example/stream.html?token=redacted
                        snapshotAvailable: false
                        snapshotCompletedAt: null
        '400':
          $ref: '#/components/responses/BadRequest'
        '401':
          $ref: '#/components/responses/Unauthorized'
components:
  parameters:
    OrgId:
      name: org
      in: query
      required: false
      schema:
        type: string
      description: >-
        Billing wallet for this request: an organization you belong to, by id
        (`team_…`) or by name as `GET /orgs` lists it (case-insensitive), or
        `personal`. Omitted, the account's active wallet applies (`PATCH
        /orgs/active`; personal until set). Two organizations sharing the name
        answer `409 ambiguous_org` and need the id. Sandboxes and snapshots stay
        creator-private. On `/environments` routes, only this query parameter
        selects the organization's shared environments; the `X-Boat-Org` header
        and the active wallet do not apply there. Members read them, owners and
        admins change them.
    OrgHeader:
      name: X-Boat-Org
      in: header
      required: false
      schema:
        type: string
      description: Same as the `org` query parameter. Query wins when both are set.
    Limit:
      name: limit
      in: query
      schema:
        type: integer
        minimum: 1
        maximum: 200
        default: 100
      description: Maximum items to return.
    Cursor:
      name: cursor
      in: query
      schema:
        type:
          - string
          - 'null'
      description: Opaque pagination cursor returned as `pageInfo.nextCursor`.
    Sort:
      name: sort
      in: query
      schema:
        type: string
        enum:
          - asc
          - desc
        default: desc
      description: Sort direction for cursor pagination.
  schemas:
    SandboxListResponse:
      allOf:
        - $ref: '#/components/schemas/SuccessBase'
        - type: object
          required:
            - sandboxes
          properties:
            type:
              type: string
              const: sandbox.list
            sandboxes:
              type: array
              items:
                $ref: '#/components/schemas/Sandbox'
            pageInfo:
              $ref: '#/components/schemas/PageInfo'
            deletedCost:
              type: object
              description: >-
                Only with `include=deletedCost`, and not for an API key limited
                to some sandboxes. Machine time this calendar month (UTC) of
                deleted sandboxes this list would otherwise show. They are not
                in the list, but their time was billed. Add it to the sandboxes'
                `cost` to get the full total.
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
    PageInfo:
      type: object
      required:
        - nextCursor
        - hasMore
        - limit
      properties:
        nextCursor:
          type:
            - string
            - 'null'
        hasMore:
          type: boolean
        limit:
          type: integer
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
  responses:
    BadRequest:
      description: Invalid request body or parameters.
      content:
        application/json:
          schema:
            $ref: '#/components/schemas/ErrorEnvelope'
          examples:
            invalid:
              value:
                ok: false
                type: sandbox.error
                status: 400
                code: invalid_json
                message: Request body must be valid JSON.
                error:
                  code: invalid_json
                  message: Request body must be valid JSON.
                  status: 400
                requestId: req_01HX...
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