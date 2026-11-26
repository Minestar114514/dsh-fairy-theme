# Changelog

All notable changes to this package. The published npm name is `dsh-fairy-theme`; the
repository and the live Desktop profile still use `dsh-fairy` (see README「安装」).

## 1.2.6 — 2026-11-26

上架前自检版本。以**安全加固、可发布性和构建可复现**为主，界面外观不变。

### 安全

- 五条本机回环路由（`/balance-meter`、`/model-balance`、`/dsh-fairy-voice`、
  `/dsh-fairy-speak`、`/dsh-fairy-tts`）统一走新的 `host/guard.js`：
  - 拿不到 `remoteAddress` 时**拒绝**（原来放行）。
  - 校验 `Host` 必须是本机名（`127.0.0.1` / `localhost` / `[::1]`），挡住 DNS rebinding。
- 语音包 `/audio`：目录与候选文件都做 `realpath` 比较，堵住符号链接 / NTFS junction 越界；
  拒绝带 `:` 的文件名（Windows 数据流与设备名）。
- 语音包与朗读缓存的 `Range` 请求：正确区分 suffix range（`bytes=-500` 原本被读成
  `start=0,end=500`，播放器拖到末尾会返错区间）。
- 朗读缓存清理只删 `<40 位十六进制>.wav`。原来 `/clear` 和退出会删掉缓存目录下**所有**
  `*.wav`，目录被指到音乐文件夹就是数据丢失。
- `model-balance` 的 `byProvider` 改用 null-prototype 容器，`__proto__` / `constructor`
  不再能污染 `Object.prototype`；落盘临时文件名加 pid + 随机串，并发 POST 不再互相覆盖。
- `createReadStream` 全部挂 `error` 监听。原来文件在 `stat` 与首读之间消失会
  **打崩整个宿主进程**。
- `/dsh-fairy-speak/stream` 补 2000 字上限（原本只有 `POST /tts` 校验）。
- `account grant` 的 `issuer` 限定 https 且域名白名单，凭据文件被替换也不会把
  `x-dsh-auth-token` 发到任意主机。
- `/dsh-fairy-tts` 的请求体超限改为立即 413 + `req.destroy()`（原来只是停止收集）。

### 修正

- **移除全部硬编码开发者路径**。`F:\FairyVoice\...` 曾作为「默认值」随包发布：参考音频、
  Python 解释器、启动脚本、日志目录、`spawn` 的 `cwd`。陌生人点「启动语音服务」只会看到
  指向别人磁盘的报错。现在：
  - 参考音频改为设置项 `speakRefAudio`（或环境变量 `FAIRY_REF_AUDIO`），留空时返回一句
    可读的提示，而不是一个假路径。
  - `python` / `logDir` 默认由启动脚本所在目录推断，`cwd` 用脚本自己的目录。
  - 启动前校验脚本与解释器存在且是绝对路径，缺失时报出**具体是哪个字段**。
- 语音服务「收养」校验：端口上任何返回 <500 的服务原本都会被当成 GPT-SoVITS 接管
  （`pid=0`），导致永不启动自己的服务、用户永远无声。现在要求 `/docs` 内容像 GPT-SoVITS。
- `dispose()` 清理全部定时器（`warmTimer`、stop 兜底定时器）。原来插件卸载后仍在轮询
  127.0.0.1。
- 设置页「朗读回复」新增「参考音频」一行；`ttsPython` / `ttsScript` / `ttsPort` /
  `ttsLogDir` 四项此前只存在于 Config，客户端从未暴露，用户无从修改。

### 性能

- 移除重复的内联图片：`runningEousCss` 里同一张 71 KB webp 出现两次，提取为常量后
  **bundle 减少 71,098 字节**，注入的 CSS 逐字节不变。
- 唯一常驻的 `requestAnimationFrame` 循环（眼睛连续动效）原先只受「暂停」一个条件约束：
  - `prefers-reduced-motion` 下仍在每帧改写 7+ 个节点的 `transform`；
  - 「低功耗」设置只关了 CSS 动画，JS 每帧开销照旧。

  现在两者都会真正停掉循环，切换设置或系统偏好时即时生效。
- 朗读模块的 `MutationObserver`（监听整个 `document.body`，每次变更全量
  `querySelectorAll` 消息行）原先 `dispose()` 写好却没有调用点，插件卸载后仍在扫。
  现已挂到插件作用域清理。

### 构建与发布

- `build/merge-bundles.mjs` 改为**默认 dry-run**：`packages/dsh-fairy/lib/client.js` 已是
  权威源码，重新合并会删掉 `speak.js` / `voice-pack.js` / ZZZ 样式表 / 侧边栏 dock
  （实测 900,205 → 572,243 字节）。删除功能需显式 `--force`。
- `verify --build` 不再重建并合并旧源包，只跑校验；重建旧源半件改为
  `--rebuild-halves` 显式开关。CI 因此不会在发布前把功能清空。
- `verify.mjs` 的产物断言从「三个 part 合上了」扩展为逐项检查朗读、语音包、TTS、
  dock、自动朗读、ZZZ 样式、hero 等**只在合并产物里存在的功能**。
- `build/pack-release.mjs` 在临时暂存目录改名后打包（`dsh-fairy` → 发布名），
  仓库与 live profile 的身份保持不变。
- 新增 `host/guard.js` 契约测试 `build/test-guard.mjs`。

### 文档

- 补 `homepage` / `repository` / `bugs` / `publishConfig`（此前四项全缺，市场条目没有源码入口）。
- 补本文件。
- README 增加「朗读回复」章节（此前整篇 0 次提及朗读/TTS/9880/GPT-SoVITS，
  而代码里有完整设置分区 + 侧栏 dock + 三条宿主路由）。
- 删除已失效的「身份『铃』」描述（身份模块在 1.2.4 前的重构中已移除）。

## 1.2.5 — 2026-11-21

- 去掉 `body` 上的 `background-attachment:fixed`，重绘时不再反复合成固定背景层。
- 故障转场克隆提速：仅当属性值含 `url(#…)` 或以 `#` 开头时才改写入，值未变化时跳过
  `setAttribute`。
- 侧栏底板**保留** `background-attachment:fixed`（改动会改变水印摆位）。

## 1.2.4 — 2026-11-20

- 历史会话选中行改为内描边（`inset 0 0 0 1.5px`），解决被 `overflow-x:hidden` 裁掉
  左右两边、看起来「缺边」的问题。

## 1.2.3 — 2026-11-20

- 历史会话滚动恢复：卡片不再 `overflow:hidden`，内层 `[role="tree"]` 保持
  `overflow-y:auto`。
- 滚动条色层隐藏规则改写到真正的滚动容器上。

## 1.2.2 — 2026-11-19

- 中心会话层加入 629×600 静态 ZZ 水印（`auto 56vh`，`50% 46%`）。
- 日间主题在水印上叠 90% 米白遮罩。
- 网点改为真正的四层 6px 平铺。
- 输入框完整还原：保留 DOM / grid / 滚动 / 附件 / 控件定位，旧金属材质只
  `visibility:hidden`，不删几何节点。

## 1.2.1 及更早

- 单包合并：视觉主题、余额卡、渠道余额采集合为 `dsh-fairy` 一个 Bundle。
- HDD 深色/日间主题、Fairy 眼睛与字标、低功耗模式、可隐藏 mascot、ZZZ 输入坞。
- 侧栏 DeepSeek 余额、今日 token、估算电费、峰谷时段。
- Fairy 语音包：`voicepack.json` 清单或 `01.mp3…20.mp3` 序号命名，支持逐句试听。
