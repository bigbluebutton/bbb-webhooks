# CHANGELOG

All notable changes to this project will be documented in this file.

### UNRELEASED

* feat(events): add support for meeting-room-configured
* feat(events): forward roomConfig in meeting-room-configured

### v3.8.0

* feat(events): add support for user-role-changed
* fix(webhooks): log the event representation the hook subscribed to
* build(deps): express@5.3.0
* build(deps): npm audit fix
* build(deps): body-parser@2.4.0 (dev)

### v3.7.0

* feat: handle post_events_[started|ended]
* fix(modules): abort startup when a mandatory module fails to load (opt out with mandatory: false)
* fix(webhooks-api): answer XML for unhandled request errors
* fix(webhooks-api): parse getRaw inside the guarded section of create
* fix(webhooks-api): reject bind failures with the reported cause
* test(webhooks): assert hook state independently of storage order
* build(deps): express@5.2.1 (up from 4.22.2)
* build(deps): assorted bumps and clean npm audit fix
* build(deps): body-parser@2.3.0 (dev)
* build: pin exact dependency versions with save-exact

### v3.6.1

* fix: re-enable test and hadolint workflows
* fix: better specify webhook failure in logs and Prometheus metrics
* build(deps): uuid@14.0.0 (up from v9.0.1)
* build(deps): node-config@3.3.12 (up from 3.3.9)
* build(deps): express@4.22.2 (up from 4.22.1)
* build(deps): luxon@3.7.2 (up from 3.4.4)
* build(deps): pino@10.3.1 (up from 9.14.0)
* build(deps): prom-client@15.1.3 (up from 14.2.0)
* build(deps): redis@4.7.1 (up from 4.6.8)
* build(deps): bump dev dependencies
* build(deps): npm audit fix

### v3.6.0

* feat: add docker matrix build to support arm64
* fix: parse boolean environment variables as booleans, not strings
* refactor: pull ip address, user agent, referer and session token from joinRequestMetadata
* build(deps): js-yaml@4.1.1
* build(deps): sinon@21.0.1
* build(deps): express@4.22.1, body-parser@1.20.4
* build(deps): mocha@11.7.5

### v3.5.0

* feat: emit transcript-updated event
* feat: add ip address, user agent, referer and session token if available in the UserJoined event
* build(deps): pino@9.14.0
* build(deps): pino-pretty@13.1.2

### v3.4.0

* feat: add audio/camera/screenShareBridge to meeting-created
* fix(webhooks): guarantee checksum uniqueness
* fix(webhooks): meetingID not respected for scoped hooks
* fix(webhooks): incorrectly sorted hooks in API responses
* fix: external user ID missing from chat event
* fix: internal/external-meeting-id missing from some events
* test: add regression test for webhook checksum uniqueness
* test: add regression tests for scoped hooks
* build: address npm audit issues
* build: bullmq@v4.18.3

### v3.3.1

* fix: missing userdata in user-joined event (BBB 2.7 and 3.0)
* build: express@4.21.2

### v3.3.0

* feat(metrics): add gauges for meeting and user Redis mappings
* fix(metrics): properly handle Prometheus collection failures
* fix(metrics): handle promises in setCollectorWithGenerator

### v3.2.2

* fix: handle missing checksum in API requests
* fix: cleanup corrupted Redis mappings
* fix: stale meeting mappings due to incorrect inactivity report
* build: express@4.21.0
* build: sinon@19.0.2

### v3.2.1

* fix: catch all HTTPServer errors in the prom module
* fix: app stalling due to borked shutdown procedure
* build: mocha@10.7.0
* build: fast-xml-parser@4.4.1

### v3.2.0

* feat(xapi): add support for Basic auth via meta_secret-lrs-payload
* fix(xapi): LRS credentials wouldn't persist in the database
* fix: remove cache-to from image push to make dockerhub images usable
* build: nodemon@3.1.4
* build: express@4.19.2

### v3.1.0

* feat(events): add guest field to user-joined/user-left

### v3.0.0

#### Changelog since v3.0.0-beta.5

* chore: update github-slug-actions to v4.4.1
* fix: adjust actions triggers for pr (+ opened, reopened)

#### Changelog since v2.6.1

