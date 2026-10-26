# fairy-suite — Fairy 视觉主题的 DSH 插件包

把这套「改界面」的东西从**手工塞文件 + 文本补丁**改成了 **4 个标准 DSH 插件 bundle**，
用 DSH 自己的 `plugin_manager install_bundle` 安装，登记在 desktop profile 的
`package.json`（`dsh.profile.bundles` + `link:` 依赖）里。

这样 DSH 升级后：

- profile 被 pnpm 重装/迁移时，这 4 个包会**按 `link:` 依赖自动装回来**，不会像以前那样
  因为"手工放进去的目录不在 package.json 里"而凭空消失；
- 客户端 bundle 里换成了**运行时自适应兼容层**，DSH 改 API 时是**功能降级**（页面照常启动），
  不再是 `renderer boot failed` → 安全模式；
- 出问题跑一条 `node build/verify.mjs` 就知道是构建坏了、profile 没接上、还是运行时变了。

## 目录

| 路径 | 作用 |
| --- | --- |
| `packages/dsh-fairy-visual/` | 主视觉（HDD 深色主题 / mascot 舞台 / 转场 / 输入卡座）+ `fairy-visual` 设置命名空间 |
| `packages/dsh-fairy-identity/` | `fairy-identity` 设置命名空间（助手名/模式） |
| `packages/dsh-balance-meter/` | 侧边栏底部余额卡（余额/电量/电费/时段），宿主端 `GET /balance-meter` |
| `packages/dsh-model-balance/` | 模型选择器里每行渠道额度，宿主端 `GET/POST /model-balance` |
| `build/compat-client.mjs` | 从 pristine 上游 bundle 生成 visual 客户端产物（注入兼容层，幂等） |
| `build/patch-balance.mjs` | 从 staged pristine 生成 balance 客户端产物（电量/电费/时段 4 行） |
| `build/verify.mjs` | 体检：产物标记 / 包清单 / profile 接线 / 运行时版本基线 |
| `build/post-restart-check.mjs` | 重启后体检：读宿主+渲染器日志，判断是否健康 / 是否降级 |
| `../backup/20261019-port/fairy-visual-client.js` | visual 客户端 pristine 源（上游原始产物，**不要改**） |
| `../staged-plugins/dsh-balance-meter/lib/client.js` | balance 客户端 pristine 源 |

## 每次 DSH Desktop 更新后（标准流程）

```powershell
# 1) 体检（先看是不是真的变了）
node D:\runningfile\Fairy-Deploy\fairy-suite\build\verify.mjs

# 2) 如果只是版本号变了 / 产物要重建：重建 + 体检
node D:\runningfile\Fairy-Deploy\fairy-suite\build\verify.mjs --build

# 3) 重启 DSH Desktop（关窗 + 托盘退出，或 Fairy-Deploy\restart-port.ps1）

# 4) 重启后自检（读日志判断是否健康；无异常时顺手记下新版本基线）
node D:\runningfile\Fairy-Deploy\fairy-suite\build\post-restart-check.mjs --record
```

`verify.mjs` 报 `runtime/* WARN` = DSH 版本或 harness 版本变了 → 说明这次是真升级，
重点看第 4 步日志里有没有 `duplicate loader entry id` / `failed to import` / `renderer boot failed`。

## 兼容层怎么工作（`build/compat-client.mjs`）

上游 Fairy 客户端产物是给 DSH 0.1.x 写的，`ctx.settingsScope` 在 0.2.x 已被删除。
以前的 `Fairy-Deploy/patch-client3.js` 把 `ctx.remote.settings` **写死**进产物，运行时一变就得
重新改锚点。现在产物里注入的是一个探测式兼容层：

| 能力 | 探测顺序 | 全失败时 |
| --- | --- | --- |
| 设置读写 | `ctx.settingsScope.bind` → `ctx.remote.settings`（认 `{ok,value}` 信封） → 内存空壳 | 用默认值渲染，功能降级 |
| 当前会话 id | `sessions.list.getSnapshot().current` → DOM `[data-conversation-session]`（优先 `data-phase="active"`） | mascot 停在待机态 |
| `apply()` | 整体 try/catch | 记 `DSH_FAIRY_LOG` + 页面 `data-dsh-fairy-error`，**不抛错**（不进安全模式） |

**唯一仍需构建期决定的**是客户端的 `inject` 列表（当前 `["slots","sessions","remote","remote.settings"]`）：
服务声明是静态的，如果未来运行时把这些服务改名/删掉，插件会静默不激活（不会崩）。
届时用 `cordis_inspect` 看 client Service 目录，再改 `build/compat-client.mjs` 里的 `injectRe`。

## 安装 / 重装

安装走 DSH 自己的插件管理器（**不要**手写 profile 的 `package.json` / `cordis.patch.yml`，
也**不要**在 profile 目录里跑 pnpm）：

```text
plugin_manager(install_bundle, "D:\runningfile\Fairy-Deploy\fairy-suite\packages\dsh-fairy-visual")
plugin_manager(install_bundle, "D:\runningfile\Fairy-Deploy\fairy-suite\packages\dsh-fairy-identity")
plugin_manager(install_bundle, "D:\runningfile\Fairy-Deploy\fairy-suite\packages\dsh-balance-meter")
plugin_manager(install_bundle, "D:\runningfile\Fairy-Deploy\fairy-suite\packages\dsh-model-balance")
```

- 每个包都用绝对目录安装 → pnpm 记成 `link:D:/runningfile/...`，并生成 **junction**。
  源就是本仓库，改完 `--build` 再插件热重载/重启即可，不用重新安装。
- 安装时 pnpm 会跑一次 `pnpm add`（约 3–70s，取决于 registry 是否超时），
  它**不会**删掉这些包（已在 package.json 里）。
- 4 条 bundle 行与 profile 的 `cordis.patch.yml` 里的手写行 **不能共存**：
  同 id 会报 `duplicate loader entry id`。手写行已于 2026-10-26 移除，
  备份在 `../backup/20261026-pre-plugin/`。

## 回滚

```powershell
# 1) git 回滚本目录（构建产物与包清单都在 git 里）
cd D:\runningfile; git reset --hard <restore-tag>

# 2) profile 回滚：移除 4 个 bundle（会自动清理 package.json / 接线）
#    plugin_manager(remove_bundle, "dsh-fairy-visual") 依此类推
# 3) 恢复手写的 patch 行与旧版插件目录（备份里全都有）
#    Fairy-Deploy\backup\20261026-pre-plugin\  含 package.json / cordis.patch.yml / node_modules 清单
#    Fairy-Deploy\backup\20261019-*\           含各阶段旧版 client.js
```

## 已知约定

- **不要**修改 pristine 源（`backup/20261019-port/fairy-visual-client.js`、
  `staged-plugins/dsh-balance-meter/lib/client.js`）：一切定制都写在 `build/*.mjs` 里，
  这样上游换版本时只需换 pristine + 重跑构建。
- 产物是**生成物**：`packages/*/lib/client.js` 改了也会被下次 `--build` 覆盖。
- `packages/dsh-fairy-identity/lib/index.js` 是给旧布局的兼容薄壳（re-export 根 `index.js`），
  不要删：DSH 的模块解析器可能缓存了旧清单里的 `lib/index.js` 路径。
