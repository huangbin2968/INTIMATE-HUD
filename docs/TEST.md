# 真机测试清单

> 手机 TauriTavern 的安装与测试见 [MOBILE.md](MOBILE.md)；本页是本机 SillyTavern 的桌面清单。

环境：本机临时安装的 SillyTavern 1.19.1（`.st-test/SillyTavern`），扩展已放进
`public/scripts/extensions/third-party/dynamic-status-bar`。

## 自动验证（已跑过）

单测：

```powershell
node tests/protocol.test.mjs
node tests/model.test.mjs
node tests/adapter.test.mjs
node tests/store.test.mjs
```

DOM 冒烟（jsdom 模拟酒馆页面，加载扩展入口真实渲染）：

```powershell
cd .st-test/harness
node smoke.mjs
```

覆盖 12 项：HUD 挂载、标题、环境信息条、关系数值条、文本条目、短评、来源标记、
折叠、二次消息更新、变化角标、旧条目保留。当前结果：全过。

## 0. 启动

```powershell
node server.js
```

默认地址 `http://127.0.0.1:8123`。后台任务已在跑的话，直接开浏览器。

## 1. 零 API 自检（不需要填密钥）

1. 打开页面，右侧角色列表里选「莉丝婕」（测试卡，首楼自带状态栏块）。
2. 等首楼渲染完，右上角应出现「📋动态状态栏」悬浮卡。
3. 核对内容：姓名、想法、当前形象、身体状态、情绪、关系条、环境、短评。

这一步只验证「解析 + 渲染」，不调用模型。

## 2. 交互

- [ ] 拖动标题栏，松手后位置记住；刷新页面位置还在
- [ ] 点 `▾` 折叠，只剩标题和摘要；再点展开
- [ ] 点 `◐` 在「跟随酒馆 → 深色 → 浅色」间切换
- [ ] F12 设备模拟 375px 窄屏：卡片落到底部，不遮挡输入框
- [ ] 连续切两个聊天，状态互不串

## 3. 真对话（需要 API）

1. 设置 → 连接，填可用的 API 与密钥。
2. 和「莉丝婕」说一句话。
3. 看新回复末尾的 `<status>` 块是否让 HUD 更新：数字滚动、进度条过渡、`+/-` 角标。

## 4. 边界

- [ ] 普通回复（没有状态块）时，HUD 保留上一次状态，不闪空白
- [ ] 在该聊天里删掉最后一条消息：HUD 回退到上一条有状态块的楼层
- [ ] 新建一个空聊天：HUD 显示「还没有状态数据」
- [ ] 刷新页面：状态从 `chatMetadata` 恢复

## 5. 已知事项

- `<status>…</status>` 会作为正文显示。想隐藏：正则脚本里把
  `<status>[\s\S]*?</status>` 替换为空，HUD 仍能读到原始文本。
- 测试卡的 `system_prompt` 里已内置状态栏指令，所以不用额外配世界书；
  正式使用时按 `prompts/status-bar.md` 往世界书里放一份即可。
- 这是扩展的 M1 版本：消息内联卡片、多角色标签页还没做。
