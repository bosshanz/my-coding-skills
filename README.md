# Coding Agent Skills

五个 Skill 都可按需选用。日常开发、修复、测试、代码审查和设计可以直接完成。

[English](README.en.md)

## 可选能力

| Skill | 何时有用 |
| --- | --- |
| `eng` | 并发幂等、租户隔离、数据库迁移或兼容取舍等具体工程难题。 |
| `design` | 原创视觉探索、复杂交互、动效或设计评审。 |
| `verify` | 用户要求检查或保护业务规则、诊断旅程或做最终验收。 |
| `grill-me` | 用户希望通过逐步追问挑战方案。 |
| `reflect` | 用户要求复盘、记录经验或维护偏好。只复盘不保存。 |

用户点名时使用相应能力。Codex 配置允许模型按需选用 `eng`、`design`，其余三个关闭隐式调用。不同宿主的发现方式可能不同。普通实现无需加载 `eng`，设计并实现也无需自动叠加两个 Skill。用户要求不用时直接工作。

`verify` 承接原 `qa` 和 `acceptance`。诊断与验收保持只读，保护指定规则时可补测试。验收不授权发布。复盘和记录遵守宿主规则，全局记忆需要明确请求。详见[偏好维护](reflect/references/preferences-and-maintenance.md)。

## 怎样使用这五个能力

从用户目标、已有支持范围和实际风险选择做法。参考中的方法和案例只在条件匹配时采用。桌面 Web 工具按支持的窗口尺寸检查，手机专用页面围绕手持操作设计。若改动涉及两端共用的组件，就要保护两端已有行为。

| 你要完成的事 | 示例请求 | 重点 |
| --- | --- | --- |
| 改善已有产品的交互 | `$design 重新设计批量发布的部分失败和重试，沿用现有视觉系统。` | 先处理状态、反馈和恢复；不强制换字体、加动效或追求新奇。 |
| 判断工程方案 | `$eng 检查库存预留在并发请求和超时重试下的幂等方案。` | 对照适用条件、错误做法、改法与验证方法，只读相关参考。 |
| 检查实际行为 | `$verify 只诊断草稿在保存后刷新是否丢失，不修改代码。` | 将界面声称的结果与真实持久化状态对应；缺少证据就说明边界。 |
| 挑战方案 | `$grill-me 帮我逐步推敲离线编辑方案，一次问一个问题。` | 先查现有事实，再沿关键分支追问，收敛为决策、边界和最小验证。 |
| 复盘并积累经验 | `$reflect 复盘这次修复，将有证据的经验留在仓库。` | 区分事实、经验和假设，复用仓库日志并遵从宿主写入规则。 |
| 记录明确偏好 | `$reflect 将本项目的包管理器偏好从 pnpm 改为 npm，更新项目 AGENTS.md 的偏好段。` | 在宿主允许的机制内更新同作用域旧条目，不重复记录、不扩展成全局偏好。 |

## 专项参考与项目文档

