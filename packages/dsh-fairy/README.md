# dsh-fairy

一个面向 DeepSeek Harness（DSH）的完整 Fairy 单包主题。安装一个 Bundle，即可获得 HDD 界面、Fairy 眼睛与新会话品牌、侧栏余额卡、可选的渠道余额采集、Fairy 语音包，以及把回复朗读出来（本地 GPT-SoVITS）。

> **发布名**：npm 上 `dsh-fairy` 已被他人占用，公开包以 **`dsh-fairy-theme`** 发布。仓库与本地 profile 仍使用 `dsh-fairy`；打包脚本在暂存目录里改名，仓库内的名称不变。安装时以市场条目或 tarball 为准，不需要关心这个差异。

## 包含的界面与开关

- 完整静态 ZZZ 黑灰皮肤：三层卡片、黄色状态、网点/斜光和厚框；日间使用米白 ZZZ 配色，不做鼠标「空洞」。
- HDD 深色 / 日间主题，统一 DSH 原生页面和第三方插件使用的主题变量。
- 新会话 Fairy 眼睛、`Fairy` 字标与中文副标题；正常模式包含呼吸、眨眼、旋转和圆形涟漪。
- 全局界面文字优先使用本机印品鸿蒙体，未安装时回退思源黑体 / Noto Sans SC；代码与工具输出保持等宽字体。
- 低功耗模式保留眨眼与每 4 秒涟漪，停止连续呼吸和旋转；系统 `prefers-reduced-motion` 会关闭动画。
- 可隐藏的会话响应式 mascot、ZZZ 输入坞、侧栏/历史区/滚动条与转场。
- 完整 HDD 故障切片、彩色条和色彩闪烁；仅取消整屏抖动。快照不读取真实滚动位置，因此惰性快照可能从滚动起点显示，但真实页面滚动不受影响。
- 中心会话区带静态 ZZ 水印和真正的 6px 网点；输入框使用灰色厚框、静态黄绿焦点环与绿色发送盘，保留全部输入功能和控件。
- 眼睛显示与动画保持原样；右下角其他插件人物不做改色或接管。
- 顶栏 HDD 开关、明暗切换、会话统计。
- 设置页：HDD 开关、日间模式、mascot 显示、低功耗。
- 新会话页 20 句台词全部取官方 TextMap 的 Fairy 专属命名空间（`HollowFairy_*`、`Tips_100xxx`），可在游戏文本库中按 key 反查。
- Fairy 语音包：填一个绝对目录路径即可让台词出声。优先读目录内 `voicepack.json`，没有则按 `01.mp3…20.mp3` 序号命名自动匹配；支持 mp3/wav/ogg/m4a/flac/aac/opus/webm。可设音量、可只保留试听、可逐句试听。
- 朗读回复：每条回复旁出现一个喇叭按钮，点一下把这条回复念出来；也可开「自动朗读」让新回复自动念。走本机 GPT-SoVITS HTTP 服务，经宿主同源代理转发。
- mascot 缩放 `0.55–1`、速度 `0.7 / 1 / 1.5`、输入坞高度 `132–420` 通过现有控制项持久化。
- 侧栏 DeepSeek 余额、今日 token、估算电费和峰谷时段。
- 可选 `channel-pack` 渠道余额与用量采集；没有该服务时不显示渠道数据，也不影响主题。

## 首次安装默认状态

复刻打包时的桌面状态：`enabled: true`、深色主题、隐藏侧边栏 mascot、正常功耗、输入坞高度 `132`。所有选项都可之后在设置中修改。

朗读、语音包、语音服务默认**关闭**：它们依赖本机的 GPT-SoVITS 安装和音频文件，装好插件不会自动出声，也不会自动拉起任何进程。

## 安装

要求：Windows 11 + DSH Desktop 2.0.18 / Harness `0.2.1-rc.2`（Chromium 157）已实测；Bundle 声明的兼容范围为 `>=0.2.1-rc.2 <0.3.0`。其他版本使用内置降级保护，但不承诺像素级一致。安装成品不需要 Node.js 或 npm 依赖；只有从源码构建时才需要 Node.js 20+。

