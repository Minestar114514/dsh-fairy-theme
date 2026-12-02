# dsh-fairy 发布终审记录

## dsh-fairy-theme 1.2.6 · 上架插件市场前的全量自检

终审日期 2026-11-26。结论：**可以上架。** 这轮修掉了两个会让发布物悄悄残废的构建问题，清掉 16 项安全/健壮性问题、8 处硬编码开发者路径，bundle 少了 71 KB，界面外观零变化。

### 1. 三个挡住上架的问题（都修了）

| 问题 | 当时的事实 | 怎么处理的 |
| --- | --- | --- |
| 包名被占 | 查 `registry.npmjs.org/dsh-fairy` 返回 HTTP 200，只有 `0.0.1`，维护者 `dushaobindoudou`，2026-09-10 占的名。`dsh-fairy-visual` / `dsh-balance-meter` / `dsh-model-balance` 也全被占了 | 公开发布名改成 **`dsh-fairy-theme`**（当时确认是 FREE）。改名只在 `pack-release.mjs` 的临时暂存目录里做，仓库和 live profile 的身份不变 |
| 发布物是残废版 | 旧的 `dsh-fairy-1.2.5.tgz` 148,319 B / 17 个文件，缺 `host/speak.js`(22,595)、`host/tts-service.js`(20,153)、`host/voice-pack.js`(9,287)，`lib/client.js` 只有 574,495 B，里面没有 `dsh-fairy-speak` / `dsh-fairy-tts` / `dsh-fairy-dock` / `FairySidebarDock` / `TtsServiceRow` / `speakAutoRead` | 重新打包成 22 个文件；新增 `verify-release.mjs`，对 tarball 本身验 11 项功能标记 |
| 构建链会删功能 | `merge-bundles.mjs` 只合并 3 个老源包，而 speak/voice-pack/ZZZ/dock 只存在于合并产物里。实测 **900,205 → 572,243 B**，`speak.js` / `voice-pack.js` 两个 region 消失，`style.js` −230,750、`index.js` −46,953。而且完整的旧链路（compat→patch-balance→merge）**跑不完**：重建出来的 visual 分件还带着 `ae0a894` 已删的 identity 命名空间，撞 `no old identity namespace` 断言 | `merge-bundles.mjs` 默认 **dry-run**（列出要删的功能、不写文件），删功能要加 `--force`；`verify --build` 不再合并，重建分件改用 `--rebuild-halves`；`release.yml` 只校验不重建 |

### 2. 安全（10 项）

| 级别 | 位置 | 什么问题 | 怎么处理的 |
| --- | --- | --- | --- |
| 严重→中 | 5 条路由 | 只校验 `remoteAddress`。DSH webserver 只按 `new URL(req.url).pathname` 分发、不验 `Host`；恶意页面做 DNS rebinding 到 127.0.0.1 时 `Host` 还是攻击者域名 | 新增 `host/guard.js`：回环地址 + `Host` 白名单（`127.0.0.1`/`localhost`/`[::1]`，可带端口），并区分 `host-missing` / `host-invalid` / `host-not-loopback`。Desktop 上本来还有 renderer token 门挡着普通浏览器，但兼容模式（`ordinaryBrowserEnabled`）没有，所以按路由自身安全处理 |
| 严重→中 | `speak.js` 的 `/clear` 和退出清理 | 没校验就删 `FAIRY_SPEAK_CACHE` 下**所有** `*.wav` | 只删 `^[0-9a-f]{40}\.wav$` |
| 中 | `voice-pack.js` | `resolve(join(dir,name))` 只做字符串前缀比较，符号链接 / junction 能越界 | 目录和候选文件都做 `realpath` 比对；拒绝带 `:` 的名字 |
| 中 | `model-balance.js` | `byProvider[provider] ??= {...}`，provider 来自 ledger 文件，`__proto__` 能污染 `Object.prototype` | `Object.create(null)` + 跳过原型键 |
| 中 | 多处 `createReadStream` | 没挂 `error`；文件在 `stat` 和首读之间消失会**把宿主进程打崩** | 统一走 `guardStream()`，并监听 `res.close` 释放句柄 |
| 中 | `speak.js` 的 `/stream` | GET query 没有长度上限（`/tts` 有 2000 字限制） | 复用 `MAX_TEXT` |
| 中 | `tts-service.js` | 端口上任何返回 <500 的服务都被"收养"成 running（`pid=0`），于是永不启动自己的服务、用户永远没声音 | 收养前要求 `/docs` 内容匹配 GPT-SoVITS 特征 |
| 中 | `model-balance.js` 落盘 | 固定用 `${path}.tmp`，并发 POST 互相覆盖 | 临时名加 pid + 时间 + 随机串，失败时清理 |
| 低 | `voice-pack.js` / `speak.js` 的 `Range` | `bytes=-500` 被读成 `start=0,end=500`，播放器拖到末尾会返错区间 | 按 RFC 7233 区分 suffix range |
| 无 | `spawn` / `/audio` key / diagnostics | 没发现 `shell:true`；key 强制 40-hex；token/api-key 键做 redact；balance 不回传凭据 | 核查过，没有可利用的点 |

