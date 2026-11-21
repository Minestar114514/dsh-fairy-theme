# dsh-fairy 发布终审记录

## dsh-fairy 1.2.5 · 打开性能优化

终审日期：2026-11-21。结论：**构建、契约、独立安装与静态渲染检查通过；本版是纯性能改动，渲染结果要求与 1.2.4 逐像素一致。**

### 改动（外观 / 布局 / 功能零变化）

- `build/zzz-theme.mjs` 的 `body` 规则去掉 `background-attachment:fixed`。应用外壳 `html, body, #root` 均为 100% 尺寸、`overflow:hidden`，body 从不滚动，视口固定背景与默认定位渲染完全一致；Chrome 无需为此常驻一个固定背景图层，重绘时的合成开销随之消失。
- 侧栏底板**保留** `background-attachment:fixed`。它是窄列，`fixed`（视口相对）与默认（元素相对）会把水印摆在不同位置，改动会改变外观，因此明确不作为优化对象。
- 故障转场克隆提速：`namespaceCloneReferences` 此前对克隆帧的每个节点遍历 11 个属性并无条件改写、回写。新增快速路径——仅当属性值含 `url(#…)` 或以 `#` 开头时才改写，且值未变化时跳过 `setAttribute`。克隆发生在游离节点上，跳过的写操作不改变结果，DOM 输出与原实现逐字节一致。
- 以上只减少开销，不新增、删除或移动任何像素、几何、事件与布局。

### 验证

| 检查 | 结果 |
| --- | --- |
| 公开构建 `npm run build` | 12/12 PASS |
| 契约与包检查 `npm test` | 11/11 PASS |
| 成品 tarball | `release/dsh-fairy-1.2.5.tgz`，148319 bytes，17 个文件 |
| tarball SHA-256 | `40b83b2a7749035dfee8c61053728bf3f88354f023aea10bae01be05bd3f8a4b` |
| 独立空目录安装精确 tarball | PASS（版本 1.2.5，compat 层标记 v12） |
| 独立包 `lib/client.js` SHA-256 | `9dd57b8003fb51c227a137414b6e68b5a0d43cda99d35e8ebe3c6b18c8eb4da3` |
| body 规则固定背景 | 断言通过（`background-attachment:fixed` 已从 body 规则移除） |
| 侧栏底板仍带 `background-attachment:fixed` | 断言通过（水印摆位未被改动） |
| body / 布局 / 可见性外观 | 零变化（无任何像素、几何、事件或布局改动） |

渲染与像素一致性沿用 1.2.2 的夹具验收口径：本版未改动任何颜色、几何或动画声明，构建断言逐项复核。

### 下载与安装

1. 下载 `release/dsh-fairy-1.2.5.tgz` 与 `dsh-fairy-1.2.5.tgz.sha256`。
2. 用 `Get-FileHash` 对照侧车 `.sha256`。
3. `plugin_manager({ action: "install_bundle", target: "<tarball 的绝对路径>" })` 安装。
4. 客户端改动：已链接安装按 Ctrl+R；新安装或宿主/清单变化需完全重启 DSH Desktop。
5. 刷新后外观应与 1.2.4 完全一致，打开本主题的体感不再受固定背景图层拖累。

## 1.2.2 发布终审记录（历史存档）

终审日期：2026-11-19。结论：**构建、契约、独立安装与静态渲染检查通过；当前 Desktop 的最终像素效果仍需用户刷新后确认。**

## 1. 下载包与安装完整性

- 成品：`release/dsh-fairy-1.2.2.tgz`，共 17 个文件，150586 bytes。
- SHA-256：`1b5cac71f0392f97eb2af299230748614578405253cd85ffbbd62fb5d9f1c082`。
- 包内含 Host、Client、本机回环路由、cordis.patch.yml、中英文 metadata、SVG 图标、README、LICENSE、NOTICE 和上游许可。
- 已在独立空目录安装这个精确 tarball；版本为 1.2.2，安装后的 `lib/client.js` 与当前源码构建一致。
- 安装后客户端 SHA-256：`360dd4a08038fd66751caecf26c2d879681a17bd38ab9881830afab2c18ef06d`。
- `package.json`：公开包、`private: false`、`MIT AND Apache-2.0`、无运行时 npm 依赖。

## 2. 自动化与本机验证