1. 下载 Release 中的 `dsh-fairy-theme-<version>.tgz` 与对应 `.sha256`。先在 PowerShell 核对哈希（路径换成实际下载位置）：

   ```powershell
   Get-FileHash 'C:\path\to\dsh-fairy-theme-1.2.6.tgz' -Algorithm SHA256
   Get-Content 'C:\path\to\dsh-fairy-theme-1.2.6.tgz.sha256'
   ```

   两处 SHA-256 必须一致。
2. 在 DSH 中让代理执行（路径换成实际绝对路径）：

   ```text
   plugin_manager({ action: "install_bundle", target: "C:\\path\\to\\dsh-fairy-theme-1.2.6.tgz" })
   ```

   若当前版本提供图形化“安装 Bundle / 从磁盘安装”，也可直接选择该 tarball。
3. 确认已启用（市场安装时名为 `dsh-fairy-theme`），完全退出并重启 DSH Desktop。仅 Ctrl+R 可以更新客户端，但宿主与清单更新需要重启。
4. 重启后检查：新会话应出现 Fairy 眼睛与字标；顶栏有 HDD/明暗控制；设置中有“HDD 视觉”“Fairy 语音包”“Fairy 朗读回复”；侧栏有余额卡。没有 `channel-pack` 时，仅渠道额度为空。
5. 不要同时安装 `dsh-fairy-visual`、`dsh-balance-meter` 或 `dsh-model-balance`；完整单包已经包含它们。

无需运行 `pnpm install`，无需任何运行时 npm 依赖，也不要手工编辑 profile 的 `package.json` 或 `cordis.patch.yml`。

## 与其他插件共存

Fairy 只注册自己的 slot id，不替换其他插件的设置页、侧栏入口或顶栏按钮。主题通过 `--dsw-alias-*` / `--dsw-specific-*` 变量与第三方页面融合，因此其他插件也会呈现 Fairy 配色，这是主题的预期行为。

- `dsh-better-sidebar`：共享 overlay 与 header 列表，保留各自 id、顺序和 DOM。
- `dsh-pojia`：保留它用于定位的 `.dsh-fairy-session-metrics` 与 header 顺序。
- `dsh-our-free-model`：渠道数据是可选集成，未安装时后台采集安静降级。
- `dsh-context` / MemSearch：不接管它们隐藏或显示自己控件的规则。

不要用另一个主题同时覆盖同一组 DSH 变量。多个视觉主题同时启用时，后加载者可能改变颜色，但不影响功能。

## 数据与隐私

- DeepSeek 凭据只在宿主端读取，不进入客户端 bundle；余额请求只发往当前登录账户签发方或 DeepSeek 官方 API。账户签发方（`issuer`）限定为 https 且必须是已知 DeepSeek / 豆包域名，凭据被替换也不会把令牌发往第三方主机。
- 每日用量保存在 `DSH_HOME/balance-meter-daily.json`，渠道快照保存在 `DSH_HOME/model-balance-snapshot.json`。
- 旧版工作区镜像文件不再写死。确有需要时，可在启动 DSH 前设置 `FAIRY_BALANCE_MIRROR_FILE` 为明确的镜像绝对路径。
- 五条本机路由（`/balance-meter`、`/model-balance`、`/dsh-fairy-voice`、`/dsh-fairy-speak`、`/dsh-fairy-tts`）只接受本机回环连接，并校验 `Host` 必须是本机名；其余请求一律 403。仍不要把 DSH Web 服务暴露到公网或不可信局域网。
- `/dsh-fairy-voice` 只读取你在设置里填写的那个目录：目录与候选文件都做真实路径（realpath）比对，路径穿越、符号链接越界一律拒绝，且只放行音频扩展名。语音包不会上传任何内容。
- 朗读文本只发给你自己配置的本机 GPT-SoVITS 服务，不出本机。
- 没有遥测、账号上传或第三方统计端点。

## 字体与还原度

全局界面文字优先使用本机 `inpin hongmengti` / `印品鸿蒙体`，回退 `Source Han Sans SC` / `Noto Sans SC`，再回退 `Microsoft YaHei` / `PingFang SC` / `system-ui`。字体不随包分发；未安装时使用回退字体，字宽和换行可能不同。代码块、工具输出和等宽内容不切换字体。来源与非商用限制详见 [FONT-LICENSES.md](FONT-LICENSES.md)。

## Fairy 语音包

设置页「Fairy 语音包」里填一个**绝对目录路径**（例如 `D:\voice\fairy`），打开总开关即可。目录里的音频有两种组织方式，插件会自动识别：