### 3. 硬编码开发者路径（8 处全清）

`F:\FairyVoice\...` 曾经作为**默认值**随包发布：参考音频（`speak.js` 一处、`tts-service.js` 一处）、Python 解释器、启动脚本、日志目录、`spawn` 的 `cwd`。陌生人点「启动语音服务」只会看到指向别人磁盘的报错。

处理方式：参考音频改成设置项 `speakRefAudio`（或环境变量 `FAIRY_REF_AUDIO`），留空时返回一句能看懂的提示而不是假路径；`python` / `logDir` 由启动脚本目录推断；`cwd` 用脚本自己的目录；启动前校验存在性、绝对路径和文件类型，缺了就点名具体字段。设置页补上「参考音频」这一行——此前 `ttsPython` / `ttsScript` / `ttsPort` / `ttsLogDir` 只存在于 Config，客户端 0 引用，用户根本没法改。

另外设置页里两处说明文字和一处输入框占位符也写死了开发者路径，一并换成通用示例。

### 4. 性能（3 项，界面零变化）

- **bundle 少了 71,098 字节**：`runningEousCss` 里同一张 71,144 字符的 webp 被内联了两次（SHA 相同），提取成 `EOUS_RUNNING_WEBP` 常量再用插值引用。`verify-eous-css.mjs` 证明拼接后的 CSS 跟去重前**逐字节一致**（210,782 B，3 个 webp 全在）。
- **常驻 rAF 循环真的听省电的话了**：`startMotionLoop` 原本只判 `visualSuspended`，`prefers-reduced-motion` 和「低功耗」都只关 CSS，每帧还在改 7+ 个节点的 `transform`。现在加了 `motionLoopAllowed()`，系统偏好变化或切换低功耗时即时启停。
- **朗读 observer 终于有清理点了**：`MutationObserver` 监听整个 `document.body`，每次变更都全量 `querySelectorAll` 消息行；`dispose()` 写好了但全仓没有调用点。现在挂到插件作用域上了。

### 5. 验证

| 检查 | 结果 |
| --- | --- |
| `verify --build --package-only` | **10/10 PASS** |
| `test-guard.mjs`（新增） | 通过：回环的各种写法、非回环、fail-closed、10 种恶意 Host、stream 崩溃防护 |
| `test-host-routes.mjs`（新增） | 通过：5 条路由全部挂载；15 项拒绝（LAN / DNS rebinding / 无地址）；路径穿越、盘符相对、ADS、非音频扩展名、相对目录、`/stream` 超长、非法 key |
| `test-merged-client.mjs` | 通过：5 slots / 0 parts errored |
| `test-package.mjs` | 通过：21 文件 / 0 私有路径 / 4 个 manifest 字段齐全 / 可选集成默认关 |
| 成品 tarball | `release/dsh-fairy-theme-1.2.6.tgz`，**365,390 B / 22 文件** |
| tarball SHA-256 | `c2d7dc3e7214c0c8a29779e589f044d3fbde385d6ed69e16564f738dc3a542c4` |
| `verify-release.mjs`（新增） | 通过：发布名 ≠ 仓库名、21 个运行时文件齐全、client 896,570 B 没缩水、11 项功能标记、0 私有路径、默认无绝对路径 |
| client 字节说明 | 源码 896,558 B，包内 896,570 B（+12）：`pack-release.mjs` 把两处 `'dsh-fairy'` 改成 `'dsh-fairy-theme'`，每处 +6 字符，属于预期 |
| 复现性 | 连续两次打包 SHA-256 一致 |
| 本机 TTS 配置 | 参考音频 / pythonw / start_tts.py / _logs 四项都在，已写进 live profile |

