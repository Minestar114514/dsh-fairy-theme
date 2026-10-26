# fairy-suite — Fairy 视觉主题（单包 DSH 插件）

把「改界面」的东西从**手工塞文件 + 文本补丁**改成了 **1 个标准 DSH 插件包 `dsh-fairy`**，
用 DSH 自己的 `plugin_manager install_bundle` 安装，登记在 desktop profile 的
`package.json`（`dsh.profile.bundles` + `link:` 依赖）里。

DSH 升级后：

- profile 被 pnpm 重装/迁移时，这个包会**按 `link:` 依赖自动装回来**；
- 客户端 bundle 内置**运行时自适应兼容层**，DSH 改 API 时是**按部分降级**（页面照常启动），
  不再是 `renderer boot failed` → 安全模式；
- 一条 `node build/verify.mjs` 就知道是构建坏了、profile 没接上、还是运行时变了。

## 装的是什么：1 个包 = 1 条插件记录

| 之前（4 包 4 条） | 现在（单包 1 条） |
| --- | --- |
| `dsh-fairy-visual`：主视觉 + `fairy-visual` 命名空间 | 合并进 `dsh-fairy` 的 visual 部分 |
| `dsh-fairy-identity`：`fairy-identity` 命名空间 | 字段合并进同一个 `fairy` 命名空间 |
| `dsh-balance-meter`：余额卡 + `/balance-meter` | 合并进 `dsh-fairy` 的 balance 部分 |
| `dsh-model-balance`：模型额度采集 + `/model-balance` | 合并进 `dsh-fairy` 的 collector 部分 |

关键约束：**DSH 的客户端模块是按包扫描的**（`dsh.client` + `exports["./client"]`），
一个包只能有 1 个客户端模块。所以 `build/merge-bundles.mjs` 把三个客户端 bundle
（同一种 `__ModuleLoader__.load({id, factory})` 结构）合成为 1 个模块 `dsh-fairy`：
每个部分在独立作用域里求值，`apply` 里逐个 `try/catch` 调用，一个坏了不影响另外两个。
设置命名空间从 `fairy-visual` / `fairy-identity` 折叠成 `fairy`（行 id = 命名空间）。

## 目录

| 路径 | 作用 |
| --- | --- |
| `packages/dsh-fairy/` | **唯一在用的包**：`lib/index.js`(宿主) + `lib/client.js`(合并客户端) + `host/balance.js` + `host/model-balance.js` + `cordis.patch.yml` |
| `packages/dsh-fairy-visual/` | 源包 A：上游视觉 bundle + 兼容层构建产物（被 merge 消费） |
| `packages/dsh-balance-meter/` | 源包 B：余额卡（被 merge 消费），含 `电量/电费/时段` 定制 |
| `packages/dsh-model-balance/` | 源包 C：模型额度采集（被 merge 消费，无 UI） |
| `packages/dsh-fairy-identity/` | 源包 D：身份设置命名空间（字段已并入 `dsh-fairy`，保留作参考/回退） |
| `build/compat-client.mjs` | 从 pristine 上游 bundle 生成视觉产物（注入运行时兼容层，幂等） |
| `build/patch-balance.mjs` | 从 staged pristine 生成余额卡产物（电量/电费/时段） |
| `build/merge-bundles.mjs` | 把三个客户端产物合成 `dsh-fairy/lib/client.js` |
| `build/test-merged-client.mjs` | 合并产物冒烟测试（假 ctx 跑 apply，断言三部分都挂上） |
| `build/verify.mjs` | 体检：构建/产物标记/包清单/profile 接线/运行时基线（`--build` 先全量重建） |
| `build/post-restart-check.mjs` | 重启后体检：读宿主+渲染器日志判断健康/降级（`--record` 记新基线） |
| `../backup/20261019-port/fairy-visual-client.js` | 视觉客户端 pristine 源（上游原始产物，**不要改**） |
| `../staged-plugins/dsh-balance-meter/lib/client.js` | 余额卡客户端 pristine 源 |

## 每次 DSH Desktop 更新后（标准流程）

```powershell
# 1) 体检（先看是不是真的变了）
node D:\runningfile\Fairy-Deploy\fairy-suite\build\verify.mjs

# 2) 需要重建时：全量重建 + 合并冒烟测试 + 体检
node D:\runningfile\Fairy-Deploy\fairy-suite\build\verify.mjs --build

# 3) 重启 DSH Desktop（关窗 + 托盘退出，或 Fairy-Deploy\restart-port.ps1）

# 4) 重启后自检（读日志判断健康；正常时顺手记下新版本基线）
node D:\runningfile\Fairy-Deploy\fairy-suite\build\post-restart-check.mjs --record
```

