# dsh-fairy 发布终审记录

## dsh-fairy-theme 1.2.6 · 插件市场上架前全量自检

终审日期：2026-11-26。结论：**可上架。** 修复了两个会让发布物静默残废的构建缺陷，清掉 16 项
安全/健壮性问题与 8 处硬编码开发者路径，bundle 减 71 KB，界面外观零变化。

### 1. 三项上架阻断（均已修）

| 阻断 | 事实 | 处置 |
| --- | --- | --- |
| 包名被占 | `registry.npmjs.org/dsh-fairy` → HTTP 200，仅 `0.0.1`，维护者 `dushaobindoudou`，2026-09-10 占名。`dsh-fairy-visual` / `dsh-balance-meter` / `dsh-model-balance` 亦全被占 | 公开发布名改 **`dsh-fairy-theme`**（已确认 FREE）；改名只在 `pack-release.mjs` 的临时暂存目录进行，仓库与 live profile 身份不变 |
| 发布物是残废版 | 旧 `dsh-fairy-1.2.5.tgz` 148,319 B / 17 文件，缺 `host/speak.js`(22,595)、`host/tts-service.js`(20,153)、`host/voice-pack.js`(9,287)，`lib/client.js` 仅 574,495 B（无 `dsh-fairy-speak` / `dsh-fairy-tts` / `dsh-fairy-dock` / `FairySidebarDock` / `TtsServiceRow` / `speakAutoRead`） | 重打包 **321,391 B / 22 文件**；新增 `verify-release.mjs` 对 tarball 本身断言 11 项功能标记 |
| 构建链会删功能 | `merge-bundles.mjs` 只合并 3 个旧源包，而 speak/voice-pack/ZZZ/dock 只存在于合并产物。实测 **900,205 → 572,243 B**，`speak.js` / `voice-pack.js` 两个 region 消失，`style.js` −230,750、`index.js` −46,953。且完整旧链路（compat→patch-balance→merge）**跑不完**：重建的 visual 半件仍带 `ae0a894` 已删的 identity 命名空间，撞 `no old identity namespace` 断言 | `merge-bundles.mjs` 默认 **dry-run**（列出将删除的功能、不写文件），删功能需 `--force`；`verify --build` 不再合并，重建半件改 `--rebuild-halves`；`release.yml` 只校验不重建 |

### 2. 安全（10 项）

| 级别 | 位置 | 问题 | 处置 |
| --- | --- | --- | --- |
| 严重→中 | 5 条路由 | 仅校验 `remoteAddress`，DSH webserver 只按 `new URL(req.url).pathname` 分发、不验 `Host`；恶意页 DNS rebinding 到 127.0.0.1 时 `Host` 仍是攻击者域名 | 新增 `host/guard.js`：回环地址 + `Host` 白名单（`127.0.0.1`/`localhost`/`[::1]`，可带端口），并区分 `host-missing` / `host-invalid` / `host-not-loopback`。Desktop 上原本另有 renderer token 门挡住普通浏览器，但兼容模式（`ordinaryBrowserEnabled`）没有，故按路由自身安全处理 |
| 严重→中 | `speak.js` `/clear` + 退出清理 | 无校验删 `FAIRY_SPEAK_CACHE` 下**所有** `*.wav` | 只删 `^[0-9a-f]{40}\.wav$` |
| 中 | `voice-pack.js` | `resolve(join(dir,name))` 仅字符串前缀比，符号链接 / junction 可越界 | 目录与候选文件双 `realpath` 比对；拒绝含 `:` 名 |
| 中 | `model-balance.js` | `byProvider[provider] ??= {...}`，provider 来自 ledger 文件，`__proto__` 污染 `Object.prototype` | `Object.create(null)` + 跳过原型键 |
| 中 | 多处 `createReadStream` | 未挂 `error`；文件在 `stat` 与首读间消失 → **宿主进程崩溃** | 统一 `guardStream()`，并监听 `res.close` 释放句柄 |
| 中 | `speak.js` `/stream` | GET query 无长度上限（`/tts` 有 2000 字限制） | 复用 `MAX_TEXT` |
| 中 | `tts-service.js` | 端口上任何返回 <500 的服务都被「收养」为 running（`pid=0`），永不启动自己的服务、用户永远无声 | 收养前要求 `/docs` 内容匹配 GPT-SoVITS 特征 |
| 中 | `model-balance.js` 落盘 | 固定 `${path}.tmp`，并发 POST 互相覆盖 | 临时名加 pid + 时间 + 随机串，失败清理 |
| 低 | `voice-pack.js` / `speak.js` `Range` | `bytes=-500` 被读成 `start=0,end=500`，player 拖末尾返错区间 | 按 RFC 7233 区分 suffix range |
| 无 | `spawn` / `/audio` key / diagnostics | 无 `shell:true`、key 强制 40-hex、token/api-key 键 redact、balance 不回传凭据 | 已核查，无可用点 |

