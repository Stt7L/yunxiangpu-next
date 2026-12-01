# 云享谱 Next · 独立 Web 版

GitHub Pages：<https://stt7l.github.io/yunxiangpu-next/>（独立新版地址）

新旧项目的前端与数据存储互相隔离。网页版目前仍为本地存储版，跨设备数据可通过备份导入导出。

云享谱原 Demo 的移动端优先重设计。保留原品牌与数据体系，采用用户提供参考图的黑、白、低饱和绿、粉、黄配色。手机端是独立的 App 式布局（五项底部导航、纵向工作流），宽屏采用左侧深色轨道和 Dashboard。

## 立即体验（不需要安装）

双击 `dist/云享谱-Next-浏览器预览.html`，或把它拖入 Chrome / Edge / Safari。此 HTML 包含全部运行代码、参考数据、样式和本地预览图片，不需要 Node、网络或服务器。

数据由当前浏览器保存；直接打开本地文件时，浏览器的本地存储策略可能各不相同。不要清缓存或移动文件后假设一定能找回数据；建议使用「我的 → 导出备份」。需要长期使用请选择下方 HTTP 服务模式。

## 开发与运行

要求 Node.js 18 或更高；无第三方 npm 依赖。解压到独立目录，在项目根目录打开终端：

```sh
npm run build
npm test
npm run dev
```

浏览器打开 http://localhost:4178 。Windows 用户可在 PowerShell 中使用 `$env:HOST='0.0.0.0'; npm run dev` 将服务监听在本机可信局域网；手机与电脑在同一网络时，可打开终端输出的 LAN 地址（可能需要网络/防火墙许可，请勿开放到公网）。PWA 安装与服务工作线程需要浏览器支持和安全上下文（localhost 或 HTTPS）；尚未在实际设备验证安装。

- `src/app.js`：交互与页面
- `src/core.js`：配方、成本、份量、价格、备份及采购领域逻辑
- `src/styles.css`：移动优先设计、桌面适配和可访问性规则
- `src/seed-data.js`：来自旧版的参考数据（215 项价格、187 个别名、58 份精选配方/工艺记录）
- `public/`：原品牌、迁移的预览图片；保留缺图的分类图形
- `scripts/build.mjs`：生成资源映射与独立 HTML
- `tests/`：Node 自动化测试
- `sw.js` / `manifest.webmanifest`：PWA 资源与离线缓存配置

## 数据边界

- 原始 Demo（GitHub Pages）和旧 Supabase 后端未修改、未部署、未写入。
- 新版储存键 `yunxiangpu.next.v1` 独立于旧版。初始个人配方为空，只有精选库预置原共享数据。
- Next 版支持旧 Demo 同项目的 Supabase 账号认证与独立云端工作区（需部署迁移）；不包含服务端密钥或在线投稿。旧版 JSON 备份可导入；默认不更新同名价格，需用户主动勾选。备份合并覆盖新工作区范围，不影响旧 Demo。旧版各种历史备份格式仍需以真实备份测试。
- 参考价不是实时报价。未匹配原料或不兼容单位会明确显示待补价；不默认假定质量与体积密度相同。销售毛利为参考，不含未录入的人工等成本。
- 文本智能导入为本地规则解析，非生成式 AI/OCR；请核对数量及单位后保存。
- 部分旧配方仅有工艺步骤而无材料；保留原始内容，不虚构数量。可手动补全。
- 手机与桌面通过同一个响应式页面实现。Web 版使用 Apple HIG 启发的排列、渐进披露、导航层玻璃效果、触控和安全区；不是 Apple 原生 SwiftUI 或完全等同 Liquid Glass 的材质。

## 验证记录

已执行 `npm run build`，14 项 Node 测试通过（包括独立 HTML 的真实脚本在模拟 DOM 环境中的初始化、五页模板、导入保存、成本更新、倍量、购物清单、制作步骤、备份与数据隔离）。HTTP 服务器及关键资源实测返回 200，无关 tests 路径返回 404。

源码审查涉及排版、留白、对比、长文本、窄屏样式、动态反馈、焦点限制、减少动效/透明度、安全区、较大触控区域、独立原创视觉。尚未通过真实浏览器截图或 iPhone Safari 实机验收：远程 D 盘路径未获项目权限，执行环境缺 Chromium 可执行文件、浏览器扩展无当前会话连接、云浏览器禁止访问本地文件 URL。实际浏览器尺寸、PWA 安装及触控需继续检查，不能将模拟 DOM 测试等同于视觉验收。

设计依据：[Apple Human Interface Guidelines — Layout](https://developer.apple.com/design/human-interface-guidelines/layout)、[Liquid Glass](https://developer.apple.com/documentation/TechnologyOverviews/liquid-glass)。

## 云享谱 Next 账号与同步（v5）

- 认证：沿用 YUNXIANGPU 的 Supabase Auth（邮箱/密码），浏览器只使用既有公开 anon 凭据。SDK 固定为官方 `@supabase/supabase-js@2.120.0` MIT 浏览器包，存放在 `src/vendor/`，来源 npm 官方包并校验 dist.integrity。
- 访客可离线使用；登录后切换到按 UUID 隔离的本机缓存及云工作区。访客配方不会自动上传。通过个人中心「迁移本机访客数据」主动合并。
- 云端工作区迁移：`supabase/migrations/202612010001_yunxiangpu_next_workspaces.sql`。由有管理权限的用户在 **同一个 YUNXIANGPU Supabase 项目** 的 SQL Editor 或对应迁移工具中执行。该事务只创建 Next 专用表、行级权限和版本检查触发器，不修改旧 Demo 表或身份认证设置。若表不存在，前端如实显示「云端表待启用」，保留本机修改。
- Auth URL Configuration 中须 **追加** `https://stt7l.github.io/yunxiangpu-next/` 为允许的 Redirect URL；保留既有 Site URL 与其他 Redirect URLs。邮箱验证不应关闭；正式面向用户开放注册前检查 SMTP/邮件投递配置。
- 工作区快照采用乐观版本控制，跨设备更新冲突时由用户选择保留版本并支持导出备份，不静默覆盖新版本。
- 测试：`node scripts/build.mjs && node --test tests/core.test.mjs tests/ui.test.mjs tests/cloud.test.mjs`。

## v6 · 共享配方管理与账户体验

- 四项主导航（首页、我的厨房、共享库、我的），原材料价格库从首页进入；厨房仍可独立创建个人配方。
- 共享库支持只读种子配方与独立云覆盖记录；空表保留 58 份种子，删除用墓碑记录，不会因刷新恢复被删除的配方。
- 应用 `supabase/migrations/202612010002_yunxiangpu_next_shared_recipes.sql` 到与 Next 同一 Supabase 项目：管理员资格由服务端匹配已验证邮箱及 auth.uid()，普通用户只能读取。不要把管理员授权放进用户可编辑的 metadata。原 Demo 表不变。前端在表不可用时保留只读种子，绝不假装发布成功。
- 图标操作集使用 Lucide 0.468.0（ISC，固定源与许可证）；价格库/访客使用图像生成的原创 16 格素材图集，单个压缩图集按类别渲染。
- 自动登录开启时使用持久化令牌；关闭后使用当前浏览器标签会话存储，不保存明文密码。密码显示/隐藏为本地交互。
