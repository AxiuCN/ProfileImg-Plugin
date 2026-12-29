# AGENTS.md

This file provides project-level guidance to AI coding agents (DSH / Claude Code) when working with code in this repository.

## 项目概况

ProfileImg-Plugin — TRSS-Yunzai 的面板图图库管理器：管理默认图库、多主仓库、第三方只读源与屏蔽图库，把图库通过 miao 的 `profileImgSrc` 注册给 miao 读取。ESM（`"type": "module"`），依赖 `sharp` 与 `yaml`。**3.4.0 起旧 junction 聚合布局的识别与迁移能力已退役**，布局只剩 `ready` / `fresh` 两态，不再有 `#迁移图库`。

- **依赖 miao-plugin 2.5.20+** — 图库通过 `miao-plugin/config/profile.js` 的 `profileImgSrc` 注册；`#预览` 另需 miao 的面板模板与内部模块
- **可选依赖 Atlas-Plugin** — 角色别名优先走其 `modules/aliasApi.js` 门面，未安装 / 表为空时用本地实现兜底，见 [`docs/模块-别名.md`](docs/模块-别名.md)
- **单入口** — 有 `index.js` 时框架不注册文件 watcher（无热重载），任何 `.js` / 模板改动都要**完整重启** Yunzai
- **分层** — `apps/`（事件绑定与命令）→ `modules/`（业务：别名、压缩、预览、状态图数据）→ `model/`（数据访问：Git、源配置、探测、索引、锁）→ `components/`（配置、常量、渲染、通知、文件名解析）→ `resources/`（模板与样式）；细节见 [`docs/架构.md`](docs/架构.md)
- **回归套件** — `pnpm test`（= `node test/run.mjs`，任意 cwd 可跑，缺前置打印「跳过」并 exit 0）；清单见 [`test/AGENTS.md`](test/AGENTS.md)，数量以 `--list` 为准
- **公共 CI** — `.github/workflows/ci.yml` 调 `AxiuCN/Yunzai-Plugin-CI`（Linux、Windows 两平台（macOS 可选） × Node 24/26）；`ci/profile.mjs` 声明 miao companion、合成身份与夹具；e2e 场景见 [`test/AGENTS.md`](test/AGENTS.md)

当前提供：图库状态图（`#图库状态` / `#主图库状态` / `#屏蔽图库状态`）、`#图库帮助`、`#图库初始化`、图库下载 / 更新 / 删除、面板图上传 / 替换 / 删除 / 屏蔽 / 启用 / 重命名、`#xx面板图列表`（含屏蔽列表）、`#xx面板图可视化`（含屏蔽可视化）、`#预览xx面板图N`。

### 快速参考

屏蔽图库有未解决的 Git 冲突时，自动更新和 `#屏蔽图库更新` 提示手动处理，保留合并现场。

| 功能 | 入口（优先级） | 触发 | 权限 |
|------|---------------|------|------|
| 面板图上传 / 替换 | `apps/upload.js`（1） | `#添加xx面板图 [作者] [来源] [备注]` / `#替换xx面板图N` + 图片 | 主人 / 授权成员 |
| 面板图删除 | `apps/delProfileImg.js`（1） | `#删除xx面板图N` | 主人 / 授权成员 |
| 面板图列表 | `apps/profileImgList.js`（1） | `#xx面板图列表` / `#xx面板图屏蔽列表` / `#xx屏蔽面板图列表` | all |
| 面板图预览 | `apps/previewProfileImg.js`（1） | `#预览xx面板图N`（`*` = 星铁） | all |
| 屏蔽 / 启用 | `apps/moveBlockImg.js`（5） | `#屏蔽xx面板图 N` / `#启用xx面板图 N` | 主人 / 授权成员 |
| 重命名 | `apps/renameProfileImg.js`（5） | `#重命名xx面板图N 作者 来源 [备注]` | master |
| 图库状态（出图） | `apps/status.js`（5） | `#图库状态` / `#主图库状态` / `#屏蔽图库状态` | all |
| 帮助图 | `apps/help.js`（5） | `#图库帮助` | all |
| 初始化 | `apps/initGallery.js`（5） | `#图库初始化` | master |
| 下载 / 更新 / 删除图库 | `apps/download.js` / `apps/update.js`（5） | `#下载主图库` / `#主图库更新` / `#下载第三方图库 <URL> [目标目录]` / `#更新第三方图库 [图库名]` / `#删除第三方图库 <名>` … | master |
| 自动更新 | `apps/update.js` | 统一 cron，仅汇总实际检查的图库，按库报告拉取前后的本地版本变化、远程检查失败或取锁跳过 | 系统任务 |

