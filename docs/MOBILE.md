# 手机 TauriTavern 安装与测试

TauriTavern 的扩展只能通过 **匿名 HTTP(S) Git 地址**安装，不支持 SSH、带凭据、
带 query、LFS、submodule，也**不支持 ZIP 直接安装**。好在现在有公开仓库了，直接填地址就行。

## 准备文件

- 仓库：<https://github.com/huangbin2968/INTIMATE-HUD>
- 备用本地包：`dist/dynamic-status-bar-0.1.1.zip`
- 测试角色卡：`dist/莉丝婕-测试卡.png`，首楼自带状态栏块，不填 API 也能看 HUD

## 路线 A（推荐）：Git 地址直装

1. 手机 TauriTavern → 扩展（Extensions 抽屉）→ **安装扩展**，填：

   ```
   https://github.com/huangbin2968/INTIMATE-HUD
   ```

2. 等克隆完成，刷新页面。
3. 扩展列表里出现「📋动态状态栏」。以后在「管理扩展」里点更新即可拉到最新提交。

> 克隆下来的文件夹名是 `INTIMATE-HUD`，扩展内部名是 `third-party/INTIMATE-HUD`；
> 设置面板会按实际文件夹名找模板，名字不叫 dynamic-status-bar 也能正常显示。

## 路线 B：本地 ZIP（GitHub 访问不畅时）

1. 先装社区扩展 `tt-batch-import`（同样用 Git 地址安装）：

   ```
   https://gitcode.com/k9985/tt-batch-import.git
   ```

   装完启用，刷新页面。
2. 把 `dist/dynamic-status-bar-0.1.1.zip` 存到手机。
3. 用它的「批量导入」→ **扩展包** 标签 → 选这个 ZIP → 安装。
4. 回到扩展列表，应该出现「📋动态状态栏」。

> tt-batch-import 会把扩展存进 TauriTavern 的扩展存储并运行期激活，重启后仍在。
> 它要求 **TauriTavern**，原版 SillyTavern 用不了这个本地扩展包功能。

## 路线 C：手动放进扩展目录（桌面端方便）

- 个人：`data/default-user/extensions/INTIMATE-HUD`
- 全局：`data/extensions/third-party/INTIMATE-HUD`

手机端数据目录是应用私有的，普通文件管理器进不去，所以手机上别走这条。

## 手机端行为

- 默认**折叠**成一条摘要，点 `▸` 展开；折叠状态会记住
- 展开后垫在输入框上方（按 `#send_form` 高度自适应），不挡发送按钮
- 正文区域可以上下滑，不会带动页面滚动
- 右上角 `◐` 在「跟随酒馆 / 深色 / 浅色」之间切
- 卡片是单行信息条 + 数值条 + 文本条目，长内容可滚动

## 手机上测什么

1. 导入「莉丝婕」测试卡，打开聊天 → 首楼渲染完，底部出现折叠状态的卡片
2. 点开卡片：姓名、想法、当前形象、身体状态、情绪、关系 62/100 进度条、环境、短评
3. 划一下卡片正文，确认是卡片内部滚动，不是整页在滚
4. 旋转屏幕 / 切换聊天，卡片位置和状态不串
5. 有 API 的话真聊一句，看新一轮回复是否驱动数值变化（数字滚动、进度条、`+/-` 角标）

## 已知事项

- `<status>…</status>` 会作为正文显示；想隐藏就在正则脚本里把
  `<status>[\s\S]*?</status>` 替换为空，HUD 仍能读到原始文本。
- 如果安装后**设置面板空白**：本扩展的设置面板优先走酒馆模板接口，失败才回退到
  同目录 `settings.html`。HUD 本身不依赖它，先用默认设置也能跑。
- 这个包没有 `.git`，将来有 Git 地址后重装一次即可获得更新能力。