### 6. 还得你拍板的事

- **本机安装身份**：仓库和 live profile 还是 `dsh-fairy`。要在本机改用 `dsh-fairy-theme`，得重启 DSH Desktop 让模块 id 重新绑定——这次没动（你说过不要擅自重启）。
- **npm 登录**：本机 `npm whoami` 返回 `ENEEDAUTH`，发布前得先 `npm adduser`。
- **GitHub 仓库地址**：定为 `github.com/Minestar114514/dsh-fairy-theme`（先私有跑通再转公开），manifest 的 `homepage` / `repository` / `bugs` 已经换成真实地址。
- **npm 发布顺序**：必须先把仓库转公开再 `npm publish`，否则 npm 页面上 `repository` 那个链接指向未登录者看不到的私有仓，而且这个字段发版后就改不了了。

## dsh-fairy 1.2.5 · 打开性能优化

终审日期 2026-11-21。结论：**构建、契约、独立安装和静态渲染检查都通过；这一版是纯性能改动，渲染结果要求跟 1.2.4 逐像素一致。**

### 改了什么（外观 / 布局 / 功能零变化）

- `build/zzz-theme.mjs` 里 `body` 的规则去掉了 `background-attachment:fixed`。应用外壳 `html, body, #root` 都是 100% 尺寸、`overflow:hidden`，body 从不滚动，视口固定背景和默认定位渲染完全一致；Chrome 不用再为此常驻一个固定背景图层，重绘时的合成开销跟着消失。
- 侧栏底板**保留** `background-attachment:fixed`。它是窄列，`fixed`（相对视口）和默认（相对元素）会把水印摆在不同位置，改了外观就变了，所以明确不作为优化对象。
- 故障转场克隆提速：`namespaceCloneReferences` 以前对克隆帧的每个节点遍历 11 个属性、无条件改写再回写。新增快速路径——只有属性值含 `url(#…)` 或以 `#` 开头时才改写，值没变就跳过 `setAttribute`。克隆发生在游离节点上，跳过的写操作不改变结果，DOM 输出跟原实现逐字节一致。
- 上面这些只减少开销，没新增、删除或移动任何像素、几何、事件和布局。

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
| 侧栏底板仍带 `background-attachment:fixed` | 断言通过（水印摆位没被改动） |
| body / 布局 / 可见性外观 | 零变化（没有任何像素、几何、事件或布局改动） |

渲染和像素一致性沿用 1.2.2 的夹具验收口径：这一版没改任何颜色、几何或动画声明，构建断言逐项复核过。

### 下载与安装

1. 下载 `release/dsh-fairy-1.2.5.tgz` 和 `dsh-fairy-1.2.5.tgz.sha256`。
2. 用 `Get-FileHash` 对照侧车 `.sha256`。
3. `plugin_manager({ action: "install_bundle", target: "<tarball 的绝对路径>" })` 安装。
4. 客户端改动：已经链接安装的按 Ctrl+R；新安装或者宿主/清单变了，得完全重启 DSH Desktop。
5. 刷新后外观应该跟 1.2.4 完全一样，打开主题的体感不再被固定背景图层拖累。

## 1.2.2 发布终审记录（历史存档）

终审日期 2026-11-19。结论：**构建、契约、独立安装和静态渲染检查通过；当前 Desktop 的最终像素效果还得用户刷新后确认。**

## 1. 下载包和安装完整性

- 成品：`release/dsh-fairy-1.2.2.tgz`，共 17 个文件，150586 bytes。
- SHA-256：`1b5cac71f0392f97eb2af299230748614578405253cd85ffbbd62fb5d9f1c082`。
- 包里含 Host、Client、本机回环路由、cordis.patch.yml、中英文 metadata、SVG 图标、README、LICENSE、NOTICE 和上游许可。
- 已在独立空目录里安装过这个精确 tarball；版本是 1.2.2，安装后的 `lib/client.js` 跟当时源码构建一致。
- 安装后客户端 SHA-256：`360dd4a08038fd66751caecf26c2d879681a17bd38ab9881830afab2c18ef06d`。
- `package.json`：公开包、`private: false`、`MIT AND Apache-2.0`、无运行时 npm 依赖。

## 2. 自动化和本机验证

