# test/ — ProfileImg-Plugin 回归套件

> 就近分册（套件清单、前置、e2e 与规范摘要）见 [`AGENTS.md`](AGENTS.md)；本文件讲逐套细节与夹具做法。

## 运行

```bash
cd app/plugins/ProfileImg-Plugin
pnpm test                        # = node test/run.mjs（任意 cwd 可跑）
node test/run.mjs --list         # 列清单
node test/run.mjs --filter=probe # 只跑文件名含 probe 的
node test/xxx.test.mjs           # 单跑（任意 cwd）
```

不启动 bot：直接跑真实生产代码路径。**缺前置打印「⏭ 跳过」并 exit 0**；断言失败 exit 1。

## 约定

- 命名 `<主题>.test.mjs`，主题写**被测行为**（如 `src-probe` / `upload-reply`）
- 路径一律经 `test/_helper.mjs` 推导（`pluginRoot` / `appRoot` / `miaoConfigDir` / `tmpDir` / `mod()`），**禁止裸相对字面量与盘符绝对路径**
- 临时产物只写 `test/.test-tmp/`（已 gitignore）
- 需要临时改真实文件的套件必须**可逆**（如 `gallery-index` 在默认图库建测试角色目录，`finally` 清理）
- 只走公开 API + `installFrameworkStubs()` 提供的框架全局桩（`logger` / `redis` / `cfg` / `segment` / `plugin`）
- **只测对外行为与契约**：不为测试给内部实现加导出（如节流/文案等内部函数不导出），不写只覆盖死代码的断言
- 必须有断言与退出码（只打印不判定的脚本不是回归）
- **夹具里的 `git commit` 必须显式加 `-c commit.gpgsign=false`**：宿主机（含 CI 以外的个人机器）可能全局开启 GPG 签名，非交互环境下会卡在 pinentry 导致提交失败，夹具随之失真

## 套件清单