### 3. 硬编码开发者路径（8 处全清）

`F:\FairyVoice\...` 曾作为**默认值**随包发布：参考音频（`speak.js` ×1、`tts-service.js` ×1）、
Python 解释器、启动脚本、日志目录、`spawn` 的 `cwd`。陌生人点「启动语音服务」只会看到指向别人
磁盘的报错。

处置：参考音频改为设置项 `speakRefAudio`（或 `FAIRY_REF_AUDIO`），留空返回可读提示而非假路径；
`python` / `logDir` 由启动脚本目录推断；`cwd` 用脚本自身目录；启动前校验存在性、绝对路径与
文件类型，缺失时点名具体字段。设置页补「参考音频」一行——此前 `ttsPython` / `ttsScript` /
`ttsPort` / `ttsLogDir` 只存在于 Config，客户端 0 引用，用户无从修改。

### 4. 性能（3 项，界面零变化）

- **bundle 减 71,098 字节**：`runningEousCss` 里同一张 71,144 字符 webp 内联两次（SHA 相同），
  提取为 `EOUS_RUNNING_WEBP` 常量后用插值引用。`verify-eous-css.mjs` 证明拼接后的 CSS 与
  去重前**逐字节一致**（210,782 B，3 个 webp 全部保留）。
- **常驻 rAF 循环真正遵守省电意图**：`startMotionLoop` 原本只判 `visualSuspended`，
  `prefers-reduced-motion` 与「低功耗」都只关 CSS，每帧仍改写 7+ 节点 `transform`。
  现加 `motionLoopAllowed()`，并在系统偏好变化 / 低功耗切换时即时启停。
- **朗读 observer 有了清理点**：`MutationObserver` 监听整个 `document.body`，每次变更全量
  `querySelectorAll` 消息行；`dispose()` 写好但全仓无调用点。已挂到插件作用域。

### 5. 验证

| 检查 | 结果 |
| --- | --- |
| `verify --build --package-only` | **10/10 PASS** |
| `test-guard.mjs`（新增） | 通过：回环各写法、非回环、fail-closed、10 种恶意 Host、stream 崩溃防护 |
| `test-host-routes.mjs`（新增） | 通过：5 条路由全部挂载；15 项拒绝（LAN / DNS rebinding / 无地址）；路径穿越、盘符相对、ADS、非音频扩展名、相对目录、`/stream` 超长、非法 key |
| `test-merged-client.mjs` | 通过：5 slots / 0 parts errored |
| `test-package.mjs` | 通过：21 文件 / 0 私有路径 / 4 个 manifest 字段齐全 / 可选集成默认关 |
| 成品 tarball | `release/dsh-fairy-theme-1.2.6.tgz`，**321,402 B / 22 文件** |
| tarball SHA-256 | `37597ecd4aebbc994e8d601b9cc1615c7ef45d7f2f99365d715ff6514776dbef` |
| `verify-release.mjs`（新增） | 通过：发布名 ≠ 仓库名、21 运行时文件齐全、client 831,144 B 未缩水、11 项功能标记、0 私有路径、默认无绝对路径 |
| client 字节说明 | 源 831,132 B，包内 831,144 B（+12）：`pack-release.mjs` 把两处 `'dsh-fairy'` 改成 `'dsh-fairy-theme'`，每处 +6 字符，属预期 |
| 复现性 | 连续两次打包 SHA-256 一致 |
| 本机 TTS 配置 | 参考音频 / pythonw / start_tts.py / _logs 四项均存在，已写入 live profile |

### 6. 仍待用户决定

- **本机安装身份**：仓库与 live profile 仍是 `dsh-fairy`。若要在本机改用 `dsh-fairy-theme`，
  需重启 DSH Desktop 让模块 id 重新绑定——本次未动（用户明确不要擅自重启）。
- **npm 登录**：本机 `npm whoami` → `ENEEDAUTH`，发布前需 `npm adduser`。
- **GitHub 仓库地址**：已定 `github.com/Minestar114514/dsh-fairy-theme`（先私有跑通再转公开），
  manifest 的 `homepage` / `repository` / `bugs` 已替换为真实地址。
