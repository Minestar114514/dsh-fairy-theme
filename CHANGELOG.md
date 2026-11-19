# Changelog

## 1.0.1 — 2026-11-19

### 性能

- 原生 UI ↔ Fairy 的 HDD 切换改为 160ms 透明度过渡。
- 删除该切换路径的 3 份全屏深拷贝、故障切片、主界面抖动和逐行布局读取，降低长会话及多插件界面的切换卡顿。
- 保留会话切换效果、主题外观、眼睛动画和 ThemeTransition 回退能力。
- 新增回归断言：HDD 切换不得重新引入全屏克隆或布局测量。

## 1.0.0 — 2026-11-19

首个完整单包公开发布。

### 包含

- Fairy/HDD 深色与日间主题、mascot、背景、侧栏、历史区、输入坞、滚动条和转场。
- 新会话 Fairy 眼睛与字标：呼吸、眨眼、圆形涟漪、Bahnschrift 英文与 Noto Sans SC 中文优先字体。
- HDD / 明暗 / mascot / 低功耗开关，身份设置、mascot 缩放与速度、输入坞高度。
- 顶栏统计、DeepSeek 余额卡、今日 token、估算电费、峰谷时段、可选渠道余额采集。
- 中英文 Bundle metadata、原创 SVG 图标、安装与隐私文档。

### 兼容与修复

- 保留当前 HDD 输入坞与 `.dsh-fairy-session-metrics`，兼容 Better Sidebar 和 Pojia 的布局测量。
- 日间模式补充 hero 标题、副标题与涟漪配色。
- 低功耗模式停止连续呼吸/旋转，保留眨眼和 4 秒涟漪；尊重减少动态偏好。
- 合并后的 `fairy` 设置文档只订阅一次，避免双 revision 竞争。
- 会话观察器过滤无关插件 DOM 更新，并在 dispose 时取消回调；会话服务缺失可降级。
- 余额镜像不再写死开发者目录；统一写入 `DSH_HOME`，旧镜像可用环境变量显式启用。
- 余额与渠道快照路由限制为本机回环访问，非 loopback 请求返回 403。
- pristine 输入全部 vendor 到仓库，干净克隆可完整构建。
- 构建入口统一 CRLF/LF，Windows archive 与当前目录生成相同客户端字节。
- profile 检查区分合法的用户 override 与真正的重复 insert。
- 新增公开包私人路径、凭据、默认配置、文件完整性和语法检查。

### 许可证

新增定制 MIT；Fairy-DSH 上游 Apache-2.0，原 NOTICE 一并保留。