| 套件 | 覆盖 | 前置 |
|------|------|------|
| `src-probe.test.mjs` | 图库源结构探测：tier / 平铺 / 危险平铺（含图非角色目录）/ 空仓库 / 后缀大小写 / **一层分组**（不依赖命名、工具与隐藏目录跳过、分组内分层、角色目录里放图不误判、标签用原始目录名）/ `resolveSourceDirs` 展开（第三方可展开、主仓库不可）/ `resolveRoleFilePath` 定位（tier 分层 / 平铺 / 分组子源 / 未命中返回 null） | 无 |
| `profile-src.test.mjs` | miao `profile.js` 读写：能力探测、模板复制生成、声明段替换保留注释与其他 export、往返一致、追加模式、幂等、边界拒绝；源列表构建：一层分组展开为多个子图库、主仓库不支持分组（记 skipped） | miao-plugin 配置模板 |
| `gallery-index.test.mjs` | 多源索引：源列表（含第三方一层分组展开为 `图库名·gs-character` 等，标签用原始目录名）、跨源读取、段位升序、`.bak`/非图片排除、按序号寻址、统计（夹具建在默认图库与临时分组目录，可逆清理）；角色目录范围：`resolveRoleDirectory` 只认源根内的真实路径（`..` / 越源相对路径 / 指向源外的目录链接 / 目录不存在 → 空串，平铺源不提供 super 层） | miao-plugin 配置模板 |
| `layout-guard.test.mjs` | 布局守卫：fresh 默认拦截但 `allowFresh` 放行、ready 放行（按当前环境状态分支断言；旧 junction 布局已不再识别） | miao-plugin 配置模板 |
| `layout-notice.test.mjs` | 启动布局提示：两个状态（fresh / srcPending）文案、24h 同状态节流与状态间独立、发送失败不记录（下次重试）、主人不可用不发送（只经 `notifyLayout` 公开入口） | 无 |
| `status-output.test.mjs` | 状态图数据安全（三种模式渲染数据不回显绝对路径、目录名只有 basename、表头统计与源数量一致、模式语义与空态）、第三方分组层级（子文件夹归父图库、父行合计等于子行之和、两位顺序号、图库源计数把子文件夹各算一个、git 夹具验证更新时间截到分钟）、`statSource` 规模口径（平铺跳过 `.git`、分层只算 normal/super、角色/图片计数、目录缺失归零） | 无 |
| `repo-branch.test.mjs` | 仓库默认分支探测：main / master / 自定义 / 空仓库 / 非仓库回退 | git 可执行文件 |
| `git-args.test.mjs` | Git 参数安全：分支名含 shell 元字符（`&`）或以 `-` 开头（`--upload-pack` 参数注入）一律拒绝、地址白名单（`-` 开头 / 空值拒绝且不启动 Git）、合法地址与多级分支不误伤、探测不可达地址回退 main、本地 HEAD 非法分支名回退 main | git 可执行文件 |
| `gallery-lock.test.mjs` | 操作锁：锁 id 归属（第三方统一、路径→主仓库）、二次获取被拒且不回显锁操作原文、release 后可再取、多锁整体获取与失败回滚、过期与损坏锁可接管、锁文件名消毒 | 无 |
| `gallery-update.test.mjs` | 第三方图库更新权限、命令解析、按名和批量更新。用本地 Git 远端核对三类图库版本一致、快进、本地领先、失联、占锁跳过和释放后的更新行为。分叉时核对屏蔽图库通知中的合并提交号及另两类图库的快进限制。覆盖全部关闭、仅启用屏蔽图库时的更新范围和通知数量，检查取锁失败、屏蔽与第三方图库拉取失败时的提示及日志 | Git（本地） |
| `preview-panel.test.mjs` | 预览数据层：虚拟面板构造（原神 90 / 星铁 80 与 promote 不越界、伪造圣遗物生效、默认武器可用、不生成 PlayerData 文件）、渲染数据组装（模板必需字段齐备、属性 Base/Plus、评分、立绘换成该序号图、星铁行迹 9 格、伤害计算与无规则时安全跳过）、立绘定位与路径转换（命中序号 / 不存在返回 null、同盘相对路径编码、跨盘 `file://`）、命令解析与占位骨架（`#`=原神 / `*`=星铁 / `#星铁`、`#原神` / 非法命令 null；已知角色不受前缀影响，未收录角色按前缀借胡桃 / 三月七骨架且名字头像换成目标角色）、失败分支（角色不存在 / 序号不存在明确提示）；夹具为默认图库临时角色目录，可逆清理 | miao-plugin 内部模块与面板模板 |
| `visualize-cmd.test.mjs` | 可视化 / 屏蔽列表的写法与路由：普通（`#xx面板图可视化`）、短写（`#可视化xx`）、屏蔽三种写法与 `#星铁` 前缀逐条断言命中哪条规则且捕获干净（屏蔽吃词的两个坑用正例钉住）、不接管列表命令；屏蔽页数据来源 `getBlockedAggregated` 能定位各源 `.bak`、屏蔽写入目录 `getBlockedDir` 的安全名（父目录名 / 分隔符 → 空串） | 无 |
| `alias-fallback.test.mjs` | 别名兜底（本地实现，Atlas 不可用 / 未命中时启用）：预设别名 / 精确 / 大小写 / 模糊 / 未知原样、对外入口（Atlas 与兜底同答案、空输入与路径式角色名返回空串）、`getAliasSource()` 摘要、cfg 覆盖预设与坏行跳过、第三方源内角色可经别名与模糊扫描命中且停用源不参与（cfg 与 `gallery_config.yaml` 都只在原本不存在时临时写夹具，测完删除） | 无（不依赖 Atlas） |
| `alias-atlas-priority.test.mjs` | Atlas 双向候选下的「已登记标准名优先」：给标准名配上别名后 Atlas 会返回对侧候选，标准名仍取自身目录、别名仍解析到标准名；Atlas 表重建（自定义 cfg 增删）后本地标准名判定随之失效（版本同步）。夹具为标准名 / 别名 / 热更新角色目录 + 临时 cfg，可逆清理 | 真实 Atlas-Plugin 且别名表非空；miao 自定义别名 cfg 不存在 |
| `command-prefix.test.mjs` | 星铁前缀就地放行：逐条断言列表 / 屏蔽列表 / 添加 / 删除 / 屏蔽 / 启用 / 重命名 / 可视化在 `#星铁…`（`*` 的归一形）下匹配且角色名捕获干净；非归一写法（`#原神…` / `#星穹铁道…` / `#崩铁…` / `#铁道…`）用负例钉住不误吃；`#替换` 保持原样不认前缀；预览规则与解析放行 `*` / `#星铁` / `#原神` | 无 |
| `replace-image.test.mjs` | 替换命令：同名覆盖后文件名/序号不变、PNG 源被转成目标扩展名格式（webp）、未带图片与序号无效的提示、同格式替换同样生效（图片走 data: URL，不联网） | 无 |
| `upload-reply.test.mjs` | 上传完成回复的 `@` 段：私聊不发 at（协议端不支持，正文也不带前导空格）、群聊 at 发送者并优先用群名片截断到 8 字、缺 sender / 空事件不抛错 | 无 |
| `third-party-path.test.mjs` | 第三方图库目录解析：旧相对名 / 正反斜杠绝对路径 / UNC / 空值；安装目标目录为非 Git 且非空时拒绝覆盖（含场景提示与目录未改动） | 无 |
| `unregistered-repo.test.mjs` | 未登记目录发现与补登记：Git 仓库 / 非 git 但结构可直读（含一层分组）/ 主仓库保留名 / 旧布局 `default` 目录 / 已登记 / 非图库 / 隐藏目录排除，`addThirdPartyRepo` 按绝对路径幂等且回写绝对路径、`autoRegisterUnregisteredRepos` 扫描后写配置并保留模板注释（夹具在临时目录与临时配置内） | 无 |
| `guoba-schema.test.mjs` | 锅巴 schema 可加载、thirdParty 不含退役字段、defSet 模板变量与 defaultValues 一致、配置写入保留模板注释且可往返解析、注释刷新幂等与自定义键跳过 | 无 |
| `smoke-imports.test.mjs` | 全部 apps / model / modules / components 可加载、导出非空、`getDefaultDir()` 路径语义、仓库级 `cron`/`autoRestart` 退役字段已清除、`buildSyncReport`/`restartHint` 文案统一且不含具体方式、命令模块复用统一文案来源、Git 调用一律 argv（无 `exec/execSync` 拼串）、第三方三类操作共用 `thirdPartyLockId`、更新失败必判 `result.ok` 且不记版本、主图库下载走分支探测、上传取号与写盘之间无 await、四个文件操作命令都取源级锁、预览改用本插件内渲染（不再改写消息、不依赖 fork 私有能力、只用相对路径 import miao）、版权行按 bot 根包名识别框架名且名称与版本号之间留空格 | 无 |

