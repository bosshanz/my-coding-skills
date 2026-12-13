# my-coding-skills

These rules govern this repository. `CLAUDE.md` loads this file. The optional global template lives in `templates/AGENTS.md`. Installing a Skill installs neither set of rules.

## Scope

- Follow the host's instruction hierarchy and honor the user's current scope. Reuse valid authorization. Review alone permits no edits. Editing the library does not authorize installation, publishing, production changes or external messages.
- Honor requests to work without Skills. Pure analysis proceeds directly. Use `eng` for development without imposing a fixed workflow. Skills do not chain. Use `design` for UI decisions, `verify` for requested business checks or acceptance, `grill-me` for requested interviews and `reflect` for repository-local learning. See `docs/workflow.md` for boundaries.
- Work in the current agent by default. Where authorized, delegate bounded, non-overlapping work to native subagents for isolation, substantial independent work, clear parallel benefit or an explicit request. Keep one level unless asked otherwise. The lead owns decisions, integration and verification.

## Library changes

- Keep each `*/SKILL.md` self-contained. Target ≤ 45 lines per Skill and ≤ 20 for the global template. Merge or replace rules before adding more. Put occasional procedures and examples in the owning Skill's `references/`. When models change, use baseline comparisons before pruning guidance. See `eng/references/ablation.md`.
- Keep the catalog, installation and migration docs aligned. Reject `external-cli` and its old aliases on install. Retain uninstall support.
- Inspect `git status --short` and preserve unrelated changes. Run `npm test`, `npm run doctor` and `git diff --check`. Include `git diff --cached --check` for staged changes. For catalog or CLI changes (`bin/skills.mjs`), also run `npm run check:cli`.
- Match other checks to the risk. See `docs/workflow.md` for evaluation coverage. Static checks and fixture loading cannot establish model behavior. Preserve historical results in context. External models and agents require applicable authorization.
- Report the result, evidence and material gaps in concise Chinese. Missing required checks cannot pass. Optional gaps alone do not block delivery.

## Marketplace releases

- When the owner requests a release or publication, include both source and marketplace unless explicitly excluded. Ordinary edits, commits, pushes and local installs do not trigger a release.
- For releases, follow `README.md` under 维护与市场同步. Update the source version. Locate the marketplace by its Git remote and clone if absent. Sync only from the tested, pushed source SHA. Resolve manual edits to generated files before syncing. Verify, commit and push the marketplace update. Report both SHAs and verification results separately. Local installation requires its own authorization.

## Confirmed preferences

Record only explicitly authorized project preferences with their scope and source. Follow host persistence rules. A task correction creates no standing policy. Global memory requires an explicit user request.