* feat: new xAPI output module with support for multitenancy
    - Implements https://github.com/gaia-x-dases/xapi-virtual-classroom
    - For more information: (README.md)[src/out/xapi/README.md]
* feat(xapi): add suport for meta_xapi-create-end-actor-name
* feat(webhooks): implement includeEvents/excludeEvents
* feat(events): add support for poll events
* feat(events): add support for raise-hand events
* feat(events): add support for emoji events
* feat(events): add user info to screenshare events
* feat(events): add support for audio muted/unmuted events
* feat: support internal_meeting_id != record_id on rap events
* feat: add Prometheus instrumentation
* feat: add JSDoc annotations to most of the codebase
* feat: log to file
* feat: add support for multiple checksum algorithms (SHA1,...,SHA512)
* feat(test): add support for modular test suites
* feat(test): add xAPI test suite
* feat: pipelines with GitHub Actions
* !refactor: application rewritten to use a modular input/processing/ouput system
* !refactor: modernize codebase (ES6 imports, Node.js >= 18 etc.)
* !refactor(webhooks): the webhooks functionality was rewritten into an output module
* !refactor(webhooks): hook IDs are now UUIDs instead of integers
* !refactor: new logging system (using Pino)
* !refactor: migrate node-redis from v3 to v4
* !refactor: new queue system (using Bullmq)
* refactor(test): remove nock as a dependency
* refactor(webhooks): replace request with node-fetch
* refactor: replace sha1 dependency with native code
* refactor: remove unused events
  * `rap-published`, `rap-unpublished`, `rap-deleted`
* !fix(webhooks): remove general getRaw configuration
* fix(events): user-left events are now emitted for trailing users on meeting-ended events
* fix(test): restore remaining out/webhooks tests
* fix: add Redis disconnection handling
* build: add docker-compose and updated Dockerfile examples
* build: set .nvmrc to lts/iron (Node.js 20)

### v3.0.0-beta.5

* feat: pipelines with GitHub Actions

### v3.0.0-beta.4

* fix: use ISO timestamps in production logs
* refactor: remove unused events
  * `rap-published`, `rap-unpublished`, `rap-deleted`
* feat: support internal_meeting_id != record_id on rap events
* !fix(webhooks): remove general getRaw configuration
* fix(test): use redisUrl for node-redis client configuration
* fix(test): pick up mocha configs via new .mocharc.yml file
* build: set .nvmrc to lts/iron (Node.js 20)

### v3.0.0-beta.3

* build: bullmq@4.17.0, bump transitive deps

### v3.0.0-beta.2

* fix(webhooks): re-implement includeEvents/excludeEvents

### v3.0.0-beta.1

* fix(xapi): ensure the correct lrs_endpoint is used
* feat(xapi): add suport for meta_xapi-create-end-actor-name

### v3.0.0-beta.0

* feat(test): add support for modular test suites
* feat(test): add xAPI test suite
* refactor(test): remove nock as a dependency
* fix(test): restore remaining out/webhooks tests
* fix(xapi): set chat message statements timestamp to ISO format
* fix: add Redis disconnection handling

### v3.0.0-alpha.1

* !refactor: application rewritten to use a modular input/processing/ouput system
* !refactor: modernize codebase (ES6 imports, Node.js >= 18 etc.)
* !refactor(webhooks): the webhooks functionality was rewritten into an output module
* !refactor(webhooks): hook IDs are now UUIDs instead of integers
* !refactor: new logging system (using Pino)
* !refactor: migrate node-redis from v3 to v4
* !refactor: new queue system (using Bullmq)
* refactor(webhooks): replace request with node-fetch
* refactor: replace sha1 dependency with native code
* feat: new xAPI output module with support for multitenancy
    - Implements https://github.com/gaia-x-dases/xapi-virtual-classroom
    - For more information: (README.md)[src/out/xapi/README.md]
* feat(events): add support for poll events
* feat(events): add support for raise-hand events
* feat(events): add support for emoji events
* feat(events): add user info to screenshare events
* feat(events): add support for audio muted/unmuted events
* feat: add Prometheus instrumentation
* feat: add JSDoc annotations to most of the codebase
* feat: log to file
* feat: add support for multiple checksum algorithms (SHA1,...,SHA512)
* fix(events): user-left events are now emitted for trailing users on meeting-ended events
* build: add docker-compose and updated Dockerfile examples
