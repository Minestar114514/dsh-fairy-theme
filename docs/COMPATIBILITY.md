# Fairy 与其他 DSH 插件的兼容边界

本文件记录发布时实际检查的归属，避免把其他插件的界面误当成 Fairy，也避免“修兼容”时删掉别的插件。

## Fairy 自有界面

| Slot | Fairy id | 内容 |
| --- | --- | --- |
| `shell.overlay` | `dsh-fairy-visual-stage` | HDD 舞台、mascot、背景、滚动条、hero/brand/power hosts |
| `conversation.session.header.utilities` | `dsh-fairy-session-metrics` | 会话统计；order 80 |
| 同上 | `dsh-fairy-visual-toggle` | HDD 与明暗切换；order 90 |
| `settings.section` | `dsh-fairy-visual` | 「HDD 视觉」区块；order 45。内含 外观 / 渲染 / 主视觉 / 输入框 / 细节 / Fairy 语音包 / Fairy 朗读回复 七个分组 |
| `conversation.hero.brand.mark` | `dsh-fairy-visual-hero-brand` | 新会话 Fairy 眼睛与字标 |
| `sidebar.footer.action` | `balance-meter` | 余额 / 电量 / 电费 / 时段 |
| 同上 | `dsh-fairy-dock` | 侧边栏 Fairy dock（音量 / 自动朗读 / 自动打招呼 / 省电）；order 15，排在余额卡(0)与远程控制(26)之间 |

渠道余额采集器没有可见 slot，不修改模型选择器。HDD 输入坞由 Fairy 舞台挂载，是当前视觉的一部分，发布时保留。

只有**一个** `settings.section` 注册（`dsh-fairy-visual`）。朗读与语音包的设置是它内部的分组，不是独立区块——这样设置页不会出现多个 Fairy 条目。

宿主路由（全部只接受本机回环 + 本机 `Host`，经 `host/guard.js`）：

| 路由 | 归属 | 作用 |
| --- | --- | --- |
| `/balance-meter` | `host/balance.js` | 余额、今日 token、电费、峰谷时段 |
| `/model-balance` | `host/model-balance.js` | 渠道快照与 per-provider 用量 |
| `/dsh-fairy-voice` | `host/voice-pack.js` | 语音包目录清单与音频字节（Range） |
| `/dsh-fairy-speak` | `host/speak.js` | 朗读合成代理与缓存（`/tts`、`/stream`、`/audio`、`/clear`、`/health`） |
| `/dsh-fairy-tts` | `host/tts-service.js` | 语音服务进程启停（`/status`、`/start`、`/stop`、`/restart`） |

## 第三方界面（不属于 Fairy）

- `our-free-model`：自己的设置与 onboarding 条目。Fairy 仅可选读取其 `channel-pack` 服务和本地快照，不注册或替换其页面。
- `dsh-better-sidebar`：自己的设置、底部切换和 context diagnostics。与 Fairy 共享 list 型 overlay/header slot，双方条目可以共存。
- `dsh-pojia`：自己的设置和 order-85 badge。它会测量 `.dsh-fairy-session-metrics`，所以 Fairy 保留这个类名和 order-80 统计入口。
- `dsh-context` / MemSearch / 插件市场：独立页面和控件。MemSearch 隐藏自己的 header 控件不是 Fairy 故障。
- DSH `open-in-app`：原生控件。Fairy 的 `.q3S7JG_*` 规则只修正其图标垂直对齐；哈希类名变化时规则自然失效，不阻断功能。

本次本机实测的组合为：DSH Desktop 2.0.18 / Harness `0.2.1-rc.2`、Better Sidebar 0.28.2、our-free-model 2.5.9、Pojia 1.0.9、MemSearch 0.1.8、dsh-context 0.82.1。其他版本只提供防御式降级，不宣称逐项实测。

## 融合方式

Fairy 是全局主题，会有意覆盖 `body` 上的 `--dsw-alias-*` / `--dsw-specific-*` 变量及字体权重。因此第三方页面呈现 Fairy 配色属于预期融合，不是“覆盖了第三方包文件”。插件专属布局、React 组件、slot id 和业务数据仍归各插件所有。

1.1.0 起，第三方界面的文字也按同一字体栈显示：本机印品鸿蒙体优先，未安装时回退思源黑体 / Noto Sans SC。字体文件不分发，不向其他插件写入字体；`pre` / `code` / `kbd` / `samp` 及其子元素保留等宽字体。

1.2.0 起，第三方页面同时继承静态 ZZZ 黑灰/米白配色、黄色选中态、菜单和弹层样式。输入坞与右下角 overlay 分别恢复原 token 和文字/图标颜色，不做鼠标空洞。详见 [ZZZ-ADAPTATION.md](ZZZ-ADAPTATION.md)。

不要同时启用另一套全局 DSH 主题。两个主题争夺相同 CSS 变量时，结果取决于加载顺序。

## 防御与降级

- 设置命名空间合并后只订阅一次，避免两个 revision 互相覆盖。
- `channel-pack`、凭据或第三方状态文件不存在时，仅对应数据为空，主题不受影响。
- 会话服务缺失时使用 DOM 回退；与聊天无关的第三方 DOM 更新不会触发 Fairy 重绑定。
- 卸载时清理 slot、observer、RAF、timer 和控制器订阅。
- `prefers-reduced-motion` 关闭 hero 动画；低功耗模式只减少连续动画。
- HDD 故障切片和彩条完整保留，整屏抖动移除。快照不读取实时滚动位置，避免整页同步布局；真实页面滚动状态不变。
- DSH 的 `corner-shape` 可能把 CSS 圆变成方圆，因此涟漪使用 SVG 圆形几何，不依赖 CSS 圆角。
- 原生哈希类名、ARIA 文案和结构标记在升级后可能变化；找不到目标时应保持原界面，而不是强行创建替代结构。

## 已验证与未覆盖

已验证：当前 Desktop profile 的 slot 注册、完整合并 smoke、Host/Client 语法、公开包默认值、无私有路径、干净源码构建输入。

仍需在目标机器观察的实际页面组合：浅色主题下的所有第三方设置页、折叠侧栏、Better Sidebar 底部工作台展开、Pojia badge 位置、会话切换和设置持久化。其他 DSH 版本或第三方插件的未来改版不承诺像素级一致；兼容层的目标是保持可用并按功能降级。
