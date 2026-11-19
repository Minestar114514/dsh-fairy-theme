# 字体来源与许可

## 印品鸿蒙体（可选，用户自备）

Fairy 1.1.0 起，全局界面文字优先使用本机安装的：

- `inpin hongmengti`
- `印品鸿蒙体`

该字体由「字体视界」提供，属于**非商用**字体，再分发需要单独取得授权。插件**不包含、不分发**字体文件，也不保存任何用户字体路径。商业使用或再分发前，请自行向权利方确认授权。

字体出处与适配参考：

- [AbiTssE6/dsh-theme-zzz](https://github.com/AbiTssE6/dsh-theme-zzz)
- [该项目的 FONT-LICENSES.md](https://github.com/AbiTssE6/dsh-theme-zzz/blob/master/packages/dsh-theme-zzz/FONT-LICENSES.md)

用户自行安装字体后，Fairy 会自动使用；不需要把字体文件放进插件目录。

## 回退字体

未安装印品鸿蒙体时，按以下顺序回退：

1. `Source Han Sans SC` / `Noto Sans SC`（思源黑体，SIL Open Font License 1.1）
2. `Microsoft YaHei` / `PingFang SC`（操作系统字体）
3. `system-ui` / 系统无衬线

## 字重层级（1.1.1）

为避免上游全局 800 字重造成整屏过粗，Fairy 1.1.1 在不更换字体文件、不改变字号的前提下使用：正文/按钮/导航 400、标题/品牌 500，并关闭合成加粗，避免 Regular 字体在较高字重下再次发糊。代码和工具输出使用 400。该显示层级不表示安装或包含 D40 细体。

## 等宽内容

`pre`、`code`、`kbd`、`samp` 及其子元素继续使用等宽字体，优先 DSW 的 `--dsw-font-family-monospace`，再回退 Cascadia Code / Consolas / monospace，避免代码和工具输出错位。

Fairy 的代码与新增定制许可不覆盖上述字体；字体权利仍归各自权利方。
