# AGENTS.md — ProfileImg-Plugin / test

本目录是 ProfileImg-Plugin 的回归套件（**入仓库**）。本文件是插件根 [`AGENTS.md`](../AGENTS.md) 测试章节的就近分册：套件清单在这里维护，进入 `test/` 工作时随嵌套级指令自动加载；逐套的详细覆盖与夹具说明见 [`README.md`](README.md)。

## 运行

```bash
cd plugins/ProfileImg-Plugin
pnpm test                     # 全量（= node test/run.mjs，任意 cwd 可跑）
pnpm test -- --list           # 只列套件
pnpm test -- --filter=alias   # 只跑文件名含 alias 的
```

不启动 bot：直接跑真实生产代码路径。**缺前置打印「⏭ 跳过」并 exit 0**，断言失败 exit 1。

## 公共设施（`_helper.mjs`）

路径推导（`pluginRoot` / `appRoot` / `miaoDir` / `tmpDir` / `mod()`）、前置（`requireMiaoPlugin()` / `skip()`）、断言计数（`checker()`）、框架全局桩（`installFrameworkStubs()`：logger / plugin / redis / cfg / segment）。

- 桩与前置都收敛在这里，套件不重复实现；
- `process.chdir(appRoot)` 由 `_helper.mjs` 统一做（生产代码按 cwd 解析 `plugins/`）。

## 规范

- 命名 `<主题>.test.mjs`，主题写**被测行为**（`src-probe` / `upload-reply`），不用 `check-` 之类历史前缀
- 路径一律经 `_helper.mjs` 推导，**禁止裸相对字面量与盘符绝对路径**
- 临时产物只写 `test/.test-tmp/`（gitignore）；需要临时改真实文件的套件必须**可逆**（`finally` 清理）
- **断言必须能真的失败**：新增套件应临时还原被修的代码确认转红，再恢复后入库
- **夹具里的 `git commit` 必须加 `-c commit.gpgsign=false`**：宿主机全局开签名时非交互会卡 pinentry，夹具失真
- 只测对外行为与契约；不为测试给内部实现加导出

## 单测套件

| 套件 | 覆盖 | 前置 |
|------|------|------|
| `src-probe` | 源结构探测（tier / 平铺 / 危险平铺 / 一层分组不依赖命名 / `resolveSourceDirs` / `resolveRoleFilePath`） | 无 |
| `profile-src` | miao `profile.js` 读写与能力探测 + 源列表构建（分组展开、主仓库不支持分组） | miao 配置模板 |
| `layout-guard` / `layout-notice` | 布局两态守卫（`ready` 放行 / `fresh` 拦截与 `allowFresh`）/ 启动提示两状态与 24h 节流、失败重试 | miao 配置模板 / 无 |
| `gallery-index` | 多源索引（源列表、跨源读取、段位升序、`.bak` 排除、统计）+ `resolveRoleDirectory` 的源内范围校验 | miao 配置模板 |
| `gallery-lock` | 锁：id 归属、二次获取被拒且隐藏锁文件内容、多锁回滚、过期 / 损坏接管、文件名消毒 | 无 |
| `gallery-update` | 第三方图库按名与批量更新、目录检查、屏蔽与第三方图库拉取失败提示及安全日志、三类图库远程版本检查、本地领先与分叉时的版本通知、全部关闭或部分启用时的通知范围、占锁跳过与恢复、锁目录异常提示 | Git（本地） |
| `preview-panel` | 虚拟面板 + 渲染数据齐备 + 立绘路径 + 命令解析与占位骨架 + 失败分支 | miao 内部模块与模板 |
| `command-prefix` | 星铁前缀就地放行（角色名捕获干净）+ 非归一写法负例 | 无 |
| `visualize-cmd` | 可视化 / 屏蔽列表写法路由（屏蔽优先）+ 屏蔽数据源定位 + `getBlockedDir` 安全名 | 无 |
| `replace-image` | 替换不改名 + PNG 转目标格式 + 未带图 / 序号无效提示 | 无 |
| `upload-reply` | 上传完成回复的 `@` 段：私聊不发 at、群聊 at 并截断群名片 | 无 |
| `status-output` | 状态图数据安全（不回显绝对路径）+ 第三方分组层级与更新时间 + `statSource` 口径 | 无 |
| `repo-branch` / `git-args` | 默认分支探测 / Git 参数安全（拒绝 `-` 开头） | git |
| `third-party-path` / `unregistered-repo` | 第三方路径解析与防覆盖 / 未登记目录发现与补登记 | 无 |
| `alias-fallback` | 别名本地实现（不依赖 Atlas）：预设 / 精确 / 大小写 / 模糊 / 未知、路径式名称拒绝、第三方源参与裁决 | 无 |
| `alias-atlas-priority` | Atlas 门面 v2：`resolveCanonical` 的方向（别名 → 标准名）、标准名保持自身目录、只有别名目录时回退、表重建后随 `getAliasVersion()` 失效 | 真实 Atlas ≥ 1.8（API v2）且表非空 |
| `guoba-schema` | 锅巴 schema、无退役字段、模板变量一致、写入保注释 | 无 |
| `smoke-imports` | 全模块可加载、每个 app 恰好一个 class、关键跨模块契约（argv / 锁 / 取号 / 版权行） | 无 |

