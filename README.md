# Fairy Suite for DSH

`dsh-fairy` 的可复现源码与发布工程。对使用者只交付 **一个 Bundle**：Fairy/HDD 视觉、眼睛与新会话品牌、全部现有开关、侧栏余额卡、可选渠道余额采集、Fairy 语音包，以及用本机 GPT-SoVITS 朗读回复。

> 当前发布版本：`dsh-fairy-theme` **1.2.6**（仓库内与本地 profile 仍叫 `dsh-fairy`，打包时在暂存目录改名）。已实测环境：Windows 11、DSH Desktop 2.0.18、Harness `0.2.1-rc.2`。

## 使用者安装

从 GitHub Release 或插件市场安装 `dsh-fairy-theme-1.2.6.tgz`，核对其 SHA-256，然后在 DSH 中执行：

```text
plugin_manager({ action: "install_bundle", target: "<tarball 的绝对路径>" })
```

或使用该 DSH 版本提供的图形化 Bundle 本地安装入口。安装后完全退出并重启 DSH Desktop。详细的界面、默认值、隐私和共存说明见 [packages/dsh-fairy/README.md](packages/dsh-fairy/README.md)。

**只安装这一个包。不要再启用四个旧分包。**

## 发布内容

| 路径 | 作用 |
| --- | --- |
| `packages/dsh-fairy/` | 唯一公开发布的完整单包，含宿主、客户端、patch、locale、图标、文档与许可证 |
| └ `lib/client.js` | **权威源码**（见下方〈构建模型〉），不再由旧分包合成 |
| └ `host/guard.js` | 五条本机回环路由共用的 Host / loopback 校验与 stream 保护 |
| `packages/dsh-fairy-visual/` | 遗留构建输入 A；**不是**发布产物的来源 |
| `packages/dsh-balance-meter/` | 遗留构建输入 B：余额卡与契约测试 |
| `packages/dsh-model-balance/` | 遗留构建输入 C：渠道余额采集 |
| `vendor/` | 干净克隆所需的 pristine 客户端与诊断输入，不依赖 suite 外目录 |
| `build/merge-bundles.mjs` | 遗留合并脚本；**默认 dry-run**，会先报告将删除哪些功能 |
| `build/dedupe-eous-webp.mjs` | 一次性 codemod：把 Eous 样式表里重复的内联 webp 提取为常量 |
| `build/verify.mjs` | 一键体检；`--build` 只跑测试，`--rebuild-halves` 才重建遗留半件 |
| `build/test-guard.mjs` | `host/guard.js` 契约测试（回环、Host、DNS rebinding、stream 崩溃） |
| `build/test-merged-client.mjs` | 假 0.2.x context 下验证 5 类 slot 和单一设置订阅 |
| `build/test-package.mjs` | 公开包文件、默认配置、语法、私人路径与凭据泄漏检查 |
| `build/pack-release.mjs` | 暂存改名后生成 tarball、SHA-256 与 release manifest |
| `build/verify-release.mjs` | 对**打好的 tarball** 断言身份、完整性与功能标记 |

## 构建模型（重要）

`packages/dsh-fairy/lib/client.js` 是**权威源码**，直接编辑它。它曾经由三个旧分包合成，但现在朗读（`speak.js`）、语音包（`voice-pack.js`）、ZZZ 样式表、侧边栏 dock、TTS 设置界面都**只存在于这个合并产物里**，三个旧分包里没有对应源码。

重新运行旧的合并链会静默删掉它们。实测（2026-11-26，v1.2.5 树）：

| | 字节 | `//#region` 块 |
| --- | --- | --- |
| 合并产物 | 900,205 | 58 |
| 重新合并后 | 572,243 | 56（`speak.js`、`voice-pack.js` 消失，`style.js` −230,750，`index.js` −46,953） |

而且完整的旧链路（compat → patch-balance → merge）根本跑不完：重建出的 visual 半件仍带着 `ae0a894` 已删除的 identity 命名空间，merge 会撞在自己的 `no old identity namespace` 断言上。

因此：

- `merge-bundles.mjs` 默认 **dry-run**，只报告会丢什么、不写文件；删功能需显式 `--force`。
- `verify --build` **不再**重建合并，只跑测试；重建遗留半件是 `--rebuild-halves`。
- CI 的发布流程只做校验，绝不重建客户端。

## 生成发布物

只需 Node.js 20+，无需安装 npm 依赖，也无需原始 Fairy-DSH 仓库。

```sh
npm run release          # = build + pack + verify-release
# 或分步：
npm run build            # 校验（不重建客户端）
npm test                 # guard / merged-client / package / balance 契约
npm run pack:plugin      # 暂存改名 → release/dsh-fairy-theme-<ver>.tgz
npm run verify:release   # 对 tarball 断言身份、完整性、功能标记、无私有路径
```

产物写入 `release/`：

