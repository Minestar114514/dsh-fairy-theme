# Fairy Suite for DSH

给 [DSH（DeepSeek Harness）](https://github.com/deepseek-ai) 用的 Fairy 主题。装一个 Bundle，HDD 那套界面、新会话页的大眼睛和字标、全部开关、侧栏余额卡、Fairy 语音包，还有让小助手把回复念出来（走你自己电脑上的 GPT-SoVITS）全都到位。

> 现在发的是 `dsh-fairy-theme` **1.2.6**。仓库里和本机 profile 里它都还叫 `dsh-fairy`，只有打包那一刻会在临时目录里改名。实测跑得起来的是 Windows 11 + DSH Desktop 2.0.18 + Harness `0.2.1-rc.2`。

## 长什么样

四张实机截图，都是这台机器上跑的（Windows 11 / DSH Desktop 2.0.18）。

**新会话页** —— Fairy 眼睛、Fairy 字标和副标题、背后的 ZZ 水印、下面的输入坞：

![新会话页](docs/screenshots/new-conversation.png)

**对话中** —— 会话纸面保持透明让 ZZ 水印露出来，顶栏向右渐隐，输入坞是灰色厚框配黄绿焦点环：

![对话页](docs/screenshots/conversation.png)

**Fairy 吉祥物** —— 这是那个在会话里转悠的小家伙，两种状态：

| 睁眼 | 半闭（眨眼） |
| --- | --- |
| ![睁眼](docs/screenshots/mascot-open.png) | ![眨眼](docs/screenshots/mascot-blink.png) |

侧栏还有余额卡（DeepSeek 余额 / 今日 token / 估算电费 / 峰谷时段）和一个 Fairy 快捷控制 dock，都在这几张图里。
## 怎么装

**插件仓库（这个）** 只放源码，不提供打包好的 tgz。你自己（或者你的智能体）从源码构建一个出来，再装进去——构建是确定性的，同样的源码打出来的字节完全一样。

**资源包（语音模型 / 台词语音 / 启动脚本 / 字体）** 在这：
https://pan.删除baidu.com/s/1nt9删除Q6box35zUMb删除C4pBUxMg?pwd=rfz3

把下面这段直接丢给你的智能体，然后下载好资源包，把绝对路径给它，让它照做：

```text
把 https://github.com/Minestar114514/dsh-fairy-theme 克隆到本地，然后：

【装插件】
1. cd 进仓库根目录，确认 node -v 是 20 或更高
2. 跑 npm run release        # 校验 + 打包 + 对产物校验，全程无 npm 依赖
3. 产物在 release/dsh-fairy-theme-<version>.tgz，同时有 .sha256 和 manifest
4. 用 plugin_manager({ action: "install_bundle", target: "<那个 tgz 的绝对路径>" }) 装上
5. 完全退出 DSH Desktop 再重新打开

【配语音，可选，不配也能用主题】
6. 我这边的资源包已经解压在：<在这里填你的资源包绝对路径，例如 D:\Voice\Fairy资源包>
   请据此把设置页的「Fairy 语音包」指向 <资源包>\02-语音资源\voicepack-native，
   「AI 语音包目录」指向 <资源包>\02-语音资源\voicepack-ai
```

一共要三步，每步都别跳：

1. **构建**：`npm run release`。它会先跑完 5 套测试（`build/verify.mjs --build`），再打包，最后拿打出来的 tarball 自己去验身份、完整性、11 项功能标记和有没有混进私人路径。任何一步不过就停下，不会给你一个残缺的包。只需要 Node.js 20+，**不用 `npm install`**，这个仓库没有任何运行时依赖。
2. **安装**：`plugin_manager({ action: "install_bundle", target: "<tgz 的绝对路径>" })`。要是你那版 DSH 有图形化的"从磁盘安装 Bundle"，直接选那个 tgz 也行。
3. **重启**：**完全退出 DSH Desktop 再打开**。Ctrl+R 只刷客户端，宿主和清单变不了。

> 装完想核对一下也行：`Get-FileHash release\dsh-fairy-theme-1.2.6.tgz -Algorithm SHA256`，和旁边那个 `.sha256` 文件对一下。同一份源码在任何机器上打出来的哈希都一样，所以你那份跟别人那份对得上，就说明源码没被动过。

界面长什么样、默认值是什么、隐私怎么处理、跟别的插件怎么相处，都写在 [packages/dsh-fairy/README.md](packages/dsh-fairy/README.md)。

**就装这一个。别再启用那四个老分包。**

## 语音功能：装完不会自己出声，资源包补上

这一点先讲清楚，免得装完以为坏了。插件本体**不带**任何音频、模型或字体——那些东西几百 MB 起，塞不进一个插件包。所有跟声音有关的功能默认全关：不会有进程被拉起，也不会有声音。

**声音相关的东西都在资源包里**，它跟插件是分开的两份东西：

**通过网盘分享的文件：Fairy.zip**
链接: https://pan.删除baidu.com/s/1nt9删除Q6box35zUMb删除C4pBUxMg?pwd=rfz3 提取码: rfz3

> 链接里的「删除」二字是防爬标记，使用时去掉，即
> `https://pan.baidu.com/s/1nt9Q6box35zUMbC4pBUxMg?pwd=rfz3`

| 你要有的 | 干什么用 | 资源包里在哪 |
| --- | --- | --- |
| 台词语音（20 句） | 新会话页那 12 句台词念出声 | `02-语音资源\voicepack-native` |
| AI 补位音频 | 原声缺哪句，就用合成的补上 | `02-语音资源\voicepack-ai` |
| 推理权重 + 参考音色 | 让 GPT-SoVITS 能发出 Fairy 的声音 | `03-语音模型` |
| 启动脚本 | 一键把语音服务跑起来 | `06-启动脚本\start_tts.py` |

> ⚠️ `03-语音模型\训练数据集\` 里的音频若含第三方游戏语音，**版权不属于插件作者**。仅作私人训练备份随包提供，请勿二次分发或商用。

**先把资源包解压到你自己的一个目录**，比如 `D:\Voice\fairy-resource`。下面提到「路径」的地方，都填你自己解压出来的实际位置——每个人放哪个盘不一样，所以这里不写死。

### 一、语音包目录（台词）

设置 →「HDD 视觉」→「Fairy 语音包」，填台词语音包那个目录的绝对路径，也就是资源包里 `02-语音资源\voicepack-native` 解压后的位置。

> 别照抄示例路径，那指向的是别人硬盘。填你自己真实存在的那个。
目录里放音频有两种规矩，插件都能认：

**按序号命名（最省事）**

```
D:\Voice\fairy-native\
  01.mp3    ← 槽位 1
  03.mp3    ← 槽位 3
  04.mp3    ← 槽位 4
  ...
```

目录一共 **20 个槽位**（`01`–`20`），但台词只用其中 12 个：`1 3 4 8 9 10 11 13 16 17 18 19`。其他槽位放了文件也不会被念。

**或者写个 `voicepack.json` 清单**

```json
{
  "lines": {
    "1": "opening.mp3",
    "5": "idle.wav"
  }
}
```

支持 `mp3 / wav / ogg / m4a / flac / aac / opus / webm`。填完点「检查目录」会告诉你匹配上几句。

### 二、AI 补位目录

同一个设置页往下，有「AI 语音包目录」和「启用 AI 补位」。把 GPT-SoVITS 合成出来的音频按槽位序号命名丢进去，原声缺的那几句就由它补。

### 三、让助手把回复念出来

这一步要**你自己装 GPT-SoVITS**，插件不打包它。装好之后确认它的 `api` 服务能启动、`http://127.0.0.1:9880/docs` 打得开，然后回到设置页填：

- **朗读服务地址**：留空就是 `http://127.0.0.1:9880`
- **参考音频**：一段 wav 的绝对路径，GPT-SoVITS 拿它定音色，**这个必填**
- **启动脚本 / Python 解释器 / 日志目录**：只有想让插件帮你启停服务时才要填；都留空就用已经跑起来的那个服务

填完打开「启用朗读按钮」，每条回复旁边就会多个喇叭。

> 不想折腾也没关系。不配这些，主题本身**完全正常**——只是没有声音。把「启用朗读按钮」关掉，喇叭按钮也就不显示了。

### 关于分发的边界

仓库（git）里**没有**、也**不会有**这些东西：语音音频、GPT-SoVITS 权重、训练集、字体文件。原因很简单：几百 MB，塞进 git 会让仓库没法用；版权也不都在作者手上。

这些东西都在上面那个**网盘资源包**里，你需要的时候去下就行——只是不放在代码仓库里而已。

如果你自己做了一套语音包想分享，**请单独发布**，别塞进这个插件包——`verify-release.mjs` 会拦下不该出现在包里的私人路径。

## 仓库里都有什么

| 路径 | 干什么用的 |
| --- | --- |
| `packages/dsh-fairy/` | 真正发布的那一个完整包。宿主、客户端、patch、语言包、图标、文档、许可证全在这儿 |
| └ `lib/client.js` | **这才是正式源码**（原因见下面〈一个坑〉），不再从老分包拼出来 |
| └ `host/guard.js` | 五条本机路由共用的门卫，管 Host 和回环校验，顺带保护 stream |
| `packages/dsh-fairy-visual/` | 老分件 A。**不是**发布物的来源，留着只为跑回归 |
| `packages/dsh-balance-meter/` | 老分件 B：余额卡和它的契约测试 |
| `packages/dsh-model-balance/` | 老分件 C：渠道额度采集 |
| `vendor/` | 干净克隆要用的原始客户端和诊断输入，不依赖仓库外面的目录 |
| `build/merge-bundles.mjs` | 老的合并脚本。**默认只演练不落盘**，先告诉你它会删掉什么 |
| `build/dedupe-eous-webp.mjs` | 一次性的小手术：把 Eous 样式表里重复的内联 webp 抽成常量 |
| `build/verify.mjs` | 一键体检。`--build` 只跑测试，`--rebuild-halves` 才会重建老分件 |
| `build/test-guard.mjs` | `host/guard.js` 的契约测试（回环、Host、DNS rebinding、stream 崩不崩） |
| `build/test-merged-client.mjs` | 拿假的 0.2.x context 试，看 5 类 slot 和"只订阅一次设置"是否成立 |
| `build/test-package.mjs` | 查发布包文件齐不齐、默认配置对不对、语法过不过、有没有漏私人路径和密钥 |
| `build/pack-release.mjs` | 在临时目录改名 → 打包 → 出 SHA-256 和 manifest |
| `build/verify-release.mjs` | 拿**已经打好的 tarball** 去验身份、完整性和功能标记 |

## 一个坑：别去跑老合并链

`packages/dsh-fairy/lib/client.js` 是**正式源码，直接改它**。它以前是三个老分包拼出来的，但现在朗读（`speak.js`）、语音包（`voice-pack.js`）、ZZZ 样式表、侧栏 dock、TTS 设置界面**只活在这一个文件里**，三个老分包里根本没对应源码。

你要是手一抖重跑一遍老合并链，它们会**悄悄消失**。实测过（2026-11-26，v1.2.5 的树）：

| | 字节数 | `//#region` 块 |
| --- | --- | --- |
| 合并产物 | 900,205 | 58 |
| 重新合并后 | 572,243 | 56（`speak.js`、`voice-pack.js` 没了，`style.js` −230,750，`index.js` −46,953） |

而且完整的旧链路（compat → patch-balance → merge）压根跑不完：重建出来的 visual 分件还带着 `ae0a894` 早就删掉的 identity 命名空间，merge 会撞在自己的 `no old identity namespace` 断言上。

所以规矩是：

- `merge-bundles.mjs` 默认 **dry-run**，只报告会丢什么、不写文件。真想删功能得显式 `--force`。
- `verify --build` **不再**重建合并，只跑测试。要重建老分件请用 `--rebuild-halves`。
- CI 的发布流程只做校验，绝不重建客户端。

## 自己出发布物

只要 Node.js 20+，不用装任何 npm 依赖，也不需要原始的 Fairy-DSH 仓库。

```sh
npm run release          # = build + pack + verify-release
# 想分步走：
npm run build            # 校验（不重建客户端）
npm test                 # guard / merged-client / package / balance 契约
npm run pack:plugin      # 临时改名 → release/dsh-fairy-theme-<ver>.tgz
npm run verify:release   # 对 tarball 验身份、完整性、功能标记、有没有私人路径
```

产物落在 `release/` 里：

- `dsh-fairy-theme-1.2.6.tgz`
- `dsh-fairy-theme-1.2.6.tgz.sha256`
- `release-manifest.json`（`publishName` 和 `repoName` 两个身份都在里面）

### 打包的时候为什么要改名

因为 npm 上 `dsh-fairy` 早被别人占了（`0.0.1`，2026-09-10 占的）。但仓库和本机 profile 还得继续叫 `dsh-fairy`——那是 live profile 依赖和 `dsh.profile.bundles` 里写死的身份，改工作树会让客户端模块 id 跟着变（DSH 是从包名派生 id 的），正在跑的主题就得重启才能恢复。

所以改名只发生在 `pack-release.mjs` 的临时目录里，一次性改这几处：`package.json` 的 `name`、`cordis.patch.yml` 的加载行 `name`、`lib/index.js` 的 `export const name`、`lib/client.js` 里 `__ModuleLoader__.load({ id })` 和 `module.exports.name`。设置命名空间 `fairy` 是另一码事（它是设置行 id），**不动**。

## 体检本机 DSH

公开构建不猜你的 DSH 装在哪。要查本机 profile / runtime 时：

```powershell
$env:DSH_APP_DIR = 'X:\path\to\DSH Desktop\resources\app'
npm run verify:desktop
node build/post-restart-check.mjs
```

也可以用 `DSH_PROFILE_DIR` 指定 profile、`DSH_DESKTOP_LOG_DIR` 指定日志目录。`post-restart-check.mjs --record` 会把本地版本基线写进已经被 git 忽略的 `.local/`。

profile 根上那条 `- id: fairy` 是合法的用户设置覆盖，不会被误判成重复 insert。别手工再加第二条同名 insert。

## 跟别的插件怎么相处

- **设置**：老的 `ctx.settingsScope` → 0.2.x 的 `remote.settings` → 再不济就内存降级。合并后两个老命名空间共用一个 `fairy` 文档和一个 revision。
- **会话**：老的 sessions snapshot → DOM 语义标记。观察器只处理跟会话有关的变更，dispose 时把 RAF / timer 全取消。
- **模块**：视觉、余额、渠道采集各自在独立作用域和 `try/catch` 里跑。一个半区挂了不会拖垮别的界面。
- **UI**：只用 Fairy 自己的 slot id。`better-sidebar`、Pojia、MemSearch、our-free-model 这些都原样留着。
- **主题**：第三方页面通过 DSH 变量继承 Fairy 配色，不去复制也不接管人家的组件。
- **动态效果**：正常模式保留现在的设计；低功耗和 `prefers-reduced-motion` 都会**真把常驻 rAF 循环停掉**（1.2.6 起，以前只关 CSS）。
- **升级**：认不出来的服务或 DOM 就降级，不会为了"必须完整启动"而切进安全模式。

详细边界和验证过的 slot 归属见 [docs/COMPATIBILITY.md](docs/COMPATIBILITY.md)，ZZZ 换肤规则见 [docs/ZZZ-ADAPTATION.md](docs/ZZZ-ADAPTATION.md)，最终逐项验收结果见 [docs/RELEASE-AUDIT.md](docs/RELEASE-AUDIT.md)。

## 安全与隐私

`.credentials.yaml`、个人快照、用户配置、本机路径，一样都不会打进包里。

五条本机路由（`/balance-meter`、`/model-balance`、`/dsh-fairy-voice`、`/dsh-fairy-speak`、`/dsh-fairy-tts`）统一走 `host/guard.js`：

- socket 必须是回环地址，**拿不到 `remoteAddress` 就一律拒绝**（以前是放行的）；
- `Host` 必须是 `127.0.0.1` / `localhost` / `[::1]`（可以带端口），否则 403 —— 这是为了挡 DNS rebinding，只查 `remoteAddress` 挡不住。

凭据只在宿主端读，客户端里根本没有凭据字段。账户签发方（`issuer`）限定 https + 已知域名白名单。公开包 gate 和 `verify-release` 都会扫开发者路径和疑似密钥，而且是**先把注释和行内代码剥掉再判**——文档里提路径可以，可执行代码里不行。

不过还是那句：别把 DSH 的 Web 服务暴露到公网或不可信网络。

## 这个仓库怎么发

这个目录可以直接当一个独立仓库的根。`packages/dsh-fairy/package.json` 里 `homepage` / `repository` / `bugs` 都填好了真实地址。

**有意不发布预编译的 tgz。** 想用的人从源码构建，构建过程是确定性的，谁打都一样。这样不用有人替一个二进制文件背书，也不会出现"仓库里的源码跟发出去的包对不上"这种事——1.2.5 那次就是包比源码少了三个文件、少了一整个朗读功能，好几个月没人发现。

`.github/workflows/verify.yml` 是给 push 到 `main` 的改动做校验的：跑构建、跑测试、打出 tarball 再对这一份产物验一遍。它**不上传也不发布**任何东西，只是证明源码现在还能产出可用的包。日常不需要它：别人 clone 下来跑 `npm run release` 就够了。

## 许可证

新增的定制部分走 MIT。Fairy-DSH 上游是 Apache-2.0，原 NOTICE 保留。静态 ZZZ 视觉和水印参考了 dsh-theme-zzz，MIT 原文在 `licenses/`。详见 [LICENSE](LICENSE)、[NOTICE](NOTICE) 和 [licenses/](licenses/)。