`gallery-update.test.mjs` 在屏蔽图库和本地远端分别修改同一张图片，触发合并冲突后断开远端再运行。两次都核对主人通知和手动更新回复、路径隐藏、后续图库检查，以及本地提交、合并状态和图片内容。

## e2e（公共 CI）

`test/e2e/*.e2e.mjs` 由 `AxiuCN/Yunzai-Plugin-CI` 的 reusable workflow 在**真实框架 + 真实 OneBot v11** 下执行；**`pnpm test` 不包含它们**（`test/run.mjs` 只扫 `test/` 根下的 `*.test.mjs`）。

- 文件前缀就是执行顺序：同一次运行只启动一次 bot，`00–05`（fresh 守卫）在 `10–19`（ready 夹具）之前，状态会继承；
- `_seed.mjs` 不带 `.e2e.mjs`，不会被当成场景；它幂等地把 `ci/fixtures` 铺成主仓库，再由 `#图库初始化` 让布局变 `ready`；
- 公共侧不提供本地一键跑，改动后靠 push 触发；失败时取 artifact 里的 `runner.log` / `bot.log` / `peer-frames.jsonl`；
- 断言口径：检查回复文案、消息段、合并转发动作，以及操作前后文件名和字节。渲染图不比像素、字体或颜色。

`13–19` 通过 `_panel.mjs` 在每个场景开始时重新铺设胡桃 1 号图。普通成员和主人使用 `ci/profile.mjs` 声明的合成身份，覆盖删除权限、私聊预览、损坏附件、版权重命名、序号保留和屏蔽恢复。损坏附件使用本地 data URL，验证下载成功但解码失败时原图仍在。修改夹具的场景在 `finally` 中恢复对应文件，屏蔽前要求合成角色的屏蔽目录为空。

`14` 检查私聊缺号提示中没有图片，并在收到提示后继续等待 3 秒，确认没有追加私聊回复。`18` 分别核对重复删除时的源仓库管理提示和预览缺号时的列表指引，避免把重复的删除回复当成预览结果。