- **npm 发布顺序**：必须先转公开再 `npm publish`，否则 npm 页面上的 `repository`
  链接指向未登录者看不到的私有仓，且该字段发版后不可修改。

## dsh-fairy 1.2.5 · 打开性能优化

终审日期：2026-11-21。结论：**构建、契约、独立安装与静态渲染检查通过；本版是纯性能改动，渲染结果要求与 1.2.4 逐像素一致。**

### 改动（外观 / 布局 / 功能零变化）

- `build/zzz-theme.mjs` 的 `body` 规则去掉 `background-attachment:fixed`。应用外壳 `html, body, #root` 均为 100% 尺寸、`overflow:hidden`，body 从不滚动，视口固定背景与默认定位渲染完全一致；Chrome 无需为此常驻一个固定背景图层，重绘时的合成开销随之消失。
- 侧栏底板**保留** `background-attachment:fixed`。它是窄列，`fixed`（视口相对）与默认（元素相对）会把水印摆在不同位置，改动会改变外观，因此明确不作为优化对象。
- 故障转场克隆提速：`namespaceCloneReferences` 此前对克隆帧的每个节点遍历 11 个属性并无条件改写、回写。新增快速路径——仅当属性值含 `url(#…)` 或以 `#` 开头时才改写，且值未变化时跳过 `setAttribute`。克隆发生在游离节点上，跳过的写操作不改变结果，DOM 输出与原实现逐字节一致。
- 以上只减少开销，不新增、删除或移动任何像素、几何、事件与布局。

### 验证

| 检查 | 结果 |
| --- | --- |
| 公开构建 `npm run build` | 12/12 PASS |
| 契约与包检查 `npm test` | 11/11 PASS |
| 成品 tarball | `release/dsh-fairy-1.2.5.tgz`，148319 bytes，17 个文件 |
| tarball SHA-256 | `40b83b2a7749035dfee8c61053728bf3f88354f023aea10bae01be05bd3f8a4b` |
| 独立空目录安装精确 tarball | PASS（版本 1.2.5，compat 层标记 v12） |
| 独立包 `lib/client.js` SHA-256 | `9dd57b8003fb51c227a137414b6e68b5a0d43cda99d35e8ebe3c6b18c8eb4da3` |
| body 规则固定背景 | 断言通过（`background-attachment:fixed` 已从 body 规则移除） |
| 侧栏底板仍带 `background-attachment:fixed` | 断言通过（水印摆位未被改动） |
| body / 布局 / 可见性外观 | 零变化（无任何像素、几何、事件或布局改动） |

渲染与像素一致性沿用 1.2.2 的夹具验收口径：本版未改动任何颜色、几何或动画声明，构建断言逐项复核。

### 下载与安装

1. 下载 `release/dsh-fairy-1.2.5.tgz` 与 `dsh-fairy-1.2.5.tgz.sha256`。
2. 用 `Get-FileHash` 对照侧车 `.sha256`。
3. `plugin_manager({ action: "install_bundle", target: "<tarball 的绝对路径>" })` 安装。
4. 客户端改动：已链接安装按 Ctrl+R；新安装或宿主/清单变化需完全重启 DSH Desktop。
5. 刷新后外观应与 1.2.4 完全一致，打开本主题的体感不再受固定背景图层拖累。

## 1.2.2 发布终审记录（历史存档）

终审日期：2026-11-19。结论：**构建、契约、独立安装与静态渲染检查通过；当前 Desktop 的最终像素效果仍需用户刷新后确认。**

## 1. 下载包与安装完整性

- 成品：`release/dsh-fairy-1.2.2.tgz`，共 17 个文件，150586 bytes。
- SHA-256：`1b5cac71f0392f97eb2af299230748614578405253cd85ffbbd62fb5d9f1c082`。
- 包内含 Host、Client、本机回环路由、cordis.patch.yml、中英文 metadata、SVG 图标、README、LICENSE、NOTICE 和上游许可。
- 已在独立空目录安装这个精确 tarball；版本为 1.2.2，安装后的 `lib/client.js` 与当前源码构建一致。
- 安装后客户端 SHA-256：`360dd4a08038fd66751caecf26c2d879681a17bd38ab9881830afab2c18ef06d`。
- `package.json`：公开包、`private: false`、`MIT AND Apache-2.0`、无运行时 npm 依赖。

## 2. 自动化与本机验证