[设计案例](design/references/design-direction.md#calibration-examples)展示内容和约束如何改变选择。[工程参考](eng/references/)包含幂等、租户隔离、迁移、调试和消融，`skills references` 列出打包路径。[验证场景](verify/references/scenarios.md)说明证据能支持哪些结论。

文档跟随项目约定。行为或架构实质变化时更新受影响的已有记录，不为使用 Skill 建立固定目录。见[职责说明](docs/three-layers.md)与[工作流程和评估](docs/workflow.md)。

## 安装与查看

无参数仅显示帮助，不安装到任何位置。`all` 也需要显式选择，默认目标为 `agents`。安装 Skill 不会更新项目规则或全局记忆。

```bash
./install.sh --list
./install.sh design --target agents --dry-run
./install.sh design --target agents
./install.sh verify --target agents
./install.sh grill-me --target agents
```

npm CLI 使用相同目录和分组：

```bash
npx --package my-coding-skills skills list
npx --package my-coding-skills skills add design --target agents
npx --package my-coding-skills skills references
```

这些是当前源码提供的接口；在包含本次变更的版本发布前，npm registry 中的旧包仍保持原来的接口与行为。本地可以使用 `node bin/skills.mjs`。

| 分组 | 内容 |
| --- | --- |
| `ui` | `design` |
| `quality` | `verify` |
| `engineering` | `eng` |
| `meta` | `reflect` |
| `all` | 全部 5 个 Skill，显式选择才安装 |

`grill-me` 不设单成员分组别名，按名称直接安装或通过 `all` 安装。目标支持 `agents`（默认的 `~/.agents/skills`）、`codex`（`${CODEX_HOME:-$HOME/.codex}/skills`，勿与 `agents` 同时装同名 Skill）、`claude`（`~/.claude/skills`）、`antigravity`（`~/.gemini/config/skills`，Antigravity App / IDE / CLI 共享）、`antigravity-cli`（`~/.gemini/antigravity-cli/skills`，仅 CLI 覆盖用，勿与 `antigravity` 同装）、`opencode` 和 `all`。安装时 `all` 写入 agents、claude、antigravity、opencode 四处（避免 Codex 与 Antigravity CLI 重复加载）；卸载时 `all` 额外清理 `antigravity-cli` 历史副本。`--dest DIR` 指定一个自定义目录，不能与显式 `--target all` 同用；`--force` 替换已存在的同名 Skill。

### 按需安装与卸载

可以只用项目规则，也可以只装需要的能力。每个宿主选一个位置，避免和同名插件重复。Antigravity 已有原生 `/grill-me` 时可跳过同名 Skill。

| 宿主 | 建议安装位置 | 独立的全局规则 |
| --- | --- | --- |
| Claude Code | `~/.claude/skills/` | `~/.claude/CLAUDE.md` |
| Antigravity | `~/.gemini/config/skills/` | `~/.gemini/AGENTS.md` |
| Codex | `~/.agents/skills/` | `~/.codex/AGENTS.md` |

只卸载当前五个 Skill 时逐个列名。`uninstall.sh all` 还包含历史目录。以下示例仅预览，其他宿主替换为原安装目标。

```bash
./uninstall.sh design eng verify grill-me reflect --target agents --dry-run
```

通用规则模板保留为独立选项，不随 Skill 安装，支持 `--target codex`（默认，写 `${CODEX_HOME:-$HOME/.codex}/AGENTS.md`）、`antigravity`（写 `~/.gemini/AGENTS.md`）、`claude`（写 `~/.claude/CLAUDE.md`）或 `all`（一次性校验并同步上述三处）：

```bash
./install.sh --global-rules --target all --dry-run
./install.sh --global-rules --target all
```

此选项需要 Node.js 18+。安装器直接写入 Markdown 正文，升级时自动移除旧版首尾标记，保留规则前后的个人内容。无标记的正文与当前模板一致时跳过写入，完整匹配已知旧版时才自动更新。修改前会备份原文件。`--target all` 先检查所有目标，遇到无法识别的同名规则、冲突副本或非空 `AGENTS.override.md` 时全部不写。`--dest` 在此模式下指定单个规则目录（不能与 `--target all` 同用）。只采用适合自己的约定，项目命令和特定约束仍放在项目已有说明中。

## 从旧目录迁移

`dev`、`clarify`、`qa`、`acceptance` 及安装分组 `workflow`、`planning` 已退役。`external-cli` 及其旧别名 `kimi-code`、`claude-code`、`codex-cli`、`opencode`、`grok-build-cli` 和分组 `adapters`、`delegation` 已移除，安装器会拒绝这些名称，也不静默删除旧目录。已有安装需要显式清理，否则旧入口仍可能被宿主发现。

在原先的安装目标预览并清理本库的旧目录，再按需安装新能力：

```bash
./uninstall.sh dev clarify qa acceptance --target agents --dry-run
./uninstall.sh dev clarify qa acceptance --target agents
./uninstall.sh adapters --target agents
./install.sh verify --target agents
```

若原来安装到 `codex`、`claude` 等目标，应指定对应目标；有本地修改时先保留。卸载器仍接受旧名称、`workflow`、`planning`，便于移除历史安装。卸载 `quality` 会包含 `verify` 及旧 `qa`、`acceptance`；卸载 `adapters` 会移除已删除的 `external-cli` 及旧适配器目录；卸载 `all` 会包含当前和退役目录。无参数卸载也只显示帮助。

原 `dev` 的参考资料现由可选的 `eng` 加载；原 `superpowers-lite.md` 改名 `debugging.md`，`design-and-research.md` 的模块与架构内容保留在 `architecture-decisions.md`。重复的开发流程、资料路由和通用文档写作入口已移除，旧内容可从 Git 历史恢复。

升级时检查项目指令中是否仍要求每次开发加载 `eng`。安装器不会改写这些要求。Skill 不自动串联，也不扩大原有授权。

## 验证与限制

```bash
npm test
npm run doctor
npm run check:cli
git diff --check
```

`npm test` 检查目录与引用、fixture 加载、校验器回归、安装和卸载安全。`doctor` 检查资源完整性。

在源码仓库用 `npm run eval:compare -- --prepare 2` 创建两轮[四组对照](docs/workflow.md#四组真实任务对照)。默认比较有无 `eng` 和 `design`，追加 `--against <旧版目录>` 可交叉比较两个 Skill 的新旧版本。命令只准备作业。见[首次对照](evals/results/studio-2026-12-12.md)和[新旧版实测](evals/results/studio-versions-2026-12-12.md)。

路由代理、文本回答、宿主自报和真实执行是不同证据，详见 [工作流程与评估](docs/workflow.md)。`evals/results/` 中的历史报告只代表当时的版本。静态检查通过不证明删减后质量相当或更好，也不证明真实宿主的触发行为。需要证明增益时，使用相同模型、任务和环境的有无对照，单独记录结果；外部模型调用仍需相应授权。

## 目录结构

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

## 维护与市场同步

本仓库是 My Coding Skills 的唯一编辑来源；[Andy’s Agent Marketplace](https://github.com/bosshanz/andy-agent-marketplace) 负责分发固定版本。市场里的 `plugins/my-coding-skills/skills/` 是生成副本，不直接修改。当前采用明确的发布动作，不自动跟随本仓库的每次提交。

仓库所有者要求“发布 My Coding Skills”时，默认包含两个仓库的发布：源仓库测试、提交和推送，以及市场同步、验证、提交和推送；明确要求只处理源仓库时遵从该范围。普通修改或仅提交/推送源仓库，不隐含发布到市场。

1. 在本仓库修改 Skill，正式发布时更新 `package.json` 和相应 lockfile 的版本。运行 `npm test`、`npm run doctor` 和 `git diff --check`；catalog 或安装 CLI（`bin/skills.mjs`）变更还需 `npm run check:cli`。检查差异后提交并推送，记录 `git rev-parse HEAD` 返回的完整 SHA。
2. 找到 remote 为 `https://github.com/bosshanz/andy-agent-marketplace.git`（或对应 SSH URL）的市场工作副本；没有时克隆该仓库。检查两个仓库的工作区并保留无关修改。进入市场根目录，用已发布的完整 SHA 同步：

   ```sh
   python3 scripts/sync_coding_skills.py /path/to/my-coding-skills FULL_COMMIT_SHA
   python3 scripts/verify.py
   git diff --check
   ```

3. 同步脚本读取指定提交中的 Skill 和资源，更新插件版本、`sources.lock.json` 中的 SHA 与文件摘要。未提交的内容不会同步；检测到市场生成文件被手动修改时会拒绝覆盖。出现冲突先处理来源，不能强行覆盖。
4. 更新市场 README 和 `catalog/my-coding-skills.md` 的版本说明，复核同步差异并对变更能力做相称验证。仅暂存本次发布文件，提交、推送市场并检查 CI。交付时分别报告源仓库 SHA、市场 SHA 和验证范围；静态检查不等于模型行为验证。
5. 使用端按安装方式更新：Git 来源先刷新市场，再安装更新后的插件；本地来源使用同步后的本地市场重新安装。安装后新建任务。独立 Skill 安装仍使用本仓库原有安装流程，市场同步不会更新它；同一套 Skill 尽量只保留一种安装方式。

可以直接向维护 Agent 提出：“把 my-coding-skills 最新已提交版本同步到市场，验证后提交并推送。”仅修改文档或 Skill 时，不需要为了这条维护约定立即发布。

## 许可证

本仓库使用 [MIT License](LICENSE)。