- `dsh-fairy-theme-1.2.6.tgz`
- `dsh-fairy-theme-1.2.6.tgz.sha256`
- `release-manifest.json`（含 `publishName` 与 `repoName` 两个身份）

### 为什么打包时改名

npm 上 `dsh-fairy` 已被他人占用（`0.0.1`，2026-09-10）。仓库与本地 profile 仍用 `dsh-fairy`：那是 live profile 依赖与 `dsh.profile.bundles` 里写死的身份，改工作树会让客户端模块 id 变化（DSH 从包名派生 id），正在运行的主题要重启才恢复。

所以改名只发生在 `pack-release.mjs` 的临时暂存目录里，同步改写：`package.json` 的 `name`、`cordis.patch.yml` 的加载行 `name`、`lib/index.js` 的 `export const name`、`lib/client.js` 的 `__ModuleLoader__.load({ id })` 与 `module.exports.name`。设置命名空间 `fairy` 是另一回事（它是设置行 id），**不动**。

## 本机 DSH 体检

公开构建不假设 DSH 安装位置。需要检查本机 profile / runtime 时：

```powershell
$env:DSH_APP_DIR = 'X:\path\to\DSH Desktop\resources\app'
npm run verify:desktop
node build/post-restart-check.mjs
```

也可用 `DSH_PROFILE_DIR` 指定 profile、`DSH_DESKTOP_LOG_DIR` 指定日志目录。`post-restart-check.mjs --record` 将本地版本基线写进已被忽略的 `.local/`。

profile 中根级 `- id: fairy` 是合法的用户设置覆盖，不会被误判为重复 insert。不要手工新增第二个同名 insert。

## 兼容策略

- 设置：旧 `ctx.settingsScope` → 0.2.x `remote.settings` → 内存降级；合并后两个旧命名空间共享一个 `fairy` 文档和 revision。
- 会话：旧 sessions snapshot → DOM 语义标记；观察器只处理会话相关变更，dispose 时取消 RAF / timer。
- 模块：视觉、余额、渠道采集分别在独立作用域和 `try/catch` 中运行；一个半区失败不拖垮其他界面。
- UI：只使用 Fairy 自有 slot id；保留 `better-sidebar`、Pojia、MemSearch、our-free-model 等第三方条目。
- 主题：第三方页面通过 DSH 变量继承 Fairy 配色，不复制或接管第三方组件。
- 动态效果：正常模式保留当前设计；低功耗与 `prefers-reduced-motion` 都会**真正停掉**常驻 rAF 循环（1.2.6 起，此前只关 CSS）。
- 升级：无法识别的服务或 DOM 会降级，不以安全模式换取“必须完整启动”。

详细边界和已验证的 slot 归属见 [docs/COMPATIBILITY.md](docs/COMPATIBILITY.md)，ZZZ 换肤规则见 [docs/ZZZ-ADAPTATION.md](docs/ZZZ-ADAPTATION.md)，最终发布逐项验收结果见 [docs/RELEASE-AUDIT.md](docs/RELEASE-AUDIT.md)。

## 安全与隐私

不会打包 `.credentials.yaml`、个人快照、用户配置或本机路径。

五条本机回环路由（`/balance-meter`、`/model-balance`、`/dsh-fairy-voice`、`/dsh-fairy-speak`、`/dsh-fairy-tts`）统一经 `host/guard.js`：

- socket 必须是回环地址，**拿不到 `remoteAddress` 一律拒绝**（此前是放行）；
- `Host` 必须是 `127.0.0.1` / `localhost` / `[::1]`（可带端口），否则 403 —— 挡住 DNS rebinding，这是只校验 `remoteAddress` 挡不住的。

宿主端才读取 DeepSeek 凭据；客户端没有凭据字段。账户签发方（`issuer`）限定 https + 已知域名白名单。公开包 gate 和 `verify-release` 会扫描开发者路径与疑似密钥，且会剥掉注释与行内代码后再判——历史说明可以提路径，可执行代码里不行。

仍不要把 DSH Web 服务暴露到公网或不可信网络。

## 发布到 GitHub

本目录可以直接作为独立仓库根目录。`packages/dsh-fairy/package.json` 已声明 `homepage` / `repository` / `bugs` / `publishConfig`（1.2.6 起），确定真实仓库地址后替换即可。

1. `npm run release`（构建校验 + 打包 + 产物校验）。
2. 提交并打 `v1.2.6` 标签。
3. 上传 `release/` 中的 tarball、`.sha256` 与 manifest，或推送标签让 `.github/workflows/release.yml` 自动构建并发布。

## 许可证

新增定制：MIT。Fairy-DSH 上游：Apache-2.0，保留原 NOTICE。静态 ZZZ 视觉与水印参考 dsh-theme-zzz，MIT 原文在 `licenses/`。见 [LICENSE](LICENSE)、[NOTICE](NOTICE) 和 [licenses/](licenses/)。
