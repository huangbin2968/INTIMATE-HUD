# 📋动态状态栏

SillyTavern / TauriTavern 前端扩展：读取 AI 每条回复末尾的状态条目，渲染成可拖动、可折叠的悬浮 HUD。
兼容 SillyTavern 1.12+ 与 TauriTavern（前端同步上游 1.19.x）。

## 安装

**Git 直装（推荐，手机与桌面通用）**：扩展 → 安装扩展，填

```
https://github.com/huangbin2968/INTIMATE-HUD
```

刷新页面后，扩展列表里出现「📋动态状态栏」；以后在「管理扩展」里点更新即可。

**本地 ZIP（TauriTavern）**：从 [Releases](https://github.com/huangbin2968/INTIMATE-HUD/releases)
或仓库页面「Code → Download ZIP」下载源码包，再用社区扩展
`tt-batch-import`（`https://gitcode.com/k9985/tt-batch-import.git`）的「扩展包」标签导入，
步骤见 [docs/MOBILE.md](docs/MOBILE.md)。

**手动放置**：把文件夹放到 `data/default-user/extensions/INTIMATE-HUD`（个人）或
`data/extensions/third-party/INTIMATE-HUD`（全局）。

## 快速开始

1. 把 [prompts/status-bar.md](prompts/status-bar.md) 里的提示词正文放进世界书常驻条目。
2. 正常聊天。回复末尾出现 `<status>…</status>` 块后 HUD 自动更新。

```
夜色沉下来，钟楼的影子压过整条街。

<status>
姓名：莉丝婕｜旅店老板的女儿
|想法：他应该没看出我藏了什么
|当前形象：围裙还没解，袖口沾着面粉
|身体状态：耳尖有点热，呼吸比平时快
|情绪：强撑的镇定
|关系：62/100
|环境：19:20 · 旧城区 · 小雨
|短评：嘴上赶人，手上却把门留了一条缝。
</status>
```

## 字段约定

- 一行一条，`键：值`，中英文冒号都行
- 子条目行首加 `|`，再深一层 `||`
- `78/100` 渲染成进度条，`62` 只显示数字
- `短评` / `点评` 单独放在卡片底部
- 字段可自由增删，未识别的条目按普通文本显示

## 常见问题

**HUD 不出现**：确认扩展已启用、最近几条 AI 回复里有 `<status>` 块；控制台执行 `__dsb.refresh()` 强制刷新。

**正文里也显示了条目块**：预期行为。想隐藏就在正则脚本里把 `<status>[\s\S]*?</status>` 替换为空，HUD 仍能读到原文。

**MVU / 酒馆助手**：装了会自动尝试读 `stat_data`，接口不可用时安静回退到文本块。

## 手机端

- 默认折叠成一条摘要，点 `▸` 展开
- 展开后垫在输入框上方，正文内部可滚动
- 右上角 `◐` 切换 跟随酒馆 / 深色 / 浅色

## 开发

```bash
node tests/protocol.test.mjs
node tests/model.test.mjs
node tests/adapter.test.mjs
node tests/store.test.mjs
```

无构建链：`manifest.json` → `index.js`（ESM）+ `style.css`；`src/protocol.js` 与 `src/model.js` 是纯函数。

## 目录

```
manifest.json         扩展清单
index.js              入口：事件、装配、刷新
style.css             HUD 样式
settings.html         设置面板模板
src/                  解析、模型、适配、存储、HUD、设置
prompts/status-bar.md 世界书提示词
tests/                单测
tools/preview.html    静态视觉预览
tools/package.ps1     打包成可安装的 zip
docs/                 设计、测试与手机安装说明
```

## 状态

M0–M1 完成：解析、状态模型、按聊天缓存、HUD、设置、23 个单测、DOM 冒烟。
待做：消息内联卡片、多角色标签页、字段自定义映射。
