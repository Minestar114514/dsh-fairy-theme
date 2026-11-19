# Fairy Suite for DSH

`dsh-fairy` 的可复现源码与发布工程。对使用者只交付 **一个 Bundle**：Fairy/HDD 视觉、眼睛与新会话品牌、全部现有开关和身份设置、侧栏余额卡、可选渠道余额采集。

> 当前发布版本：`dsh-fairy` 1.2.0。已实测环境：Windows 11、DSH Desktop 2.0.18、Harness `0.2.1-rc.2`。

## 使用者安装

从 GitHub Release 下载 `dsh-fairy-1.2.0.tgz` 和 SHA-256 文件，然后在 DSH 中执行：

```text
plugin_manager({ action: "install_bundle", target: "<tarball 的绝对路径>" })
```

或使用该 DSH 版本提供的图形化 Bundle 本地安装入口。安装后完全退出并重启 DSH Desktop。详细的界面、默认值、隐私和共存说明见 [packages/dsh-fairy/README.md](packages/dsh-fairy/README.md)。

**只安装 `dsh-fairy`。不要再启用四个旧包。**

## 发布内容

| 路径 | 作用 |
| --- | --- |
| `packages/dsh-fairy/` | 唯一公开发布的完整单包，含宿主、客户端、patch、locale、图标、文档与许可证 |
| `packages/dsh-fairy-visual/` | 内部构建输入 A：视觉客户端生成物；不是发布包 |
| `packages/dsh-balance-meter/` | 内部构建输入 B：余额卡与契约测试 |
| `packages/dsh-model-balance/` | 内部构建输入 C：渠道余额采集 |
| `packages/dsh-fairy-identity/` | 历史参考源；字段已经并入 `fairy` 设置命名空间 |
| `vendor/` | 干净克隆所需的 pristine 客户端与诊断输入，不再依赖 suite 外目录 |
| `build/compat-client.mjs` | 运行时适配、hero 品牌、主题/低功耗补齐、共享设置订阅、可取消会话观察器 |
| `build/patch-balance.mjs` | 电量 / 电费 / 时段定制 |
| `build/merge-bundles.mjs` | 三个客户端合成一个 `dsh-fairy` 模块，分半隔离失败 |
| `build/test-merged-client.mjs` | 假 0.2.x context 下验证 5 类 slot 和单一设置订阅 |
| `build/test-package.mjs` | 公开包文件、默认配置、语法、私人路径与凭据泄漏检查 |
| `build/verify.mjs` | 一键构建与体检；`--package-only` 不访问本机 profile |
| `build/pack-release.mjs` | 生成 tarball、SHA-256 与 release manifest |

## 干净克隆构建

只需 Node.js 20+，无需安装 npm 依赖，也无需原始 Fairy-DSH 仓库。

```sh
npm run build
npm test
npm run pack:plugin
```

产物写入 `release/`：

- `dsh-fairy-1.2.0.tgz`
- `dsh-fairy-1.2.0.tgz.sha256`
- `release-manifest.json`

`npm run build` 会完整执行 compat → balance → merge → merged smoke → public package gate。所有路径均相对于本目录解析。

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
- 动态效果：正常模式保留当前设计；低功耗停止连续呼吸/旋转；减少动态偏好优先。
- 升级：无法识别的服务或 DOM 会降级，不以安全模式换取“必须完整启动”。

详细边界和已验证的 slot 归属见 [docs/COMPATIBILITY.md](docs/COMPATIBILITY.md)，ZZZ 换肤规则见 [docs/ZZZ-ADAPTATION.md](docs/ZZZ-ADAPTATION.md)，最终发布逐项验收结果见 [docs/RELEASE-AUDIT.md](docs/RELEASE-AUDIT.md)。

## 安全与隐私

不会打包 `.credentials.yaml`、个人快照、用户配置或本机路径。宿主端才读取 DeepSeek 凭据；客户端没有凭据字段。公开包 gate 会扫描开发者路径和疑似密钥。

`/balance-meter` 与 `/model-balance` 仅允许 loopback，非回环请求返回 403。仍不要将服务暴露到公网或不可信网络。

## 发布到 GitHub

本目录可以直接作为独立仓库根目录。仓库地址尚未写入 package metadata；确定仓库后再补 `repository` / `bugs` / `homepage` 即可，不影响构建。

1. `npm run build && npm test && npm run pack:plugin`。
2. 提交并打 `v1.2.0` 标签。
3. 上传 `release/` 中的 tarball、`.sha256` 与 manifest，或推送标签让 `.github/workflows/release.yml` 自动构建并发布。

## 许可证

新增定制：MIT。Fairy-DSH 上游：Apache-2.0，保留原 NOTICE。见 [LICENSE](LICENSE)、[NOTICE](NOTICE) 和 [licenses/](licenses/)。
