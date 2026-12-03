# dsh-fairy

# Fairy Suite for DSH

给 [DSH（DeepSeek Harness）](https://github.com/deepseek-ai) 用的 Fairy 主题。装一个 Bundle，HDD 那套界面、新会话页的大眼睛和字标、全部开关、侧栏余额卡、Fairy 语音包，还有让小助手把回复念出来（走你自己电脑上的 GPT-SoVITS）全都到位。

> **发布名的事**：npm 上 `dsh-fairy` 已经被人占了，所以公开包叫 **`dsh-fairy-theme`**。仓库和本机 profile 里还是 `dsh-fairy`，打包脚本会在临时目录里改名。你安装时看市场条目或 tarball 就行，不用管这个差别。

## 装上之后会看到什么

- **ZZZ 黑灰皮肤**：三层卡片、黄色状态强调、网点加斜光、厚边框。日间是米白配色。不做鼠标「空洞」那种效果。
- **HDD 深色 / 日间主题**：DSH 自己的页面和第三方插件用的主题变量都统一了。
- **新会话页**：Fairy 的眼睛、`Fairy` 字标、中文副标题。正常模式下会呼吸、眨眼、旋转、泛涟漪。
- **字体**：界面文字优先用你本机的印品鸿蒙体，没装就回退思源黑体 / Noto Sans SC。代码和工具输出保持等宽，不会被改。
- **低功耗模式**：只留眨眼和每 4 秒的涟漪，停掉连续呼吸和旋转。系统开了「减少动态效果」的话动画会关掉。
- **输入框**：灰色厚框、静态黄绿焦点环、绿色发送盘。粗糙的故障切片和彩条都在，只是去掉了整屏抖动。
- **顶栏**：HDD 开关、明暗切换、会话统计。
- **侧栏**：DeepSeek 余额、今日 token、估算电费、峰谷时段。
- **Fairy 语音包**：填个目录就能让台词出声，可以逐句试听。
- **朗读回复**：每条回复旁边一个喇叭，点一下就念出来。

## 刚装好是什么样

复刻的是打包那台机器的桌面状态：已启用、深色、侧边栏 mascot 隐藏、正常功耗、输入坞高度 `132`。这些之后都能在设置里改。

**跟声音有关的功能默认全关**：朗读、语音包、语音服务都是关的。它们要靠你自己电脑上的 GPT-SoVITS 和音频文件，所以装完不会自己出声，也不会偷偷拉起任何进程。

## 怎么装

要求：Windows 11 + DSH Desktop 2.0.18 / Harness `0.2.1-rc.2`（Chromium 157）实测过。Bundle 声明的兼容范围是 `>=0.2.1-rc.2 <0.3.0`，其他版本有降级保护，但不保证像素级一致。

**这里不提供打包好的 tgz**，得从源码自己打一个。只要 Node.js 20+，不用 `npm install`——这个仓库没有任何运行时依赖。

1. 把仓库克隆下来，进到根目录，确认 `node -v` 是 20 以上，然后：

   ```sh
   npm run release
   ```

   这一条会先跑完 5 套测试，再打包，最后拿打出来的 tarball 自己去验身份、完整性、11 项功能标记和有没有混进私人路径。任何一步不过就停下，不会给你一个残缺的包。产物在 `release/dsh-fairy-theme-<version>.tgz`，旁边还有 `.sha256` 和 `release-manifest.json`。

   顺手核对一下也行（同一份源码在任何机器上打出来的哈希都一样）：

   ```powershell
   Get-FileHash '.\release\dsh-fairy-theme-1.2.6.tgz' -Algorithm SHA256
   Get-Content '.\release\dsh-fairy-theme-1.2.6.tgz.sha256'
   ```

   两处 SHA-256 得一样。

2. 在 DSH 里让 AI 执行（路径换成你实际的绝对路径）：

   ```text
   plugin_manager({ action: "install_bundle", target: "C:\\path\\to\\dsh-fairy-theme-1.2.6.tgz" })
   ```

   要是你这版 DSH 有图形化的「安装 Bundle / 从磁盘安装」，直接选那个 tgz 也行。

3. 确认它启用了（发布名是 `dsh-fairy-theme`），然后**完全退出 DSH Desktop 再打开**。Ctrl+R 只能刷新客户端，宿主和清单变不了。

4. 重启后该看到：新会话页有 Fairy 眼睛和字标；顶栏有 HDD 和明暗控制；设置里有「HDD 视觉」「Fairy 语音包」「Fairy 朗读回复」；侧栏有余额卡。没装 `channel-pack` 的话，渠道额度是空的，这是正常的。

5. **别**再同时装 `dsh-fairy-visual`、`dsh-balance-meter`、`dsh-model-balance`，这一个完整包已经把它们包进去了。

不用跑 `pnpm install`，没有运行时 npm 依赖，也别手改 profile 里的 `package.json` 或 `cordis.patch.yml`。

## 语音功能：得你自己配，包里没有

先说清楚这件事，省得你装完以为坏了：**插件不带任何音频、模型或字体**。这些东西几百 MB 起，版权也不都在作者手上，没法替你分发。

想让 Fairy 说话，你要自己准备下面这些。

### 一、台词语音包
链接: https://pan.删除baidu.com/s/1nt9删除Q6box35zUMb删除C4pBUxMg?pwd=rfz3

设置 →「HDD 视觉」→「Fairy 语音包」，填一个**你电脑上的绝对路径**，例如 `D:\Voice\fairy-native`。

> 别照抄文档里的示例路径，那指向的是别人硬盘。填你自己真实存在的目录。

目录里放音频有两种方式，插件都认：

**按序号命名（最省事）**

```
D:\Voice\fairy-native\
  01.mp3    ← 槽位 1（HERO_LINES 里 slot:1 那句）
  03.mp3    ← 槽位 3
  04.mp3    ← 槽位 4
  ...
  19.mp3    ← 槽位 19
```

目录一共 **20 个槽位**（`01`–`20`），但台词只占其中 12 个：`1 3 4 8 9 10 11 13 16 17 18 19`。剩下的 8 个空槽位，放了文件也不会被念，除非你自己在 `HERO_LINES` 里加一条对应 `slot` 的台词。

**或者写 `voicepack.json` 清单（可以跨文件名、也可以只配几句）**

```json
{
  "lines": {
    "1": "opening.mp3",
    "5": "idle.wav",
    "7": { "file": "idle_01.m4a" }
  }
}
```

也接受 `{ "files": ["a.mp3", "b.mp3", ...] }` 这种数组写法。清单的优先级高于序号推断；清单里没写的句子就静音，不影响别的句子。

支持 `mp3 / wav / ogg / m4a / flac / aac / opus / webm`。改完目录点「检查目录」会告诉你匹配到几句；下面每句编号都能单独试听。不想让它后台自动出声，就打开「只在试听时播放」。

**槽位号不是数组下标**，这点容易搞混。序号 N 对应源码 `HERO_LINES` 里 `slot === N` 的那条。所以删句子不会让后面的音频错位；想加句子，挑一个空槽位，在 `HERO_LINES` 里加 `{ slot, text, face }` 就行。

### 二、AI 补位音频

同一个设置页往下有「AI 语音包目录」和「启用 AI 补位」。把你自己用 GPT-SoVITS 合成的音频按槽位序号命名丢进去，原声缺的那几句就由它补上。

### 三、朗读回复（要你自己的 GPT-SoVITS）

这个不是内置 TTS。它调用的是**你自己装的** GPT-SoVITS HTTP 服务（默认 `http://127.0.0.1:9880`），插件只做同源代理转发——浏览器不能跨端口直连，所以由宿主代发。

**三步配好**

1. 自己装好 GPT-SoVITS，确认它的 `api` 服务能独立启动，`http://127.0.0.1:9880/docs` 能打开。
2. 设置 →「Fairy 朗读回复」里填：
   - **朗读服务地址**：留空就用 `http://127.0.0.1:9880`，只接受本机回环地址。
   - **参考音频**：一段 wav 的**绝对路径**。GPT-SoVITS 靠它定音色，**必填**。不填会给你一句明确提示，不会回退到什么假路径。
   - **语音服务三路径**（启动脚本 / Python 解释器 / 日志目录）：只有想让插件帮你启停服务时才要填。三个都留空，就只连你已经跑起来的那个服务。
3. 打开「启用朗读按钮」。点任意回复旁的喇叭就能念；再点一下是暂停/继续（不是停止）。

**其他开关**

- **自动朗读**：新回复生成完自动念。侧边栏 dock 上那个开关和设置页是同一个值：
  开着时读到一半关掉，会**立刻停**并清掉排队；关着时来了新回复不会念；**由关变开**会马上补念关闭期间新生成的那条（听过的旧回复不重念）；要是你正在手动点读，它不会打断，等那条念完再补。
- **朗读音量 / 语速**：语速 1 是原速，范围 `0.5–2`。
- **跳过代码块**：念之前把 Markdown 折成纯文本，免得把符号读出来。
- **单条朗读上限**：默认 600 字。太长的回复只念前 N 字，防止一整屏代码被整段朗读。

**缓存**

合成出来的音频按「文本哈希 → wav」缓存在 `~/.dsh/state/fairy-speak-cache`（可以用环境变量 `FAIRY_SPEAK_CACHE` 换目录），退出 DSH 时自动清空。清理只删 `<40 位十六进制>.wav` 这种本插件写入的文件，不会动你目录里的其他音频。

**没装 GPT-SoVITS 会怎样**

念不了，但**不影响主题**：喇叭按钮和「朗读回复」设置还在，点读会提示「朗读服务连接不上」。不想看到按钮，把「启用朗读按钮」关掉即可。

**隐私**

朗读的文本经本机回环代理发给**你自己的** 9880 服务，不出本机，不经过第三方。插件本身没有遥测。

## 跟其他插件共存

Fairy 只注册自己的 slot id，不替换别的插件的设置页、侧栏入口或顶栏按钮。主题通过 `--dsw-alias-*` / `--dsw-specific-*` 变量跟第三方页面融合，所以别的插件也会呈现 Fairy 配色——这是主题该有的行为，不是出错了。

- `dsh-better-sidebar`：共用 overlay 和 header 列表，各自的 id、顺序、DOM 都留着。
- `dsh-pojia`：它靠 `.dsh-fairy-session-metrics` 定位，这个类名和 header 顺序会保留。
- `dsh-our-free-model`：渠道数据是可选集成，没装的话后台采集安静降级。
- `dsh-context` / MemSearch：不接管它们隐藏或显示自己控件的规则。

别同时开另一个主题去覆盖同一组 DSH 变量。多个视觉主题一起启用，后加载的那个可能改颜色，但功能不受影响。

## 数据与隐私

- DeepSeek 凭据只在宿主端读，不进客户端 bundle。余额请求只发往当前登录账户的签发方或 DeepSeek 官方 API。签发方（`issuer`）限定 https 且必须是已知的 DeepSeek / 豆包域名，就算凭据被替换也发不到第三方主机去。
- 每日用量存在 `DSH_HOME/balance-meter-daily.json`，渠道快照存在 `DSH_HOME/model-balance-snapshot.json`。
- 旧版那个工作区镜像文件不再写死路径。真要用，可以在启动 DSH 前把 `FAIRY_BALANCE_MIRROR_FILE` 设成一个明确的绝对路径。
- 五条本机路由（`/balance-meter`、`/model-balance`、`/dsh-fairy-voice`、`/dsh-fairy-speak`、`/dsh-fairy-tts`）只接受本机回环连接，并校验 `Host` 必须是本机名，其余一律 403。还是别把 DSH Web 服务暴露到公网或不可信局域网。
- `/dsh-fairy-voice` 只读你在设置里填的那个目录：目录和候选文件都做真实路径（realpath）比对，路径穿越、符号链接越界一律拒绝，而且只放行音频扩展名。语音包不会上传任何东西。
- 朗读文本只发给你自己配置的本机 GPT-SoVITS，不出本机。
- 没有遥测、没有账号上传、没有第三方统计端点。

## 字体与还原度

界面文字优先用本机 `inpin hongmengti` / `印品鸿蒙体`，回退 `Source Han Sans SC` / `Noto Sans SC`，再回退 `Microsoft YaHei` / `PingFang SC` / `system-ui`。**字体不随包分发**，没装就用回退字体，字宽和换行可能跟你看到的截图不完全一样。代码块、工具输出和等宽内容不换字体。

印品鸿蒙体是非商用字体，来源和授权限制见 [FONT-LICENSES.md](FONT-LICENSES.md)。想完全复刻效果，请自行安装该字体。

## 卸载或回退

在插件管理器里禁用或卸载这个 Bundle 就行（发布名 `dsh-fairy-theme`，本地链接安装时叫 `dsh-fairy`）。你的设置留在 profile 覆盖层里，重装后还能接着用。发布 tarball 不需要本仓库的构建目录，也不需要开发者的任何路径。

## 许可证

新增定制用 MIT。Fairy-DSH 上游部分保留 Apache-2.0。静态 ZZZ 视觉和水印参考 dsh-theme-zzz，相关 MIT 原文在 `licenses/ZZZ-theme-MIT.txt`。详见 `LICENSE`、`NOTICE` 和 `licenses/`。Fairy、DSH、DeepSeek、Zenless Zone Zero 这些名字、商标和美术归各自所有者。
