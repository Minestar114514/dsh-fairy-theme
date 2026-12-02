# Changelog

这个包的所有重要改动。发布到 npm 上的名字是 `dsh-fairy-theme`；仓库和当前 Desktop profile 里还叫 `dsh-fairy`（见 README 的「怎么装」）。

## 1.2.6 — 2026-11-26

上架前那轮自检。主要修安全、可发布性和构建可复现，**界面外观不变**。

### 安全

- 五条本机回环路由（`/balance-meter`、`/model-balance`、`/dsh-fairy-voice`、`/dsh-fairy-speak`、`/dsh-fairy-tts`）统一走新的 `host/guard.js`：
  - 拿不到 `remoteAddress` 就**拒绝**（以前是放行的）。
  - 校验 `Host` 必须是本机名（`127.0.0.1` / `localhost` / `[::1]`），挡住 DNS rebinding。
- 语音包 `/audio`：目录和候选文件都做 `realpath` 比较，堵住符号链接 / NTFS junction 越界；带 `:` 的文件名（Windows 数据流和设备名）直接拒绝。
- 语音包和朗读缓存的 `Range` 请求：正确区分 suffix range（`bytes=-500` 以前被读成 `start=0,end=500`，播放器拖到末尾会返错区间）。
- 朗读缓存清理只删 `<40 位十六进制>.wav`。以前 `/clear` 和退出会删掉缓存目录下**所有** `*.wav`，目录要是被指到音乐文件夹就是数据丢失。
- `model-balance` 的 `byProvider` 改用 null-prototype 容器，`__proto__` / `constructor` 再也污染不了 `Object.prototype`；落盘临时文件名加了 pid + 随机串，并发 POST 不再互相覆盖。
- `createReadStream` 全都挂了 `error` 监听。以前文件在 `stat` 和首读之间消失会**把整个宿主进程打崩**。
- `/dsh-fairy-speak/stream` 补了 2000 字上限（原本只有 `POST /tts` 校验）。
- `account grant` 的 `issuer` 限定 https 加域名白名单，凭据文件被换了也发不到任意主机去。
- `/dsh-fairy-tts` 的请求体超限改成立即 413 + `req.destroy()`（以前只是停止收集）。

### 修正

- **清掉了全部硬编码开发者路径。** `F:\FairyVoice\...` 曾经作为「默认值」随包发布：参考音频、Python 解释器、启动脚本、日志目录、`spawn` 的 `cwd`。陌生人点「启动语音服务」只会看到指向别人磁盘的报错。现在：
  - 参考音频改成设置项 `speakRefAudio`（或环境变量 `FAIRY_REF_AUDIO`），留空时返回一句能看懂的提示，而不是一个假路径。
  - `python` / `logDir` 默认由启动脚本所在目录推断，`cwd` 用脚本自己的目录。
  - 启动前校验脚本和解释器存在且是绝对路径，缺了会报出**具体是哪个字段**。
- 设置页里两处说明文字和一处占位符也写死了开发者磁盘路径，换成通用示例。
- 语音服务「收养」校验：以前端口上任何返回 <500 的服务都会被当成 GPT-SoVITS 接管（`pid=0`），结果就是永不启动自己的服务、用户永远没声音。现在要求 `/docs` 内容得像 GPT-SoVITS。
- `dispose()` 清理全部定时器（`warmTimer`、stop 兜底定时器）。以前插件卸载后还在轮询 127.0.0.1。
- 设置页「朗读回复」新增「参考音频」一行；`ttsPython` / `ttsScript` / `ttsPort` / `ttsLogDir` 这四项以前只存在于 Config，客户端从没暴露过，用户无从修改。

### 性能

