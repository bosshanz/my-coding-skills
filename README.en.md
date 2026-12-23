# Coding Agent Skills

Five optional Skills. Routine development, fixes, testing, code review, and design can proceed directly. No default Skill is required.

[中文](README.md)

## Optional Skills

| Skill | When it helps |
| --- | --- |
| `eng` | Specific engineering decisions involving concurrency, tenant isolation, migrations, or compatibility. |
| `design` | Original visual direction, complex interactions, motion, or design critique. |
| `verify` | Requested business checks, rule protection, journey diagnosis, or final acceptance. |
| `grill-me` | Requested decision interviews. |
| `reflect` | Requested retrospectives or preference maintenance. A retrospective alone stays in the conversation. |

Honor explicit requests and opt-outs. The Codex metadata allows on-demand selection of `eng` and `design` and disables implicit invocation for the other three. Discovery varies by host. Routine development needs no `eng` invocation. A design and implementation request does not automatically load both Skills.

`verify` covers the former `qa` and `acceptance` roles. Diagnosis and acceptance stay read-only. Protecting a specific rule can include adding tests. Acceptance grants no release authority. Follow host rules for persistence. Global memory requires an explicit request. See [preference maintenance](reflect/references/preferences-and-maintenance.md).

## Choosing A Capability

Choose methods based on the task, supported environments, and actual risks. Check a desktop web tool at supported window sizes and design a phone-only page for handheld use. If a shared component changes on both, preserve both experiences. Examples apply only under their stated conditions.

| Job | Example request | Focus |
| --- | --- | --- |
| Improve an existing interaction | `$design Redesign partial failure and retry for bulk publishing; retain the current visual system.` | State, feedback, and recovery before polish; no mandatory new fonts or animation. |
| Assess an engineering decision | `$eng Check reservation idempotency under concurrent requests and timeout retries.` | Applicability, counterexample, correction, and verification; read only relevant references. |
| Check actual behavior | `$verify Diagnose whether a saved draft survives reload. Do not change code.` | Compare visible claims with authoritative persisted state and identify evidence gaps. |
| Challenge a plan | `$grill-me Pressure-test offline editing, one question at a time.` | Inspect facts, follow consequential branches, and converge on decisions and validation. |
| Learn from an outcome | `$reflect Review this fix and keep supported lessons in the repository.` | Distinguish observations, lessons, and hypotheses; reuse repository records under host rules. |
| Record an explicit preference | `$reflect Replace this project's pnpm preference with npm in its AGENTS.md preference section.` | Use the host-permitted mechanism, replace the same-scope entry, and avoid turning project scope into a global preference. |

## Specialist References And Project Documents

