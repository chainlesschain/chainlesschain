# Repository Guidelines

## Project Structure & Module Organization

- `desktop-app-vue/`: Electron + Vue desktop client (main/renderer code).
- `backend/`: Spring Boot project service and FastAPI AI service.
- `community-forum/`: Forum backend/frontend.
- `mobile-app-uniapp/`, `android-app/`, `ios-app/`: Mobile clients.
- `signaling-server/`: P2P signaling service.
- `tests/`: Unit, integration, performance, and security tests.
- `docs/`: Architecture, feature, and workflow documentation.

## Build, Test, and Development Commands

- `npm run dev:desktop-vue`: Run the primary desktop app (Electron + Vue).
- `npm run dev:desktop`: Run the legacy desktop app workspace.
- `npm run build:desktop-vue` / `npm run build:desktop`: Production builds.
- `npm run docker:up` / `npm run docker:down`: Start/stop backend services via Docker.
- `npm run setup`: Project setup helper (see `scripts/`).
- `npm run init:db`: Initialize local database.
- `npm run signaling:dev`: Run signaling server in dev mode.

## Coding Style & Naming Conventions

- Formatting: Prettier (`npm run format`) is the source of truth.
- Linting: ESLint (`npm run lint`) with TypeScript + React rules.
- Naming: files `kebab-case`, classes `PascalCase`, variables/functions `camelCase`, constants `UPPER_SNAKE_CASE`.
- JavaScript uses async/await; CommonJS is allowed in some areas.

## Testing Guidelines

- Unit/integration: Jest (`npm run test:jest`) and Vitest coverage (`npm run test:vitest:coverage`).
- E2E: Playwright (`npm run test:e2e`).
- Full suite: `npm run test:all`.
- Coverage targets (from docs): unit 80%+, integration 60%+, E2E on critical flows.
- Naming: `*.test.ts` / `*.spec.ts` and tests under `tests/`.

The primary purpose of the VERIFY01 36+9 campaign is to find reproducible problems and improve ChainlessChain. For each confirmed issue, record the triggering sample and evidence, fix the cause, and rerun the trigger. When infrastructure or a provider blocks a sample, record the failing stage and error.

Use actual task execution to improve the CLI, VS Code extension and JetBrains plugin. Compare what the model received, what the tools actually did, and what the user saw in each affected entry. Inspect successful deliveries too, especially repeated actions, missing feedback and misleading status. Treat scores as observations. Do not optimize for individual answers, add sample-specific product behavior or weaken acceptance to raise a score. Report the reusable product fix and the outcome of replaying the original trigger.

Run a VERIFY01 36+9 campaign only with explicit user authorization for that campaign. Dispatch authorized campaigns manually with `confirm_live=true`. CLI and IDE publication use their configured release gates independently of these optional campaigns.

When a VERIFY01 question is ambiguous or contradicts the frozen public behavior, correct the registered question directly and align any affected checker. Apply the revision to the corresponding first-install sample. Keep prior task text, acceptance receipts and scores reproducible under their original identity.

Fix reproduced CLI and IDE defects in the component that owns the behavior. Replay the triggering input through each affected entry. Record engineering replays alongside the independent native verdict for the original delivery.

For each round, calculate the pass rate from attributable outcomes. Report external interruptions (for example, Maven HTTP 429 while downloading the Kotlin compiler) separately and exclude them from both numerator and denominator. An interrupted attempt uses no candidate correction. Preserve any earlier independently checked result. A comparable replacement task may fill an externally blocked slot. Record the original and replacement sample IDs, platform, native entry, reason and receipts, and count the slot only once. Report pending samples and the actual number scored alongside the rate.

For CLI and IDE tasks, let a demonstrated need use an already authorized capability. If the task needs additional access, request the specific capability through the normal approval flow. For large reads and searches, support paging and continuation within the authorized scope.

For new VERIFY01 36+9 campaigns, use the provider's context limit. Omit the separate diagnostic context-token ceiling, and retain per-request token usage and provider errors in the evidence. Keep historical profiles reproducible.

For new VERIFY01 36+9 campaigns, allow up to three candidate corrections per sample. Each correction requires an attributable failure from independent acceptance of the immediately preceding delivery. Give the same native entry that verified draft and its bound checker feedback, then independently check the corrected delivery. Stop correcting a sample when it passes. Preserve the first-pass score and report each correction round separately. Record and retry infrastructure or provider interruptions independently of the candidate correction.

## npm Release Validation

- Use GitHub Actions OIDC Trusted Publishing for npm releases. This is the established release method; do not switch to npm tokens or local publishing when troubleshooting or retrying a failed release.
- Publish required child npm packages in dependency order before publishing the CLI; publish IDE extensions only after the CLI release is available, then publish mobile and PC clients last. Verify each published package can be fetched and downstream dependency versions are aligned before proceeding to the next stage. Required release order: child npm packages → CLI → VS Code / JetBrains IDE extensions → mobile / PC clients. Do not release a downstream stage before its required upstream releases are verified.
- Update `packages/cli/README.md` when publishing a new CLI npm version: current public version, IDE pairing, installation command, and release limits must match the published package. Update the root READMEs and public documentation in the same release follow-up.
- Treat GitHub Actions as the authoritative npm release gate; local tests are supplementary.
- Before publishing an npm package, verify the exact release commit with the relevant Linux, Windows, and macOS workflow matrix.
- For CLI npm releases, require both `CLI CI` and `CLI Strict Sandbox` on the exact release commit. When macOS hosted capacity is unavailable, the release operator can dispatch both workflows with `defer_macos=true`. All configured Linux and Windows checks must pass. An executed failure or timeout in the selected workflows blocks publication.
- Record the macOS deferral in the npm gate artifact. Ordinary CI runs and other publication workflows require the full matrix.
- The npm gate can reuse immutable GitHub Actions attempts from a tested ancestor when the release commit changes only allowlisted publishing policy files. Verify the exact product tree, package version and hosted job results. Record the release commit, tested commit and every deferred check in the npm gate artifact.

## Commit & Pull Request Guidelines

- Commit style: Conventional Commits with optional scope, e.g.:
  - `feat(rag): add reranker support`
  - `fix(p2p): resolve connection timeout`
  - `docs(readme): update installation guide`
- Typical types: `feat`, `fix`, `docs`, `style`, `refactor`, `test`, `chore`, `perf`.
- Before editing, switch to `main` and fast-forward it from the GitHub remote. Make changes on `main`.
- When a pull request is needed, fill in the GitHub PR template and include the relevant test results.

## Security & Configuration Tips

- Use Docker for backend services when possible (`docker-compose up -d`).
- Keep Node.js `>=22.12.0` and npm `>=10.0.0` as specified in `package.json`.

## Project Management E2E Reference

Historical journey coverage, IPC channels, benchmarks, and runner details are in [the 2026-02-04 test inventory](docs/testing/pm-e2e-history-2026-02-04.md). For the project-management journey, run `npx playwright test tests/e2e/project-management-journey.e2e.test.ts`. Historical readiness labels do not replace current-commit test results.