**新增功能**：`apps/` 下新建一个 `.js`（export 一个继承 `plugin` 的 class），`index.js` 自动发现，无需改入口。

## 文档索引（按需阅读，别一次全读）

| 想了解 / 要改的东西 | 先读 |
|---|---|
| 目录结构、入口加载 7 步、分层职责、序号段位、数据流、框架全局变量 | [`docs/架构.md`](docs/架构.md) |
| 配置三层、第三方源结构探测、登记流程、路径约定、成员权限、命名格式、map.json、存储路径 | [`docs/图库源与配置.md`](docs/图库源与配置.md) |
| UI 基调（`ui.css` / 宽度 / 字号 / 字体）、三套出图页面、页脚版权行 | [`docs/UI-出图.md`](docs/UI-出图.md) |
| 面板图预览：虚拟面板、占位骨架、miao 渲染契约 | [`docs/模块-预览.md`](docs/模块-预览.md) |
| 角色别名：Atlas 门面优先、标准名优先、版本同步、多源目录判定、watcher 二选一 | [`docs/模块-别名.md`](docs/模块-别名.md) |
| 初始化 / 更新 / 锁与并发 / Git 规范 / 待办清单 | [`docs/初始化与更新.md`](docs/初始化与更新.md) |
| 套件清单、e2e 场景、夹具与断言规范 | [`test/AGENTS.md`](test/AGENTS.md)（进入 `test/` 时自动加载）、[`test/README.md`](test/README.md) |
| 盘符、部署流程、出图 POC 做法（**不入库**） | `docs/private/`（新克隆上不存在） |

## 约定

1. **ESM** — 全部 `import` / `export`，不用 `require`
2. **日志** — 前缀 `[ProfileImg-Plugin]`，级别只用 `info` / `warn` / `error`（框架等级 info，`debug` 等于不输出）；调试日志排查时临时加、**验证完必须还原**
3. **中文** — 注释、`name` / `dsc` 等字段、用户可见文案一律简体中文
4. **一个 `apps/` 文件只导出一个 class** — 其余导出（常量 / 工具函数）随意，但 `index.js` 用 `isPluginClass()` 选取；多导出一个常量（ESM key 按名字排序，大写在前）会顶掉 class，导致该命令整条规则静默不注册；`smoke-imports` 断言「恰好一个 class」
5. **配置三层** — `defSet/config.yaml`（模板）→ `config/config.yaml`（运行时，git-ignored）→ `config/config.yaml.example`（参考）；`getPluginConfig()` 兜底读 `.example`，**禁止**解析模板过滤 `${变量}`（空占位会生成非法 YAML）
6. **运行时数据不入库** — `config/*.yaml`、`data/`、`resources/gallery/*`（`map.json` 例外，入库）
7. **版本号与版权行** — `components/pluginVersion.js` 读 `package.json`；出图页脚用 `buildCopyright()`（框架名按 bot 根包名判定）
8. **回归套件** — 改到数据口径或共享链路时同步补 / 更新套件；规范见 [`test/AGENTS.md`](test/AGENTS.md)
9. **文档必须同步** — 功能 / 命令 / 配置变更时同批更新：`docs/` 对应册、`README.md`（面向使用者）、本文件的快速参考、[`test/AGENTS.md`](test/AGENTS.md)（套件表）。文档站由用户自行维护，本仓库不要求同步
10. **不擅自扩大改动** — 只做明确要求的改动；数据口径与契约类改动先给方案再动手

## 硬约束速查（改前必读；细节见各册）

