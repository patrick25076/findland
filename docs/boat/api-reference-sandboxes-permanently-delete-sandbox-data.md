> ## Documentation Index
> Fetch the complete documentation index at: https://docs.boat.dev/llms.txt
> Use this file to discover all available pages before exploring further.

# Delete sandbox

> Confirm and accept irreversible background deletion of a sandbox.



## OpenAPI

````yaml openapi/boat-v1.yaml DELETE /sandboxes/{sandboxId}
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
  /sandboxes/{sandboxId}:
    parameters:
      - $ref: '#/components/parameters/SandboxId'
    delete:
      tags:
        - Boat
      summary: Permanently delete sandbox data
      description: >-
        Accept irreversible background deletion of the sandbox machine,
        snapshots, and content-bearing records. This is not archive: the sandbox
        cannot be resumed. Saved snapshots and other shared artifacts remain
        independent. Poll the returned operation until `completed`.
      operationId: deleteSandbox
      parameters:
        - $ref: '#/components/parameters/ConfirmDelete'
      responses:
        '202':
          description: Deletion confirmed and accepted for background processing.
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/DeletionOperationResponse'
        '401':
          $ref: '#/components/responses/Unauthorized'
        '403':
          $ref: '#/components/responses/Forbidden'
        '404':
          $ref: '#/components/responses/NotFound'
        '409':
          $ref: '#/components/responses/Conflict'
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
    ConfirmDelete:
      name: X-Ascii-Confirm-Delete
      in: header
      required: true
      schema:
        type: string
      description: >-
        Must exactly equal the target `sandboxId` or `snapshotId`. A missing or
        mismatched value returns `409` without accepting deletion.
  schemas:
    DeletionOperationResponse:
      allOf:
        - $ref: '#/components/schemas/SuccessBase'
        - type: object
          required:
            - operation
          properties:
            type:
              type: string
              enum:
                - deletion.operation
                - sandbox.deleting
                - snapshot.deleting
            operation:
              $ref: '#/components/schemas/DeletionOperation'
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
    DeletionOperation:
      type: object
      required:
        - id
        - kind
        - targetId
        - reason
        - status
        - attemptCount
        - requestedAt
        - completedAt
      properties:
        id:
          type: string
          pattern: ^bdop_[a-f0-9]{32}$
        kind:
          type: string
          enum:
            - sandbox
            - snapshot
        targetId:
          type: string
        reason:
          type: string
          enum:
            - explicit
            - zdr
            - account
        status:
          type: string
          enum:
            - pending
            - processing
            - blocked
            - completed
        stage:
          type: string
          enum:
            - removing
            - waiting_for_uploads
            - retrying
            - completed
          description: >-
            What the background purge is doing. The target is already gone from
            every list, restore and fork once the operation exists.
            `waiting_for_uploads`: stored data is erased once the last upload
            URL issued for it expires (`expectedBy`). `retrying`: a transient
            fault, retried automatically. `completed`: a newer snapshot, a fork
            or a saved snapshot made from it keeps the data it reads, until that
            is deleted too.
        expectedBy:
          type:
            - string
            - 'null'
          format: date-time
          description: When `waiting_for_uploads` ends.
        attemptCount:
          type: integer
          minimum: 0
        requestedAt:
          type: string
          format: date-time
        completedAt:
          type:
            - string
            - 'null'
          format: date-time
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
    Forbidden:
      description: >-
        Authenticated token is not allowed to perform this action.
        `sandbox_bound` on any route means that the call comes from inside a
        sandbox that started with a network policy, with a credential that is
        not its own. `inbound_closed` means that the sandbox accepts connections
        from boat only (`network.inbound` is `boat-only`), so the route cannot
        open a way in: SSH keys, port forwards, the desktop and the browser
        stream. On the host and rotate routes it means that the caller is inside
        a sandbox: the key that lives in a sandbox, or a request that a sandbox
        with a network policy sent. Publish from outside the sandbox.
        `inbound_not_allowed` on the SSH key route means that
        `network.inboundAllow` has entries and none covers the caller's address.
        The route answers it only when the list also holds no entry of the other
        IP version. `error.details.address` is that address. Add it with
        `inboundAllowAdd`.
      content:
        application/json:
          schema:
            $ref: '#/components/schemas/ErrorEnvelope'
          examples:
            inboundNotAllowed:
              value:
                ok: false
                type: sandbox.error
                status: 403
                code: inbound_not_allowed
                message: >-
                  This sandbox accepts direct connections only from the
                  addresses in its inbound list, and yours (192.0.43.8) is not
                  in it. Add it: boat network set bx_f7k2q9hd --add-allow-from
                  192.0.43.8
                error:
                  code: inbound_not_allowed
                  message: >-
                    This sandbox accepts direct connections only from the
                    addresses in its inbound list, and yours (192.0.43.8) is not
                    in it. Add it: boat network set bx_f7k2q9hd --add-allow-from
                    192.0.43.8
                  status: 403
                  details:
                    error: inbound_not_allowed
                    address: 192.0.43.8
                requestId: req_01HX...
            sandboxBound:
              value:
                ok: false
                type: sandbox.error
                status: 403
                code: sandbox_bound
                message: >-
                  This sandbox reaches the API only as itself: use the
                  credentials Boat put in it.
                error:
                  code: sandbox_bound
                  message: >-
                    This sandbox reaches the API only as itself: use the
                    credentials Boat put in it.
                  status: 403
                requestId: req_01HX...
            forbidden:
              value:
                ok: false
                type: sandbox.error
                status: 403
                code: forbidden
                message: Forbidden
                error:
                  code: forbidden
                  message: Forbidden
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