[Design examples](design/references/design-direction.md#calibration-examples) illustrate how constraints change decisions. [Engineering references](eng/references/) cover idempotency, tenant isolation, migrations, debugging, and ablation. Run `skills references` for packaged paths. [Verification scenarios](verify/references/scenarios.md) connect claims to evidence.

Follow project documentation conventions. Update affected records when behavior or architecture changes substantially. No fixed directory is required. See [responsibilities](docs/three-layers.md) and [workflow and evaluation](docs/workflow.md).

## Installation

No arguments display help without installing or uninstalling anything. Select a Skill or group explicitly; the default target is `agents`. Installation does not change project rules or memories.

```bash
./install.sh --list
./install.sh design --target agents --dry-run
./install.sh design --target agents
./install.sh verify --target agents
./install.sh grill-me --target agents
```

```bash
npx --package my-coding-skills skills list
npx --package my-coding-skills skills add design --target agents
npx --package my-coding-skills skills references
```

These interfaces describe the current source. Until a release includes this change, older registry packages retain their previous behavior. Use `node bin/skills.mjs` for the local checkout.

| Group | Members |
| --- | --- |
| `ui` | `design` |
| `quality` | `verify` |
| `engineering` | `eng` |
| `meta` | `reflect` |
| `all` | All five Skills, only when explicitly selected |

`grill-me` has no single-skill group alias; install it directly by name or via `all`. Targets: `agents` (default, `~/.agents/skills`), `codex` (`${CODEX_HOME:-$HOME/.codex}/skills`; avoid combining with `agents`), `claude` (`~/.claude/skills`), `antigravity` (`~/.gemini/config/skills`, shared by Antigravity App, IDE, and CLI), `antigravity-cli` (`~/.gemini/antigravity-cli/skills`, CLI-only; avoid combining with `antigravity`), `opencode`, and `all`. On install, `all` writes to `agents`, `claude`, `antigravity`, and `opencode` (avoiding duplicate discovery in Codex and Antigravity CLI); on uninstall, `all` also cleans up `antigravity-cli`. `--dest DIR` selects one custom directory and cannot be combined with an explicit `--target all`. `--force` replaces an existing same-name Skill.

### Install Or Remove Only What You Need

Use project rules alone or install individual Skills. Pick one location per host and avoid duplicating a plugin. Skip `grill-me` if Antigravity already supplies the command.

| Host | Suggested location | Separate global rules |
| --- | --- | --- |
| Claude Code | `~/.claude/skills/` | `~/.claude/CLAUDE.md` |
| Antigravity | `~/.gemini/config/skills/` | `~/.gemini/AGENTS.md` |
| Codex | `~/.agents/skills/` | `~/.codex/AGENTS.md` |

To remove only the current five Skills, list them by name. `uninstall.sh all` also covers retired entries. Preview using the original target.

```bash
./uninstall.sh design eng verify grill-me reflect --target agents --dry-run
```

The global rules template remains a separate opt-in supporting `--target codex` (default, `${CODEX_HOME:-$HOME/.codex}/AGENTS.md`), `antigravity` (`~/.gemini/AGENTS.md`), `claude` (`~/.claude/CLAUDE.md`), or `all` (validates and syncs all three together):

```bash
./install.sh --global-rules --target all --dry-run
./install.sh --global-rules --target all
```

This requires Node.js 18+. The installer writes plain Markdown, removes legacy markers on upgrade, preserves surrounding notes and backs up files before changes. It leaves matching text untouched and updates unmarked rules only when they match a known previous template in full. With `--target all`, it checks every destination before writing and stops on unrecognized rules with the same headings, conflicting copies or a nonempty `AGENTS.override.md`. In this mode `--dest` selects one rules directory and cannot be combined with `--target all`. Adopt only relevant guidance. Keep project commands and constraints in the project's own instructions.

## Migration

`dev`, `clarify`, `qa`, `acceptance`, and installation groups `workflow` / `planning` are retired. `external-cli`, its former aliases `kimi-code`, `claude-code`, `codex-cli`, `opencode`, `grok-build-cli`, and the `adapters` / `delegation` groups are removed; the installer rejects these names and does not silently delete leftover directories. Old installed entries remain discoverable until explicitly removed.

Preview removal at the original installation target, preserve any local modifications, then select the replacement capability:

```bash
./uninstall.sh dev clarify qa acceptance --target agents --dry-run
./uninstall.sh dev clarify qa acceptance --target agents
./uninstall.sh adapters --target agents
./install.sh verify --target agents
```

Use the original `codex`, `claude`, or other target if applicable. Uninstall still accepts legacy names and groups. Uninstalling `quality` includes `verify`, `qa`, and `acceptance`; uninstalling `adapters` removes the deleted `external-cli` and leftover adapter directories; uninstalling `all` includes current and retired entries. No-argument uninstall only displays help.

Useful `dev` references now load through optional `eng`. `superpowers-lite.md` became `debugging.md`; module and architecture material from `design-and-research.md` remains in `architecture-decisions.md`. Repeated workflow, reference-routing, and generic documentation guidance were removed. Git history retains the original files.

## Scope And Evidence

When upgrading, check project instructions for legacy requirements to load `eng` on every task. Installers leave those instructions alone. Skills do not chain automatically or extend authorization.

```bash
npm test
npm run doctor
npm run check:cli
git diff --check
```

Static tests cover catalog and reference integrity, fixture loading, evaluator regression, and installer safety. `doctor` checks resources. See [workflow and evaluation](docs/workflow.md) for proxy routing, response checks, host self-reports, and real execution.

In the source checkout, `npm run eval:compare -- --prepare 2` prepares two randomized rounds with all four combinations of `eng` and `design`. Add `--against <baseline-directory>` to cross the old and new versions of both skills. Agent execution is separate. See the [procedure](docs/workflow.md#四组真实任务对照), [first pilot](evals/results/studio-2026-12-12.md) and [version comparison](evals/results/studio-versions-2026-12-12.md).

Reports in `evals/results/` describe the versions they ran against. Static checks do not prove model behavior or quality after simplification. Establishing benefit requires comparable with/without runs on the same model, tasks, and environment; external model use still needs authorization.

## Repository Structure

```text
design/
  SKILL.md
  agents/
    openai.yaml
  references/
    animation.md
    design-direction.md
    interaction.md
verify/
  SKILL.md
  agents/
    openai.yaml
  references/
    scenarios.md
eng/
  SKILL.md
  agents/
    openai.yaml
  references/
    ablation.md
    architecture-decisions.md
    code-review.md
    software-architecture.md
    software-quality.md
    database-engineering.md
    debugging.md
grill-me/
  SKILL.md
  agents/
    openai.yaml
reflect/
  SKILL.md
  agents/
    openai.yaml
  references/
    preferences-and-maintenance.md
templates/
  AGENTS.md
install.sh
uninstall.sh
bin/
  skills.mjs
docs/
  workflow.md
  three-layers.md
```

## Marketplace Release Maintenance

This repository is the source of truth. [Andy's Agent Marketplace](https://github.com/bosshanz/andy-agent-marketplace) distributes a pinned generated package; do not edit its bundled Skill copies directly.

An owner-requested release includes source and marketplace publication unless explicitly excluded. Ordinary edits or source-only commit/push requests are not releases. For release: update the source package version and lockfile, run required checks, commit and push the tested source, then sync only that full SHA.

Locate the marketplace checkout by its remote, preserve unrelated edits in both repositories, and run there:

```bash
python3 scripts/sync_coding_skills.py /path/to/my-coding-skills FULL_COMMIT_SHA
python3 scripts/verify.py
git diff --check
```

Resolve manually edited generated content instead of forcing a sync. Update marketplace version notes, stage only release files, commit and push, and check CI. Report the source SHA, marketplace SHA, and verification separately. Marketplace publication does not update standalone installations or authorize global plugin installation. Details: [维护与市场同步](README.md#维护与市场同步).

## License

This repository is licensed under [MIT](LICENSE).
