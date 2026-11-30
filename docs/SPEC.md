# 动态状态栏 · 设计方案 v1

> 状态：**M0–M1 进行中**（视觉方向已确认；数据通道在 v1.1 调整为条目模型）
> 目标宿主：SillyTavern 第三方前端扩展（兼容 TauriTavern，已同步上游 1.19.x）
> 工作目录：`D:\动态状态栏`
>
> **v1.1 变更**：状态栏内容以 `prompts/status-bar.md` 的条目块为主，扩展只负责解析与渲染；
> 不接受模型直出 HTML/CSS（ST 会净化消息 HTML：class 加 `custom-` 前缀、`<style>` 被编码），
> HUD 的 HTML/CSS 由扩展自己生成。

---

## 1. 定位

一个**纯前端**的 SillyTavern 扩展：在聊天页常驻一个可拖动、可折叠的悬浮状态栏（HUD），
把 AI 每轮回复里的状态数据渲染成数值条 / 标签 / 关系卡，并在数值变化时做高亮动画。

不做的事（避免范围膨胀）：

- 不改写 AI 输出（正则由用户的世界书/正则脚本负责）
- 不内置变量生成逻辑（走 MVU 的用户已经有 `<UpdateVariable>` 链）
- 不做服务端插件、不引入构建链（ST 直接以 ESM 加载 `index.js`）

## 2. 宿主与兼容

| 项 | 取值 |
|---|---|
| 安装位置 | `data/default-user/extensions/<folder>`（个人）或 `data/extensions/third-party/<folder>`（全局） |
| 运行方式 | 页面内扩展，`SillyTavern.getContext()` 拿事件、聊天、设置、元数据 |
| 入口 | `manifest.json` → `index.js`（ESM）+ `style.css` |
| 目标版本 | SillyTavern ≥ 1.12；TauriTavern 1.19.x 为实测环境 |
| 语言 | 中文优先，附 en-us 词条 |

## 3. 功能范围

### MVP（M0–M2）

1. 悬浮 HUD：拖动、吸边、折叠、位置记忆；移动端自动改为底部抽屉
2. 三段数据区：**环境**（日期/时间/地点/天气）、**核心属性**（带上下限的数值条）、**关系/资源**（角色关系、货币、物品）
3. 数值变化动画：条形过渡、数字滚动、`+5 / -3` 浮动角标
4. 双通道取数 + 自动降级（见 §4）
5. 设置面板：启用、主题、展开字段、数据源优先级、自定义字段映射、调试
6. 切聊天 / 重抽 / 编辑 / 删楼后的状态重算（不能依赖"只监听新消息"）

### 后续（M3+）

- 字段模板（用户自定义分组与显示顺序）
- 多角色并列关系卡
- 历史快照与"本楼 vs 上楼"对比视图
- 导出/导入字段配置

## 4. 数据协议

> **v1.1 调整**：主通道改为「模型在回复末尾输出的状态条目块」，见 `prompts/status-bar.md`。
> 解析结果是有序条目（`{key, value, depth}`），由 `src/model.js` 归类成 chips / stats / rows / tip，
> 不再预设固定字段；模型可以按剧情增删条目。
> 下方 4.1–4.5 是 v1.0 的变量通道设计，保留作可选增强（MVU / 酒馆助手接入时优先读变量）。

### 4.1 通道优先级

```
① MVU / 酒馆助手变量（若可用）
② 消息内的 <status> JSON 块
③ 消息尾部的键值对行（兜底）
④ 上一次有效状态（永不显示空白）
```

每次刷新都按 ①→④ 尝试，任一命中即停；命中来源在调试面板可见。

### 4.2 通道 A：变量适配

页面内探测以下全局对象，任一可用即视为有变量源：

```js
window.TavernHelper?.getVariables
window.getVariables
window.Mvu?.getMvuData
```

取数目标：当前最新 AI 楼层的变量（`stat_data`），按字段映射表压平为状态模型。
不依赖 `getCurrentMessageId()`（该函数只在 TH 的 iframe 内可用），改用聊天数组的末条 AI 消息下标。

### 4.3 通道 B：`<status>` 块

```text
<status>
{
  "time": "第 3 天 19:20",
  "location": "旧城区 · 钟楼",
  "weather": "小雨",
  "hp": { "value": 78, "max": 100 },
  "mp": { "value": 30, "max": 60 },
  "stamina": 64,
  "affection": { "莉莉丝": 62, "守夜人": 41 },
  "money": 320,
  "items": ["绷带", "铜钥匙"]
}
</status>
```

规则：块内必须能 `JSON.parse`；解析失败不报错、静默降级到 ③。

### 4.4 通道 C：尾部键值对

只认**最后 3 行**内、以 `HP：78；MP：30；好感度：62` / `HP: 78, MP: 30` 形态出现的行。
标点兼容中英文冒号、分号、逗号；数字转数值条，其余转标签。

### 4.5 字段模型

```ts
type Stat = { value: number | string; max?: number; label?: string; tone?: 'good'|'warn'|'bad' };
type State = {
  env: { date?: string; time?: string; location?: string; weather?: string };
  stats: Record<string, Stat>;        // 默认 hp / mp / stamina / sanity
  relations: Record<string, Stat>;
  resources: Record<string, Stat>;    // money / items 等
  meta: { source: 'vars'|'block'|'kv'|'cached'; messageIndex: number; at: number };
};
```

字段→分组的映射放在设置里，默认按关键词匹配（hp/mp/体力/精神/好感/信任/金币/物品…），
未匹配的键落到"其他"，不丢数据。

## 5. 架构