`verify.mjs` 报 `runtime/* WARN` = DSH 版本或 harness 版本变了 → 这次是真升级，
重点看第 4 步日志里有没有 `duplicate loader entry id` / `failed to import` / `renderer boot failed`。

## 兼容层怎么工作（`build/compat-client.mjs`）

上游 Fairy 客户端产物是给 DSH 0.1.x 写的，`ctx.settingsScope` 在 0.2.x 已被删除。
产物里注入的是**探测式**兼容层，不是写死的 API 名：

| 能力 | 探测顺序 | 全失败时 |
| --- | --- | --- |
| 设置读写 | `ctx.settingsScope.bind` → `ctx.remote.settings`（认 `{ok,value}` 信封） → 内存空壳 | 用默认值渲染，功能降级 |
| 当前会话 id | `sessions.list.getSnapshot().current` → DOM `[data-conversation-session]`（优先 `data-phase="active"`） | mascot 停在待机态 |
| `apply()` | 整体 try/catch | 记 `DSH_FAIRY_LOG` + 页面 `data-dsh-fairy-*` 属性，**不抛错**（不进安全模式） |
| 合并后的三部分 | 每部分独立 try/catch | 只坏那一部分 |

**唯一仍需构建期决定的**是客户端 `inject` 列表（`["slots","sessions","connection","remote","remote.settings"]`）：
服务声明是静态的，未来运行时若把这些服务改名/删除，插件会静默不激活（不会崩）。
届时用 `cordis_inspect` 看 client Service 目录，再改 `build/compat-client.mjs` 的 `injectRe` 与合并脚本的 `inject` 常量。

## 安装 / 重装

安装走 DSH 自己的插件管理器（**不要**手写 profile 的 `package.json` / `cordis.patch.yml`，
也**不要**在 profile 目录里跑 pnpm）：

```text
plugin_manager(install_bundle, "D:\runningfile\Fairy-Deploy\fairy-suite\packages\dsh-fairy")
```

- 绝对目录安装 → pnpm 记成 `link:D:/runningfile/...` 并生成 junction；源就在本仓库，
  改完 `verify.mjs --build` 后页面重载即可，不用重新安装。
- 安装时 pnpm 会跑一次 `pnpm add`（约 3–70s，取决于 registry 是否超时）。
- bundle 行与 profile `cordis.patch.yml` 里的手写行**不能共存**（同 id 会报
  `duplicate loader entry id`）；手写行已于 2026-10-26 移除，备份在 `../backup/20261026-pre-plugin/`。

## 回退到 4 包布局（2026-10-26 起：旧 4 个 bundle 已从 profile 移除）

4 个源包仍在仓库里（合并构建的输入），但已**不在 profile 中安装/启用**。
要回退就重新安装并启用它们，同时停掉单包：

```text
plugin_manager(set_bundle, enabled=false, "dsh-fairy")           # 停单包
plugin_manager(install_bundle, "D:\runningfile\Fairy-Deploy\fairy-suite\packages\dsh-fairy-visual")
plugin_manager(install_bundle, "D:\runningfile\Fairy-Deploy\fairy-suite\packages\dsh-fairy-identity")
plugin_manager(install_bundle, "D:\runningfile\Fairy-Deploy\fairy-suite\packages\dsh-balance-meter")
plugin_manager(install_bundle, "D:\runningfile\Fairy-Deploy\fairy-suite\packages\dsh-model-balance")
```

两套不能同时启用：视觉部分会重复注册同一个 slot id。
注意旧布局用 `fairy-visual` / `fairy-identity` 两个设置命名空间，单包用 `fairy`；
回退后设置面板里的字段会读旧命名空间的默认值。

## 已知约定

- **不要**改 pristine 源（`backup/20261019-port/fairy-visual-client.js`、
  `staged-plugins/dsh-balance-meter/lib/client.js`）：一切定制写在 `build/*.mjs` 里。
- `packages/*/lib/client.js` 都是**生成物**，会被 `--build` 覆盖。
- `dsh-fairy` 的宿主入口在 `lib/index.js`（与其他包一致）：`package.json` 的 `main`/`exports`
  都指向那里，改布局时两边要一起改，否则会 `ERR_MODULE_NOT_FOUND`。
- 主视觉当前是 `mascotVisible: false` + `powerMode: low-power`（上个会话治卡顿留下的），
  想显示就把 `packages/dsh-fairy/cordis.patch.yml` 里改成 `true`/`normal` 再重建。