1. **上传 / 删除 / 列表 / 预览的 `priority` 必须是 1** — 必须高于 miao-plugin 默认优先级才能拦截；下载 / 更新 / 状态等为 5
2. **图库源配置只由 `model/profileSrc.js` 写** — 文本级替换 `profileImgSrc` 声明段、保留其它 export 与注释；手改会被启动时的幂等同步覆盖；miao 只在模块加载时读一次 → **变更后必须重启**
3. **段位寻址** — 默认图库 10001~99999、主仓库 1~9999 参与 `#面板图N`；第三方源不参与（`displayN` 恒为 `null`，仅展示）
4. **第三方图库必须登记在 `gallery_config.yaml`** — 唯一凭证，`dir` 写绝对路径；目录扫描结果**永不**直接作为 miao 源，未登记目录只在状态 / 日志里提示
5. **不覆盖本地图库** — 目标目录存在、非空、且无 `.git` 时拒绝下载
6. **上传序号在写盘前取** — `_getNextSeq()` 必须在 fetch 与压缩之后、`writeFileSync` 之前调用，取号与写盘之间不得有 await（否则并发撞号，删 / 屏蔽打错目标）
7. **写入的字节必须匹配扩展名** — 上传 / 替换统一走 `_toTargetFormat()`
8. **文件操作与 Git 更新共用源级锁** — 下载 / 更新 / 删除用 `thirdPartyLockId()`；改动主仓库或屏蔽图库文件用 `mainRepoLockIdForPath()` + `acquireLocks()`
9. **Git 调用一律 argv 参数化 + 白名单** — 不拼 shell 字符串；地址与分支名拒绝 `-` 开头
10. **星铁前缀就地放行** — 框架只把 `*` / 星铁系写法归一成 `#星铁`（不剥离），命令层只认 `星铁` 一个词、就地加可选 `(?:星铁)`；**别把各种星铁写法或「原神」抄进正则**（会误命中日常词汇）
11. **同族正则的顺序：屏蔽写法必须排在普通写法之前** — 否则角色名会被吃进「屏蔽」二字（`visualize-cmd` 按框架匹配顺序钉住）
12. **预览** — 游戏以 miao 数据为准；虚拟数据（伪造 UID `100000009`、不走 miao Player、假圣遗物用真实 id）；未收录角色借占位骨架；**渲染结果直接 `e.reply(图片段)`，不要自拼 `base64://`**（生产会报 `unsupported file type: undefined`）
13. **UI 基调唯一来源 `resources/common/ui.css`** — 帮助 / 状态 750px、可视化 1000px，一律 `render(..., 'jpeg')`（png 会透明底）；标题旁标记要与标题同字体同字号
14. **状态图对所有人生效 → 渲染数据不得回显服务器绝对路径**（只给目录名）
15. **重启提示统一 `restartHint()`**（只说「重启 Yunzai」）；同步结果统一 `buildSyncReport()`
16. **列表合并转发上限 20 张**；可视化每页 20 张（4 列 × 5 行）
17. **锅巴 schema 每个大 label 一个文件** — `guoba/index.js` 只做拼装；`defSet/config.yaml` 的每个 `${变量}` 必须在 `guoba/index.js` 的 `defaultValues` 里有对应项
18. **别名来源 Atlas 优先（门面契约 v2）** — 动态 import + try/catch（静态 import 会让未装 Atlas 的机器整插件加载失败）；先用 `resolveCanonical(name, gameId, { type: 'character' })` 拿**规范名**（方向明确），规范名无目录再退回输入名、再退回 `resolveAlias` 候选；旧门面没有 `resolveCanonical` 时靠 `typeof` 探测自动跳过；本地表始终构建，仅作降级兜底并按 `getAliasVersion()` 同步失效；**watcher 二选一**；`resolveRoleName(name, game)` 的 game 由命令侧传
19. **角色目录读取只走 `resolveRoleDirectory`** — realpath 校验目标必须在源根内（越界 / 目录链接指向源外 / 不存在 → 空串）；屏蔽写入目标目录可能尚不存在、realpath 会失配，走 `getBlockedDir` 的纯字符串安全名判定

## 测试

回归套件在 `test/`（**入仓库**）：`pnpm test`（= `node test/run.mjs`，任意 cwd 可跑，缺前置打印「跳过」并 exit 0）。

```bash
cd plugins/ProfileImg-Plugin
pnpm test                     # 全量
pnpm test -- --list           # 只列套件
pnpm test -- --filter=alias   # 只跑文件名含 alias 的
```

套件清单、前置、e2e 场景与断言规范见 [`test/AGENTS.md`](test/AGENTS.md)（进入 `test/` 时自动加载）；夹具与逐套细节见 [`test/README.md`](test/README.md)。

## 待办（摘要）

- **第三方寻址增强** — 第三方图不参与序号；如需屏蔽 / 删除，需设计「源名 + 局部序号」语法，并把第三方屏蔽从「改源内文件为 `.bak`」改成插件侧记录
- **map.json 降级** — 多源布局下「角色 → 主仓库」不再是唯一路由，可降级或弃用
- 完整待办与历史妥协清理进度见 [`docs/初始化与更新.md`](docs/初始化与更新.md) 末节