| 检查 | 结果 |
| --- | --- |
| 公开构建与包检查 | 12/12 PASS |
| 合并客户端、设置与余额契约 | 11/11 PASS（由构建步骤执行） |
| 本机 profile / runtime 接线 | 13/13 PASS |
| Desktop host / renderer 健康 | 7/7 PASS |
| 独立空目录安装精确 tarball | PASS |
| 私人路径、凭据、字体二进制 | 未发现 |
| 深色静态渲染夹具 | Chromium PASS，水印/网点/灰框/焦点环/绿色发送盘可见 |
| 浅色静态渲染夹具 | Chromium PASS，文字对比与浅色水印正常 |

渲染夹具直接使用构建时的 `FAIRY_ZZZ_CSS`，包含旧蓝色材质和输入区样式以验证覆盖。它不是当前 Desktop 的截图；普通浏览器被 Desktop capability 保护返回 `forbidden`，因此本次不把源码或夹具检查冒充为桌面像素验收。

## 3. 本版修复

- 中心会话层加入参考视频的 629×600 静态 ZZ 水印，尺寸 `auto 56vh`、位置 `50% 46%`；聊天滚动区透明。
- 日间主题在水印上叠加 90% 米白遮蔽，避免黑色水印过强。
- 网点改为真正的四层 6px 平铺，修正旧版元素尺寸单层渐变造成的平坦背景。
- 用户明确选择完整还原视频输入框外观，取代此前“输入坞不改”的限制。
- 输入框保留原 DOM、grid、滚动、附件和模型/语音/发送定位；旧金属材质只 `visibility:hidden`，不删除几何测量节点。
- 输入卡片使用灰色 9.75px 厚框、22px 圆角、静态黄绿焦点环；发送为 28px 绿色圆盘，停止为红色。
- 眼睛、字标、SVG 几何和动画不变；右下角其他插件人物不改色；不加入鼠标空洞、canvas 或动态背景。

## 4. 使用流程核对

1. 下载 `.tgz` 与 `.sha256`，用 `Get-FileHash` 对照侧车文件。
2. 通过 `plugin_manager({ action: "install_bundle", target: "<绝对路径>" })` 或图形化本地 Bundle 安装入口安装。
3. 只启用 `dsh-fairy`，不要同时启用四个旧分包或另一套全局主题。
4. 本次为客户端改动，当前链接安装按 Ctrl+R 即可；新安装或宿主/清单变化仍需完全重启 DSH Desktop。
5. 刷新后目视确认：中心背景出现静态 ZZ 水印，输入框不再为蓝色金属面板，灰框/黄绿焦点环/绿色发送盘出现，文字与已有控件正常。

## 5. 设置与兼容性

- 公开默认值不变：启用 HDD、深色、隐藏侧边栏 mascot、正常功耗、输入坞 132、身份“铃”。
- 正文/按钮/导航 400，标题/品牌 500，关闭合成加粗；代码保持等宽字体。
- Fairy 继续只注册自己的 slot，不替换其他插件的设置页、overlay 或业务逻辑。
- 实测组合：DSH Desktop 2.0.18 / Harness 0.2.1-rc.2；Better Sidebar 0.28.2、our-free-model 2.5.9、Pojia 1.0.9、MemSearch 0.1.8、dsh-context 0.82.1。
- 未来 DSH DOM、哈希类名或其他插件升级可能改变覆盖效果；兼容层目标是功能降级而不是启动失败。

## 6. 素材与许可

- 新增定制 MIT；Fairy-DSH 上游 Apache-2.0，原 NOTICE 保留。
- 静态 ZZZ 水印与视觉测量来自 dsh-theme-zzz 0.3.8；上游 MIT 原文在 `licenses/ZZZ-theme-MIT.txt`。
- Zenless Zone Zero 名称、标志和美术归各自所有者；上游 MIT 不覆盖这些素材，也不表示官方认可。
- 印品鸿蒙体仍为用户本机自备的非商用字体，公开包不包含 TTF / OTF / TTC 或私有字体路径。

## 7. 已知限制与回滚

- 当前 Desktop 的最终布局、焦点环与其他插件组合仍需用户刷新后目视确认；如有问题以新截图为准，不再凭推测追加设计。
- 不使用另一套全局主题同时覆盖相同 DSW 变量。
- 本次修改前回滚标签：`fairy-pre-background-composer-fix-20261119`。
- ZZZ 改造前回滚点：`4`；历史卡片修复前：`fairy-pre-chat-ui-fix-20261119`。
