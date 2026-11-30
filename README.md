# 📋动态状态栏

SillyTavern 扩展：读取 AI 每条回复末尾的状态条目，渲染成可拖动、可折叠的悬浮 HUD。
兼容 SillyTavern 1.12+ 与 TauriTavern（前端同步上游 1.19.x）。

## 当前能力（0.1.0）

- 三种输入：`<status>{…JSON…}</status>`、`<status>` 条目行、回复末尾的键值对
- 自动分类：时间/地点/天气 → 顶部信息条；纯数字 → 进度条；其余 → 文本条目；`短评` → 引用块
- 数值变化：条形过渡、数字滚动、`+5 / -3` 角标
- 交互：拖动、吸边、折叠、位置记忆；深色 / 浅色 / 跟随酒馆；窄屏自动变成底部卡片
- 持久化：按聊天写入 `chatMetadata`，切换聊天与刷新页面后自动恢复
- 数据源：消息里的条目块优先；没有时尝试 MVU / 酒馆助手变量

## 安装

**Git 直装（推荐，手机 TauriTavern 与桌面 SillyTavern 通用）**：扩展 → 安装扩展，填

```
https://github.com/huangbin2968/INTIMATE-HUD
```

装好后刷新页面，扩展列表里会出现「📋动态状态栏」；以后在「管理扩展」里点更新即可。

**本地 ZIP（TauriTavern 且暂时不用 Git 时）**：用 `dist/dynamic-status-bar-<version>.zip`，
配合社区扩展 `tt-batch-import`（`https://gitcode.com/k9985/tt-batch-import.git`）的「扩展包」标签导入，
步骤见 [docs/MOBILE.md](docs/MOBILE.md)。

**手动放置**：把整个文件夹放到下面任一位置（目录名与仓库名一致即可）：

- 个人：`data/default-user/extensions/INTIMATE-HUD`
- 全局：`data/extensions/third-party/INTIMATE-HUD`

装好后刷新页面，扩展设置里会出现「📋动态状态栏」。

## 使用

1. 把 [prompts/status-bar.md](prompts/status-bar.md) 里的提示词正文放进世界书常驻条目（或全局提示词）。
2. 正常聊天。AI 回复末尾出现 `<status>…</status>` 块后，HUD 自动更新。

示例：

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
- 需要子条目时行首加 `|`，再深一层 `||`
- 数字写 `78/100`（渲染成进度条）或 `62`（只显示数字）
- `短评` / `点评` 会单独放到卡片底部
- 字段自由增删，扩展不挑食；没识别的条目按普通文本显示

## 常见问题

**HUD 不出现**：确认扩展已启用、聊天的最后几条 AI 消息里有 `<status>` 块；
打开控制台执行 `__dsb.refresh()` 可以强制刷新。

**聊天里也显示了原始条目块**：这是预期的。想隐藏的话，在酒馆「正则脚本」里加一条，
把 `<status>[\s\S]*?</status>` 替换成空字符串；HUD 仍然能读到原始文本。

**MVU / 酒馆助手**：装了就自动尝试读取 `stat_data`；接口不可用时安静回退到文本块，不会报错。

## 开发

```bash
node tests/protocol.test.mjs
node tests/model.test.mjs
node tests/adapter.test.mjs
node tests/store.test.mjs
```

无构建链：`manifest.json` → `index.js`（ESM）+ `style.css`。`src/` 下的 `protocol.js` 与
`model.js` 是纯函数，改动后跑单测即可。

## 目录

```
manifest.json         扩展清单
index.js              入口：事件、装配、刷新
style.css             HUD 样式
settings.html         设置面板模板
src/
  protocol.js         文本协议解析
  keys.js             字段关键词表
  model.js            条目 → 状态模型、合并、diff
  adapter.js          聊天扫描、MVU/酒馆助手探测
  store.js            按聊天持久化
  hud.js              悬浮 UI
  settings.js         设置面板
prompts/status-bar.md 世界书提示词
tests/                单测
tools/preview.html    静态视觉预览
docs/SPEC.md          设计方案
```

## 状态

M0–M1 完成（脚手架、解析、模型、缓存、HUD、设置、单测、DOM 冒烟）。
待做：消息内联卡片、多角色标签页、字段自定义映射、主题细化、真机回归清单。