**方式一：按序号命名（最简单）**

```
D:\voice\fairy\
  01.mp3    ← 第 1 句
  02.mp3    ← 第 2 句
  ...
  20.mp3
```

**方式二：`voicepack.json` 清单（可跨文件名、可只配部分句子）**

```json
{
  "lines": {
    "1": "opening.mp3",
    "5": "idle.wav",
    "7": { "file": "idle_01.m4a" }
  }
}
```

也接受 `{ "files": ["a.mp3", "b.mp3", ...] }` 的数组写法。清单优先于序号推断；清单里没写的句子就静音，不影响其它句子。

支持 `mp3 / wav / ogg / m4a / flac / aac / opus / webm`。改完目录后点「检查目录」会显示匹配到几句；在下方点任意一句编号可以单独试听。若不想后台自动出声，打开「只在试听时播放」。

台词与序号是一一对应的：序号 N 就是新会话页那 20 句里第 N 句（顺序见 `lib/client.js` 的 `HERO_PLACEHOLDERS`）。

## 朗读回复（需要本机 GPT-SoVITS）

主题可以把助手的回复念出来。这不是内置 TTS：它调用**你自己装的** GPT-SoVITS HTTP 服务（默认 `http://127.0.0.1:9880`），插件只做同源代理转发 —— 浏览器不能跨端口直连，所以由宿主代发。

**三步配好**

1. 装好 GPT-SoVITS，能独立启动它的 `api` 服务，`http://127.0.0.1:9880/docs` 能打开。
2. 设置 →「Fairy 朗读回复」里填：
   - **朗读服务地址**：留空即用 `http://127.0.0.1:9880`，只接受本机回环地址。
   - **参考音频**：一段 wav 的**绝对路径**。GPT-SoVITS 用它来确定音色，必填；不填会返回一句明确提示，不会退回到任何假路径。
   - **语音服务三路径**（启动脚本 / Python 解释器 / 日志目录）：想让插件帮你启停服务时才需要，都留空则只用「朗读服务地址」连接已启动的服务。
3. 打开「启用朗读按钮」。点任意回复旁的喇叭即可念；再点一下变暂停/继续（不是停止）。

**可选开关**

- **自动朗读**：新回复生成完自动念。侧边栏 dock 的开关与设置页是同一个值：
  开着时读到中途关掉会**立即停止**并清掉排队；关着时来了新回复不会念；**由关变开**会立刻补念关闭期间新生成的那条（已听过的旧回复不重念）；如果此时正在手动点读，不打断它，等那条念完再补。
- **朗读音量 / 语速**：语速 1 为原速，`0.5–2`。
- **跳过代码块**：朗读前把 Markdown 折成纯文本，避免把符号念出来。
- **单条朗读上限**：默认 600 字，超长回复只念前 N 字，防止一屏代码被整段朗读。

**缓存与清理**

合成音频按「文本哈希 → wav」缓存在 `~/.dsh/state/fairy-speak-cache`（可用环境变量 `FAIRY_SPEAK_CACHE` 改目录），退出 DSH 时自动清空。清理只删 `<40 位十六进制>.wav` 这种本插件写入的文件，不会动目录里的其他音频。

**不装 GPT-SoVITS 会怎样**

读不了，但不影响主题：喇叭按钮和「朗读回复」设置仍在，点读会返回「朗读服务连接不上」。把「启用朗读按钮」关掉即可让按钮消失。

**隐私**

朗读文本经本机回环代理发给**你自己的** 9880 服务，不出本机、不经过第三方。插件本身没有遥测。

## 卸载或回退

在插件管理器禁用或卸载该 Bundle 即可（发布名 `dsh-fairy-theme`，本地链接安装时名为 `dsh-fairy`）。用户设置保留在 profile 的覆盖层中，重新安装后可以继续使用。发布 tarball 不需要本仓库的构建目录，也不需要开发者的任何路径。

## 许可证

新增定制采用 MIT；Fairy-DSH 上游部分保留 Apache-2.0；静态 ZZZ 视觉与水印参考 dsh-theme-zzz，相关 MIT 原文保存在 `licenses/ZZZ-theme-MIT.txt`。详见 `LICENSE`、`NOTICE` 与 `licenses/`。Fairy、DSH、DeepSeek、Zenless Zone Zero 等名称、商标和美术归各自所有者。