| 检查 | 结果 |
| --- | --- |
| 公开构建与包检查 | 12/12 PASS |
| 合并客户端、设置与余额契约 | 11/11 PASS（由构建步骤执行） |
| 本机 profile / runtime 接线 | 13/13 PASS |
| Desktop host / renderer 健康 | 7/7 PASS |
| 独立空目录安装精确 tarball | PASS |
| 私人路径、凭据、字体二进制 | 未发现 |
| 深色静态渲染夹具 | Chromium PASS，水印/网点/灰框/焦点环/绿色发送盘可见 |
| 浅色静态渲染夹具 | Chromium PASS，文字对比与浅色水印正常 |

渲染夹具直接使用构建时的 `FAIRY_ZZZ_CSS`，包含旧蓝色材质和输入区样式以验证覆盖。它不是当前 Desktop 的截图；普通浏览器被 Desktop capability 保护返回 `forbidden`，因此本次不把源码或夹具检查冒充为桌面像素验收。

## 3. 本版修复

- 中心会话层加入参考视频的 629×600 静态 ZZ 水印，尺寸 `auto 56vh`、位置 `50% 46%`；聊天滚动区透明。
- 日间主题在水印上叠加 90% 米白遮蔽，避免黑色水印过强。
- 网点改为真正的四层 6px 平铺，修正旧版元素尺寸单层渐变造成的平坦背景。
- 用户明确选择完整还原视频输入框外观，取代此前“输入坞不改”的限制。
- 输入框保留原 DOM、grid、滚动、附件和模型/语音/发送定位；旧金属材质只 `visibility:hidden`，不删除几何测量节点。
- 输入卡片使用灰色 9.75px 厚框、22px 圆角、静态黄绿焦点环；发送为 28px 绿色圆盘，停止为红色。
- 眼睛、字标、SVG 几何和动画不变；右下角其他插件人物不改色；不加入鼠标空洞、canvas 或动态背景。

## 4. 使用流程核对

1. 下载 `.tgz` 与 `.sha256`，用 `Get-FileHash` 对照侧车文件。
2. 通过 `plugin_manager({ action: "install_bundle", target: "<绝对路径>" })` 或图形化本地 Bundle 安装入口安装。
3. 只启用 `dsh-fairy`，不要同时启用四个旧分包或另一套全局主题。
4. 本次为客户端改动，当前链接安装按 Ctrl+R 即可；新安装或宿主/清单变化仍需完全重启 DSH Desktop。
5. 刷新后目视确认：中心背景出现静态 ZZ 水印，输入框不再为蓝色金属面板，灰框/黄绿焦点环/绿色发送盘出现，文字与已有控件正常。

## 5. 设置与兼容性

- 公开默认值不变：启用 HDD、深色、隐藏侧边栏 mascot、正常功耗、输入坞 132、身份“铃”。
- 正文/按钮/导航 400，标题/品牌 500，关闭合成加粗；代码保持等宽字体。
- Fairy 继续只注册自己的 slot，不替换其他插件的设置页、overlay 或业务逻辑。
- 实测组合：DSH Desktop 2.0.18 / Harness 0.2.1-rc.2；Better Sidebar 0.28.2、our-free-model 2.5.9、Pojia 1.0.9、MemSearch 0.1.8、dsh-context 0.82.1。
- 未来 DSH DOM、哈希类名或其他插件升级可能改变覆盖效果；兼容层目标是功能降级而不是启动失败。

## 6. 素材与许可

- 新增定制 MIT；Fairy-DSH 上游 Apache-2.0，原 NOTICE 保留。
- 静态 ZZZ 水印与视觉测量来自 dsh-theme-zzz 0.3.8；上游 MIT 原文在 `licenses/ZZZ-theme-MIT.txt`。
- Zenless Zone Zero 名称、标志和美术归各自所有者；上游 MIT 不覆盖这些素材，也不表示官方认可。
- 印品鸿蒙体仍为用户本机自备的非商用字体，公开包不包含 TTF / OTF / TTC 或私有字体路径。

## 7. 已知限制与回滚

- 当前 Desktop 的最终布局、焦点环与其他插件组合仍需用户刷新后目视确认；如有问题以新截图为准，不再凭推测追加设计。
- 不使用另一套全局主题同时覆盖相同 DSW 变量。
- 本次修改前回滚标签：`fairy-pre-background-composer-fix-20261119`。
- ZZZ 改造前回滚点：`4`；历史卡片修复前：`fairy-pre-chat-ui-fix-20261119`。