| 检查 | 结果 |
| --- | --- |
| 公开构建与包检查 | 12/12 PASS |
| 合并客户端、设置与余额契约 | 11/11 PASS（由构建步骤执行） |
| 本机 profile / runtime 接线 | 13/13 PASS |
| Desktop host / renderer 健康 | 7/7 PASS |
| 独立空目录安装精确 tarball | PASS |
| 私人路径、凭据、字体二进制 | 未发现 |
| 深色静态渲染夹具 | Chromium PASS，水印/网点/灰框/焦点环/绿色发送盘都可见 |
| 浅色静态渲染夹具 | Chromium PASS，文字对比和浅色水印正常 |

渲染夹具直接用构建时的 `FAIRY_ZZZ_CSS`，包含旧蓝色材质和输入区样式，用来验证覆盖效果。它**不是**当前 Desktop 的截图——普通浏览器会被 Desktop 的 capability 保护挡回 `forbidden`，所以这次没把源码或夹具检查当成桌面像素验收。

## 3. 这一版修了什么

- 中心会话层加了参考视频里的 629×600 静态 ZZ 水印，尺寸 `auto 56vh`、位置 `50% 46%`；聊天滚动区透明。
- 日间主题在水印上叠 90% 米白，免得黑色水印太重。
- 网点改成真正的四层 6px 平铺，修掉旧版元素尺寸单层渐变造成的平坦背景。
- 你明确选择完整还原视频里的输入框外观，取代之前"输入坞不改"的限制。
- 输入框保留原 DOM、grid、滚动、附件和模型/语音/发送定位；旧金属材质只 `visibility:hidden`，不删几何测量节点。
- 输入卡片用灰色 9.75px 厚框、22px 圆角、静态黄绿焦点环；发送是 28px 绿色圆盘，停止是红色。
- 眼睛、字标、SVG 几何和动画不变；右下角别人插件的角色不改色；没加鼠标空洞、canvas 或动态背景。

## 4. 使用流程核对

1. 下载 `.tgz` 和 `.sha256`，用 `Get-FileHash` 对照侧车文件。
2. 通过 `plugin_manager({ action: "install_bundle", target: "<绝对路径>" })` 或图形化本地 Bundle 安装入口安装。
3. 只启用 `dsh-fairy`，不要同时启用四个旧分包或另一套全局主题。
4. 这次是客户端改动，当前链接安装按 Ctrl+R 就行；新安装或者宿主/清单变化还是得完全重启 DSH Desktop。
5. 刷新后亲眼确认：中心背景出现静态 ZZ 水印，输入框不再是蓝色金属面板，灰框/黄绿焦点环/绿色发送盘出来，文字和已有控件正常。

## 5. 设置与兼容性

- 公开默认值不变：启用 HDD、深色、隐藏侧边栏 mascot、正常功耗、输入坞 132、身份"铃"。
- 正文/按钮/导航 400，标题/品牌 500，关闭合成加粗；代码保持等宽字体。
- Fairy 还是只注册自己的 slot，不替换其他插件的设置页、overlay 或业务逻辑。
- 实测组合：DSH Desktop 2.0.18 / Harness 0.2.1-rc.2；Better Sidebar 0.28.2、our-free-model 2.5.9、Pojia 1.0.9、MemSearch 0.1.8、dsh-context 0.82.1。
- 将来 DSH 的 DOM、哈希类名或其他插件升级都可能影响覆盖效果；兼容层的目标是功能降级，而不是启动失败。

## 6. 素材与许可

- 新增定制 MIT；Fairy-DSH 上游 Apache-2.0，原 NOTICE 保留。
- 静态 ZZZ 水印和视觉测量来自 dsh-theme-zzz 0.3.8；上游 MIT 原文在 `licenses/ZZZ-theme-MIT.txt`。
- Zenless Zone Zero 的名称、标志和美术归各自所有者；上游 MIT 不覆盖这些素材，也不代表官方认可。
- 印品鸿蒙体还是用户本机自备的非商用字体，公开包里不含 TTF / OTF / TTC，也没有私有字体路径。

## 7. 已知限制和回滚

- 当前 Desktop 的最终布局、焦点环和其他插件组合还得用户刷新后亲眼看；有问题以新截图为准，不再凭推测追加设计。
- 不要用另一套全局主题同时覆盖相同的 DSW 变量。
- 这次修改前的回滚标签：`fairy-pre-background-composer-fix-20261119`。
- ZZZ 改造前的回滚点：`4`；历史卡片修复前：`fairy-pre-chat-ui-fix-20261119`。