```
manifest.json            ST 扩展清单
index.js                 入口：装配、事件订阅、生命周期
src/
  protocol.js            纯函数：抽取 <status> JSON / 条目行 / 尾部键值对
  keys.js                字段关键词表（中英同义词）
  model.js               纯函数：条目归类、合并、diff、空态
  adapter.js             宿主探测：TH / MVU / 消息文本
  store.js               每聊天状态存储（chatMetadata + 内存缓存）
  hud.js                 HUD 的创建、渲染、动画、拖拽
  settings.js            设置面板与持久化（extensionSettings）
  i18n.js                词条
prompts/status-bar.md    世界书提示词（状态栏条目规范）
style.css                HUD 与设置面板样式
settings.html            设置面板模板
tests/                   node --test 单测（只测纯函数）
tools/preview.html      独立预览页（假数据 + 交互演示）
docs/SPEC.md             本文件
```

约束：`protocol.js` / `model.js` 不碰 DOM、不碰 ST API，保证可单测；
`hud.js` 只读状态模型，不直接读聊天。

## 6. 生命周期与事件

| 事件 | 动作 |
|---|---|
| `APP_READY` | 挂载 HUD、恢复位置与上次状态 |
| `MESSAGE_RECEIVED` | 解析该楼 → 更新状态 → 渲染 |
| `MESSAGE_SWIPED` | 重算该楼（可能从有新状态的旧楼回退） |
| `MESSAGE_EDITED` / `MESSAGE_DELETED` | 从聊天末尾向前扫描重建 |
| `CHAT_CHANGED` | 载入该聊天的 `chatMetadata`；没有则扫描重建 |
| `GENERATION_STARTED/ENDED/STOPPED` | 状态点（生成中/空闲），可选 |
| `resize` / `orientationchange` | 收敛 HUD 位置到视口内 |

所有监听器集中登记、统一解绑；`onDisable`/`clean` 钩子清理 DOM 与存储键。

## 7. UI 规格

- 默认位置：右上角，距屏幕边缘 16px；拖拽后吸边并记忆（`localStorage`，按设备）
- 宽度 300–360px，高度自适应，最大 60vh 内部滚动
- 折叠态只留标题条（角色名 + 3 个关键数值摘要）
- 分组顺序：环境 → 核心属性 → 关系 → 资源
- 数值条：圆角、渐变、`value/max` 文本；`value/max < 0.25` 自动转警告色
- 变化动画：条形 400ms 过渡、数字 300ms 滚动、角标 900ms 上浮淡出
- 主题：深色 / 浅色 / 跟随酒馆（读 `--SmartTheme*` 变量，缺失则回退自有色板）
- 触屏：`pointer` 事件统一处理，避免与聊天滚动冲突；移动端折叠为底部抽屉

## 8. 设置项

| 键 | 类型 | 默认 |
|---|---|---|
| `enabled` | bool | true |
| `theme` | `dark`\|`light`\|`auto` | auto |
| `position` | `{x,y,edge}` | 右上 |
| `collapsed` | bool | false |
| `sourceOrder` | `vars`\|`block`\|`kv` 的排列 | vars → block → kv |
| `sections` | 分组开关 | 全开 |
| `fieldMap` | 用户自定义映射 | 空（走关键词默认） |
| `animation` | bool | true |
| `debug` | bool | false（显示来源、解析耗时、原始数据） |

## 9. 里程碑与验收

| 阶段 | 内容 | 验收 |
|---|---|---|
| M0 | 清单、入口、HUD 挂载、设置面板骨架 | 装上后出现在扩展列表，可开关，HUD 能显示 |
| M1 | 协议解析、状态模型、MVU 适配、单测 | `node --test` 全绿；三种通道都能出数；切聊天不丢 |
| M2 | 渲染细化、动画、主题、拖拽/折叠、移动端 | 桌面与窄屏均可用；重抽/编辑后数值同步 |
| M3 | 边界修复、性能、文档、预览页 | README 可照做安装；刷新/重启后状态自恢复 |

## 10. 验证

1. **单测**：`node --test tests/`，覆盖 4 种输入（JSON 块、脏 JSON、键值对、空）与合并规则
2. **预览页**：`tools/preview.html` 双击即看，模拟数据变化与主题切换
3. **真机**：TauriTavern 或 SillyTavern 中安装，按清单逐条点：
   - 新聊天首楼无状态 → 显示空态而非报错
   - 连续 3 轮数值变化 → 动画正确、无闪烁
   - 重抽 / 编辑 / 删楼 → 数值正确回退
   - 切换聊天 / 刷新页面 → 状态恢复
   - 窄屏（375px）→ 不遮挡输入框

## 11. 风险与待定

| 风险 | 处理 |
|---|---|
| MVU / 酒馆助手 API 非官方，版本间会变 | 全部调用包 `try/catch`，探测失败自动走 ②③，调试面板显示实际来源 |
| 状态栏挤占移动端聊天区 | 默认折叠为抽屉；提供"仅悬浮按钮"模式 |
| 每轮让模型输出 JSON 有 token 成本 | 默认不注入提示词，只解析已有输出；提供可选的注入开关 |
| 与其它 HUD 类扩展（如 html-inject）冲突 | DOM 用独立前缀 `dsb-`，只在 `body` 下挂一个根节点 |
| 消息里的 class 被 ST 加 `custom-` 前缀 | 我们直接操作 DOM，不经过消息净化管线，无此问题 |

## 12. 待确认

1. 视觉风格（见 `tools/preview.html`）是否符合预期？
2. 字段默认集合是否需要增减（HP/MP/体力/精神/好感/金钱/物品）？
3. 是否现在装 TauriTavern 做实测环境？
