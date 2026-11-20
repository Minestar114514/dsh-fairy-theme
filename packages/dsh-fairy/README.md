# dsh-fairy

一个面向 DeepSeek Harness（DSH）的完整 Fairy 单包主题。安装一个 Bundle，即可获得 HDD 界面、Fairy 眼睛与新会话品牌、身份设置、侧栏余额卡，以及可选的渠道余额采集。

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
- 设置页：HDD 开关、日间模式、mascot 显示、低功耗、身份（铃 / 哲 / 自定义）与家庭成员字段。
- mascot 缩放 `0.55–1`、速度 `0.7 / 1 / 1.5`、输入坞高度 `132–420` 通过现有控制项持久化。
- 侧栏 DeepSeek 余额、今日 token、估算电费和峰谷时段。
- 可选 `channel-pack` 渠道余额与用量采集；没有该服务时不显示渠道数据，也不影响主题。

## 首次安装默认状态

复刻打包时的桌面状态：`enabled: true`、深色主题、隐藏侧边栏 mascot、正常功耗、输入坞高度 `132`、身份“铃”。所有选项都可之后在设置中修改。

## 安装

要求：Windows 11 + DSH Desktop 2.0.18 / Harness `0.2.1-rc.2`（Chromium 157）已实测；Bundle 声明的兼容范围为 `>=0.2.1-rc.2 <0.3.0`。其他版本使用内置降级保护，但不承诺像素级一致。安装成品不需要 Node.js 或 npm 依赖；只有从源码构建时才需要 Node.js 20+。

1. 下载 Release 中的 `dsh-fairy-<version>.tgz` 与对应 `.sha256`。先在 PowerShell 核对哈希（路径换成实际下载位置）：

   ```powershell
   Get-FileHash 'C:\path\to\dsh-fairy-1.2.4.tgz' -Algorithm SHA256
   Get-Content 'C:\path\to\dsh-fairy-1.2.4.tgz.sha256'
   ```

   两处 SHA-256 必须一致。
2. 在 DSH 中让代理执行（路径换成实际绝对路径）：

   ```text
   plugin_manager({ action: "install_bundle", target: "C:\\path\\to\\dsh-fairy-1.2.4.tgz" })
   ```

   若当前版本提供图形化“安装 Bundle / 从磁盘安装”，也可直接选择该 tarball。
3. 确认 `dsh-fairy` 已启用，完全退出并重启 DSH Desktop。仅 Ctrl+R 可以更新客户端，但宿主与清单更新需要重启。
4. 重启后检查：新会话应出现 Fairy 眼睛与字标；顶栏有 HDD/明暗控制；设置中有“HDD 视觉与 Fairy 身份”；侧栏有余额卡。没有 `channel-pack` 时，仅渠道额度为空。
5. 不要同时安装 `dsh-fairy-visual`、`dsh-fairy-identity`、`dsh-balance-meter` 或 `dsh-model-balance`；完整单包已经包含它们。

无需运行 `pnpm install`，无需任何运行时 npm 依赖，也不要手工编辑 profile 的 `package.json` 或 `cordis.patch.yml`。

## 与其他插件共存

Fairy 只注册自己的 slot id，不替换其他插件的设置页、侧栏入口或顶栏按钮。主题通过 `--dsw-alias-*` / `--dsw-specific-*` 变量与第三方页面融合，因此其他插件也会呈现 Fairy 配色，这是主题的预期行为。

- `dsh-better-sidebar`：共享 overlay 与 header 列表，保留各自 id、顺序和 DOM。
- `dsh-pojia`：保留它用于定位的 `.dsh-fairy-session-metrics` 与 header 顺序。
- `dsh-our-free-model`：渠道数据是可选集成，未安装时后台采集安静降级。
- `dsh-context` / MemSearch：不接管它们隐藏或显示自己控件的规则。

不要用另一个主题同时覆盖同一组 DSH 变量。多个视觉主题同时启用时，后加载者可能改变颜色，但不影响功能。

## 数据与隐私

- DeepSeek 凭据只在宿主端读取，不进入客户端 bundle；余额请求只发往当前登录账户签发方或 DeepSeek 官方 API。
- 每日用量保存在 `DSH_HOME/balance-meter-daily.json`，渠道快照保存在 `DSH_HOME/model-balance-snapshot.json`。
- 旧版工作区镜像文件不再写死。确有需要时，可在启动 DSH 前设置 `FAIRY_BALANCE_MIRROR_FILE` 为明确的镜像绝对路径。
- `/balance-meter` 与 `/model-balance` 仅允许本机 loopback；非回环请求返回 403。仍不要把 DSH Web 服务暴露到公网或不可信局域网。
- 没有遥测、账号上传或第三方统计端点。

## 字体与还原度

全局界面文字优先使用本机 `inpin hongmengti` / `印品鸿蒙体`，回退 `Source Han Sans SC` / `Noto Sans SC`，再回退 `Microsoft YaHei` / `PingFang SC` / `system-ui`。字体不随包分发；未安装时使用回退字体，字宽和换行可能不同。代码块、工具输出和等宽内容不切换字体。来源与非商用限制详见 [FONT-LICENSES.md](FONT-LICENSES.md)。

## 卸载或回退

在插件管理器禁用或卸载 `dsh-fairy` 即可。用户设置保留在 profile 的覆盖层中，重新安装后可以继续使用。发布 tarball 不需要本仓库的构建目录，也不需要开发者的任何路径。

## 许可证

新增定制采用 MIT；Fairy-DSH 上游部分保留 Apache-2.0；静态 ZZZ 视觉与水印参考 dsh-theme-zzz，相关 MIT 原文保存在 `licenses/ZZZ-theme-MIT.txt`。详见 `LICENSE`、`NOTICE` 与 `licenses/`。Fairy、DSH、DeepSeek、Zenless Zone Zero 等名称、商标和美术归各自所有者。