`gallery-update` 还覆盖屏蔽图库首次合并冲突和重复更新，检查手动处理提示及合并现场。

## e2e（公共 CI，不在 `pnpm test` 内）

`test/e2e/*.e2e.mjs` 由 `AxiuCN/Yunzai-Plugin-CI` 的 reusable workflow 在**真实框架 + 真实 OneBot v11** 下执行，Linux、Windows × Node 24/26，macOS 可选。

| 场景 | 覆盖 | 前置 |
|------|------|------|
| `00-status-fresh` | `#图库状态` 被 fresh 守卫拦截 | miao 2.5.20+ |
| `01-list-fresh` | `#胡桃面板图列表` 同上 | 同上 |
| `02-preview-fresh` | `#预览胡桃面板图1` 同上 | 同上 |
| `03-visualize-fresh` | `#胡桃面板图可视化` 同上 | 同上 |
| `04-help` | `#图库帮助` 出图（image 段） | 同上 + Chrome |
| `05-init` | `#图库初始化`（master）完成，且之后仍为 fresh | 同上 |
| `10-ready-status` | seed 主仓库夹具后 `#图库状态` 出图 | 同上 + Chrome |
| `11-list` | seed 后列表走 `send_group_forward_msg` | 同上 |
| `12-preview` | seed 后 `#预览胡桃面板图1` 出图 | 同上 + Chrome |
| `13-delete-permission` | 普通成员删除被拒，原图字节不变 | ready 夹具 |
| `14-preview-missing` | 私聊请求不存在的序号，返回引导且不发送其他图片 | 同上 |
| `15-replace-invalid` | 替换时缺附件、传入损坏的 PNG，均保留原图 | 同上 + sharp |
| `16-rename-invalid` | 版权字段非法字符和下划线校验，文件名与内容不变 | ready 夹具 |
| `17-rename-repeat` | 修改作者、来源、备注，重复提交保留同一文件 | 同上 |
| `18-delete-sequence` | 删除后保留邻图原序号，重复删除与预览缺号均被拒 | 同上 |
| `19-block-restore` | 屏蔽后隐藏、启用后归位、屏蔽列表别名正常分流 | 同上 |

- **文件前缀即执行顺序**：同一次运行只启动一次 bot，状态继承；`00–05`（fresh）必须在 `10–19`（ready）之前
- `_seed.mjs` 不带 `.e2e.mjs`，不是场景；它幂等地把 `ci/fixtures` 铺成主仓库（`getActiveRepoIds()` 恒含 0），再由 `#图库初始化` 把布局切成 `ready`
- 公共侧不提供本地一键跑，改动后靠 push 触发；失败取 artifact 的 `runner.log` / `bot.log` / `peer-frames.jsonl`
- 检查回复内容、消息段、合并转发动作和合成文件的落盘结果。出图不比像素、字体、颜色