- 去掉重复的内联图片：`runningEousCss` 里同一张 71 KB 的 webp 出现了两次，提取成常量后 **bundle 少了 71,098 字节**，注入的 CSS 逐字节不变。
- 唯一那个常驻的 `requestAnimationFrame` 循环（眼睛的连续动效）以前只受「暂停」一个条件约束：
  - `prefers-reduced-motion` 下它还在每帧改写 7+ 个节点的 `transform`；
  - 「低功耗」设置只关了 CSS 动画，JS 每帧开销照旧。

  现在两者都会真正停掉循环，切换设置或系统偏好时即时生效。
- 朗读模块的 `MutationObserver`（监听整个 `document.body`，每次变更都全量 `querySelectorAll` 消息行）以前 `dispose()` 写好了却没有调用点，插件卸载后还在扫。现在挂到插件作用域的清理里了。

### 构建与发布

- `build/merge-bundles.mjs` 改成**默认 dry-run**：`packages/dsh-fairy/lib/client.js` 已经是正式源码，重新合并会删掉 `speak.js` / `voice-pack.js` / ZZZ 样式表 / 侧边栏 dock（实测 900,205 → 572,243 字节）。真要删功能得显式加 `--force`。
- `verify --build` 不再重建并合并旧源包，只跑校验；重建旧源分件改成 `--rebuild-halves` 显式开关。CI 因此不会在发布前把功能清空。
- `verify.mjs` 的产物断言从「三个 part 合上了」扩展成逐项检查朗读、语音包、TTS、dock、自动朗读、ZZZ 样式、hero 这些**只在合并产物里存在的功能**。
- `build/pack-release.mjs` 会在临时暂存目录里改名后再打包（`dsh-fairy` → 发布名），仓库和 live profile 的身份保持不变。
- 新增 `host/guard.js` 的契约测试 `build/test-guard.mjs`。

### 文档

- 补了 `homepage` / `repository` / `bugs` / `publishConfig`（以前四项全缺，市场条目上根本没有源码入口）。
- 补了这个文件。
- README 增加了「朗读回复」章节（以前整篇 0 次提到朗读/TTS/9880/GPT-SoVITS，可代码里明明有完整的设置分区 + 侧栏 dock + 三条宿主路由）。
- 删掉了已经失效的「身份『铃』」描述（身份模块在 1.2.4 之前的重构里就移除了）。

## 1.2.5 — 2026-11-21

- 去掉 `body` 上的 `background-attachment:fixed`，重绘时不再反复合成固定背景层。
- 故障转场克隆提速：只有属性值含 `url(#…)` 或以 `#` 开头时才回写，值没变就跳过 `setAttribute`。
- 侧栏底板**保留** `background-attachment:fixed`（改了会变水印摆位）。

## 1.2.4 — 2026-11-20

- 历史会话选中行改成内描边（`inset 0 0 0 1.5px`），解决被 `overflow-x:hidden` 裁掉左右两边、看着像「缺边」的问题。

## 1.2.3 — 2026-11-20

- 历史会话滚动恢复：卡片不再 `overflow:hidden`，内层 `[role="tree"]` 保持 `overflow-y:auto`。
- 滚动条那条色带的隐藏规则改写到真正的滚动容器上。

## 1.2.2 — 2026-11-19

- 中心会话层加了 629×600 静态 ZZ 水印（`auto 56vh`，`50% 46%`）。
- 日间主题在水印上叠 90% 米白遮罩。
- 网点改成真正的四层 6px 平铺。
- 输入框完整还原：保留 DOM / grid / 滚动 / 附件 / 控件定位，旧金属材质只 `visibility:hidden`，不删几何节点。

## 1.2.1 及更早

- 单包合并：视觉主题、余额卡、渠道额度采集合成 `dsh-fairy` 一个 Bundle。
- HDD 深色/日间主题、Fairy 眼睛和字标、低功耗模式、可隐藏 mascot、ZZZ 输入坞。
- 侧栏 DeepSeek 余额、今日 token、估算电费、峰谷时段。
- Fairy 语音包：`voicepack.json` 清单或 `01.mp3…20.mp3` 序号命名，支持逐句试听。
