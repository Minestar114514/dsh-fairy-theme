# dsh-fairy 1.2.1 发布终审记录

终审日期：2026-11-19。结论：**通过，可作为正式单包发布。** 下列限制已明确写入使用文档。

## 1. 下载包与安装完整性

- 成品：`release/dsh-fairy-1.2.1.tgz`，共 16 个文件。
- SHA-256：`f95aed5856ef4e7e998b7a9ff1ae3f6dfff7a5dcc9c1916299ab34eb3809c775`。
- 包内含 Host、Client、两条本机路由、cordis.patch.yml、en/zh metadata、SVG 图标、README、LICENSE、NOTICE 和 Apache-2.0 上游许可。
- 在独立空目录执行 npm 安装成功；必需文件缺失数为 0；安装后的 `lib/client.js` 与源码构建 SHA-256 一致。
- `package.json`：公开包、`private: false`、版本 1.2.1、`MIT AND Apache-2.0`、无运行时 npm 依赖。
- 旧 1.0.0–1.2.0 试验包已移出发布目录并保留在备份中，避免误下载。

## 2. 自动化与本机验证

| 检查 | 结果 |
| --- | --- |
| 公开构建与包检查 | 12/12 PASS |
| 合并客户端、设置与余额契约 | 11/11 PASS |
| 本机 profile / runtime 接线 | 13/13 PASS |
| Desktop host / renderer 健康 | 7/7 PASS |
| 独立空目录安装 | PASS，0 缺失文件 |
| 最终提交干净快照构建、测试、打包 | 全部 PASS |
| 干净快照与当前目录 client.js 哈希 | 完全一致 |
| 私人路径、临时诊断、原生截帧试验残留 | 成品中未发现 |

在线检查确认以下 Fairy 注册存在且 active：`settings.section`、两个 header utilities、`shell.overlay`、`conversation.hero.brand.mark`、`sidebar.footer.action`。Better Sidebar、Pojia、our-free-model 等条目仍独立存在。

## 3. 使用流程核对

1. 下载 `.tgz` 与 `.sha256`，用 `Get-FileHash` 对照侧车文件。
2. 通过 `plugin_manager({ action: "install_bundle", target: "<绝对路径>" })` 或当前 DSH 的图形化本地 Bundle 安装入口安装。
3. 确认只启用 `dsh-fairy`，不要同时启用四个旧分包。
4. 完全退出并重启 DSH Desktop；仅改客户端时 Ctrl+R 即可。
5. 验收：新会话 Fairy 眼睛与字标、顶栏 HDD/明暗控制、设置中的“HDD 视觉与 Fairy 身份”、侧栏余额卡。
6. 无 `channel-pack` 时只有渠道额度为空，主题与其他功能不受影响。

## 4. 实测与声明环境

- Windows 11、DSH Desktop 2.0.18、Harness `0.2.1-rc.2`、Chromium 157。
- Bundle engines：`dsh >=0.2.1-rc.2 <0.3.0`。
- 成品安装不需要 Node.js；源码构建需要 Node.js 20+，不需要 npm install。
- 本机兼容组合：Better Sidebar 0.28.2、our-free-model 2.5.9、Pojia 1.0.9、MemSearch 0.1.8、dsh-context 0.82.1。
- 其他 DSH / 插件版本只提供防御式降级，不声称逐项实测或像素级一致。

## 5. 功能与设置完整性

包含 HDD 深浅色、完整舞台/侧栏/历史区/输入坞、动态眼睛、新会话品牌、顶栏统计、身份设置、mascot 显示/缩放/速度、低功耗、输入坞高度、余额/今日 token/估算电费/峰谷时段和可选渠道采集。

公开默认值：启用 HDD、深色、隐藏侧边栏 mascot、正常功耗、输入坞 132、身份“铃”。合并后的设置只订阅一次；本地先更新、宿主后台保存。

## 6. 特效与性能终审

- 完整故障切片、彩色条、透明度闪烁与 720ms 时间线保留。
- 仅整屏抖动移除。
- 快照不再遍历全部节点读取滚动位置，也不再对离屏行做同步布局测量。
- 实测首次捕获由约 3.3 秒降至约 70ms；后续切片约 30ms。
- 快照只同步 input/textarea 的值和 checked；真实页面滚动状态不变，惰性快照可能从原生滚动起点显示。
- 全局主题切换仍有真实样式计算成本，不承诺复杂页面绝对零卡顿。

## 7. 隐私与安全

- 临时 `reportFairyModeTrace`、`__fairy_toggle` 和原生截帧试验均未进入成品。
- 未发现开发者私人路径、真实凭据或遥测端点。
- DeepSeek 凭据只在 Host 读取，Client 不包含凭据字段。
- `/balance-meter` 与 `/model-balance` 非回环请求返回 403；仍不得把 DSH Web 服务暴露到公网或不可信网络。
- 快照与每日用量仅写入当前 `DSH_HOME`；旧工作区镜像需显式环境变量启用。

## 8. 全局字体适配

- 全局界面文字优先使用本机 `inpin hongmengti` / `印品鸿蒙体`，覆盖品牌、HDD 控制、侧栏、设置、标题和正文。
- 未安装时回退 Source Han Sans SC / Noto Sans SC，再回退系统无衬线；`pre` / `code` / `kbd` / `samp` 及其子元素保持等宽。
- 公开包共 16 个文件，包含 FONT-LICENSES.md；TTF / OTF / TTC 字体二进制数量为 0，无私有字体路径。
- 1.2.1 使用正文/按钮/导航 400、标题/品牌 500，并关闭合成加粗，避免 Regular 字体在高字重下再次发糊。
- 本机安装后，新启动 Chromium 返回 `INPIN_FONT_AVAILABLE=true`；副标题、常用中文与标点 cmap 检查无缺字。

## 9. 静态 ZZZ 换肤与插件适配

- 黑灰三层卡片、黄色状态、网点/斜光和厚框；日间使用米白 ZZZ 配色，菜单和侧栏保持浅底黑字。
- 输入坞完整恢复原 token 表面，眼睛和 hero 动画不改；右下角 overlay 恢复原文字和图标颜色。
- 聊天根表面、顶栏、消息气泡、代码块、选中态和链接已明确纳入皮肤，不再只修改 token。
- 历史会话框去掉叠框和厚阴影，改为单层细边、柔和阴影与正常圆角。
- 其他插件设置页、菜单、弹层、表单和选中态共享 ZZZ 变量，不接管第三方组件或 slot id。
- 不新增鼠标事件、requestAnimationFrame、canvas 或动态背景代码。
- 详细规则见 [ZZZ-ADAPTATION.md](ZZZ-ADAPTATION.md)。

## 10. 已知限制

- 未安装印品鸿蒙体时使用回退字体，字宽和换行可能不同；D40 细体未包含在本次适配中。
- 浅色主题下全部第三方页面、折叠侧栏、Better Sidebar 底部工作台、Pojia badge 的最终像素位置仍应由使用者在目标组合中目视确认。
- 未来 DSH DOM、哈希类名、slot 服务或其他插件升级可能改变布局；兼容层目标是功能降级而不是启动失败。
- 不使用另一套全局主题同时覆盖相同 DSW 变量。

回滚点：`fairy-pre-final-audit-20261119`、`fairy-pre-font-weight-20261119`。用户指定回滚点：`1`、`2`、`3`。
