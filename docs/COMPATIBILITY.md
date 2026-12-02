# Fairy 跟其他 DSH 插件怎么划界

这份东西记录的是发布时实际查过的归属，免得把别的插件的界面当成 Fairy 的毛病，也免得"修兼容"的时候顺手把人家删了。

## 哪些界面是 Fairy 自己的

| Slot | Fairy 的 id | 是什么 |
| --- | --- | --- |
| `shell.overlay` | `dsh-fairy-visual-stage` | HDD 舞台、mascot、背景、滚动条，还有 hero/brand/power 那几个 host |
| `conversation.session.header.utilities` | `dsh-fairy-session-metrics` | 会话统计，order 80 |
| 同上 | `dsh-fairy-visual-toggle` | HDD 和明暗切换，order 90 |
| `settings.section` | `dsh-fairy-visual` | 「HDD 视觉」那一块，order 45。里面分七组：外观 / 渲染 / 主视觉 / 输入框 / 细节 / Fairy 语音包 / Fairy 朗读回复 |
| `conversation.hero.brand.mark` | `dsh-fairy-visual-hero-brand` | 新会话页的 Fairy 眼睛和字标 |
| `sidebar.footer.action` | `balance-meter` | 余额 / 电量 / 电费 / 时段 |
| 同上 | `dsh-fairy-dock` | 侧边栏 Fairy dock（音量 / 自动朗读 / 自动打招呼 / 省电），order 15，夹在余额卡(0)和远程控制(26)中间 |

渠道额度采集器没有可见 slot，也不碰模型选择器。HDD 输入坞是 Fairy 舞台挂上去的，本身就是当前视觉的一部分，发布时保留。

注意**只有一块** `settings.section` 注册（`dsh-fairy-visual`）。朗读和语音包的设置是它内部的分组，不是独立区块——这样设置页里不会冒出好几个 Fairy 条目。

宿主路由（全都只接受本机回环 + 本机 `Host`，统一走 `host/guard.js`）：

| 路由 | 归谁 | 干什么 |
| --- | --- | --- |
| `/balance-meter` | `host/balance.js` | 余额、今日 token、电费、峰谷时段 |
| `/model-balance` | `host/model-balance.js` | 渠道快照和 per-provider 用量 |
| `/dsh-fairy-voice` | `host/voice-pack.js` | 语音包目录清单和音频字节（Range） |
| `/dsh-fairy-speak` | `host/speak.js` | 朗读合成代理和缓存（`/tts`、`/stream`、`/audio`、`/clear`、`/health`） |
| `/dsh-fairy-tts` | `host/tts-service.js` | 语音服务进程启停（`/status`、`/start`、`/stop`、`/restart`） |

## 哪些界面不是 Fairy 的

- `our-free-model`：人家的设置和 onboarding 条目。Fairy 只是可选地读它的 `channel-pack` 服务和本地快照，不会注册或替换它的页面。
- `dsh-better-sidebar`：人家的设置、底部切换和 context diagnostics。跟 Fairy 共用 list 型的 overlay/header slot，两边的条目可以共存。
- `dsh-pojia`：人家的设置和 order-85 badge。它会去量 `.dsh-fairy-session-metrics`，所以 Fairy 保留这个类名和 order-80 的统计入口。
- `dsh-context` / MemSearch / 插件市场：独立的页面和控件。MemSearch 把自己的 header 控件藏起来，那不是 Fairy 坏了。
- DSH 的 `open-in-app`：原生控件。Fairy 的 `.q3S7JG_*` 规则只修它的图标垂直对齐；哈希类名一变规则就自然失效，不影响功能。

这台机器上实测过的组合是：DSH Desktop 2.0.18 / Harness `0.2.1-rc.2`、Better Sidebar 0.28.2、our-free-model 2.5.9、Pojia 1.0.9、MemSearch 0.1.8、dsh-context 0.82.1。别的版本只提供防御式降级，不敢说逐项都测过。

## 融合是怎么回事

Fairy 是个全局主题，它会**有意**覆盖 `body` 上的 `--dsw-alias-*` / `--dsw-specific-*` 变量和字体权重。所以第三方页面呈现 Fairy 配色是预期的融合，不是"把人家包文件覆盖了"。插件专属的布局、React 组件、slot id 和业务数据还是各归各的。

1.1.0 起，第三方界面的文字也走同一套字体栈：本机印品鸿蒙体优先，没装就回退思源黑体 / Noto Sans SC。字体文件不分发，也不往别的插件里写字体；`pre` / `code` / `kbd` / `samp` 及其子元素保留等宽字体。

1.2.0 起，第三方页面还会继承静态 ZZZ 的黑灰/米白配色、黄色选中态、菜单和弹层样式。输入坞和右下角 overlay 分别恢复原 token 和文字/图标颜色，不做鼠标空洞。细节见 [ZZZ-ADAPTATION.md](ZZZ-ADAPTATION.md)。

**别同时启用另一套全局 DSH 主题。** 两个主题抢同一批 CSS 变量时，结果取决于谁后加载。

## 出问题时会怎么降级

- 设置命名空间合并后只订阅一次，两个 revision 不会互相覆盖。
- `channel-pack`、凭据或第三方状态文件不存在时，只是对应那块数据为空，主题不受影响。
- 会话服务缺失时走 DOM 回退；跟聊天无关的第三方 DOM 更新不会触发 Fairy 重新绑定。
- 卸载时清理 slot、observer、RAF、timer 和控制器订阅。
- `prefers-reduced-motion` 关掉 hero 动画；低功耗模式只减少连续动画。
- HDD 故障切片和彩条完整保留，只移除整屏抖动。快照不读实时滚动位置，避免整页同步布局；真实页面的滚动状态不变。
- DSH 的 `corner-shape` 可能把 CSS 圆变成方圆，所以涟漪用的是 SVG 圆形几何，不靠 CSS 圆角。
- 原生哈希类名、ARIA 文案和结构标记升级后可能变；找不到目标时应该保持原界面，而不是硬造一套替代结构。

## 验过什么、没覆盖什么

验过的：当前 Desktop profile 的 slot 注册、完整合并 smoke、Host/Client 语法、公开包默认值、无私有路径、干净源码的构建输入。

还得在目标机器上亲眼看一遍的：浅色主题下所有第三方设置页、折叠侧栏、Better Sidebar 底部工作台展开、Pojia badge 位置、会话切换和设置持久化。其他 DSH 版本或第三方插件将来改版，不承诺像素级一致；兼容层的目标是**保持能用、按功能降级**。
