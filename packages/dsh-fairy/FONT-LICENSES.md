# 字体从哪来、能不能商用

## 印品鸿蒙体（可选，得你自己装）

Fairy 1.1.0 起，界面文字优先用本机装了的这两名字体：

- `inpin hongmengti`
- `印品鸿蒙体`

这字体是「字体视界」出的，属于**非商用**字体，要再分发得单独拿授权。插件**不含也不分发**字体文件，不会保存你的字体路径。要商用或者再分发，请自己去找权利方确认授权。

字体出处和适配参考：

- [AbiTssE6/dsh-theme-zzz](https://github.com/AbiTssE6/dsh-theme-zzz)
- [那项目的 FONT-LICENSES.md](https://github.com/AbiTssE6/dsh-theme-zzz/blob/master/packages/dsh-theme-zzz/FONT-LICENSES.md)

你自己装好字体，Fairy 就自动用上了，不用把字体文件丢进插件目录。

> 想完全复刻作者那台机器的效果，记得装这个字体。不装也能用，只是字宽和换行会不太一样。

## 没装的话回退到哪

按这个顺序找：

1. `Source Han Sans SC` / `Noto Sans SC`（思源黑体，SIL Open Font License 1.1）
2. `Microsoft YaHei` / `PingFang SC`（系统自带）
3. `system-ui` / 系统无衬线

## 字重层级（1.1.1 起）

上游那个全局 800 字重会让整屏都太粗，所以 1.1.1 在不换字体文件、不改字号的前提下改成：正文/按钮/导航 400、标题/品牌 500，并关掉合成加粗，免得 Regular 字体在较高字重下又发糊。代码和工具输出用 400。这个显示层级**不代表**安装或包含了 D40 细体。

## 等宽内容

`pre`、`code`、`kbd`、`samp` 及其子元素继续用等宽字体：优先 DSW 的 `--dsw-font-family-monospace`，再回退 Cascadia Code / Consolas / monospace，免得代码和工具输出错位。

Fairy 的代码和新增定制许可**不覆盖**上面这些字体，字体权利还是归各自的权利方。
