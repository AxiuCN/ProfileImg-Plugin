/**
 * 别名解析：Atlas 门面 v2 的规范名（`resolveCanonical`）
 *
 * 背景：v1 的别名表是**双向**的（只存对侧候选名、不记方向），消费者要自己判断哪个是标准名；
 * 本插件当时靠「本地别名表键值相等」绕，图库目录并存时容易把标准名改查到别名目录。
 * v2 起 `resolveCanonical(name, gameId, { type })` 直接给标准名（方向明确，查不到为 null），
 * 这里钉住四条行为：
 *   1. 方向正确：别名 → 标准名，标准名 → 自身
 *   2. `type: 'character'` 过滤掉武器 / 圣遗物条目
 *   3. 标准名有目录时取标准名；只有别名目录时回退（输入标准名 / 输入别名两种）
 *   4. 表重建（自定义 cfg 增删）后解析随之变化
 *
 * 前置：真实 Atlas-Plugin 且门面契约 ≥ v2、别名表非空，否则跳过；
 * miao 自定义别名 cfg 已存在时跳过（断言需要临时登记别名，不改用户文件）。
 */
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { mod, checker, installFrameworkStubs, skip, appRoot } from './_helper.mjs'

installFrameworkStubs()

const atlasApiFile = path.join(appRoot, 'plugins/Atlas-Plugin/modules/aliasApi.js')
const atlasLoaderFile = path.join(appRoot, 'plugins/Atlas-Plugin/model/AliasLoader.js')
if (!fs.existsSync(atlasApiFile)) skip('未安装 Atlas-Plugin')
const atlasApi = await import(pathToFileURL(atlasApiFile).href)

const apiVersion = Number(atlasApi.ALIAS_API_VERSION) || 1
if (apiVersion < 2) skip(`Atlas 门面契约 v${apiVersion}，没有 resolveCanonical（需要 ≥ v2）`)

let atlasKeys = 0
try {
  atlasKeys = atlasApi.getAliasStatus()?.keys || 0
} catch { /* 门面异常按不可用处理 */ }
if (atlasKeys === 0) skip('Atlas 别名表为空')

const cfgFile = path.join(process.cwd(), 'plugins/miao-plugin/config/alias_gs.cfg')
if (fs.existsSync(cfgFile)) skip('miao 自定义别名 cfg 已存在，跳过（不写用户文件）')

const { resolveRoleName, buildAliasMap, getAliasSource } = await import(mod('modules/alias.js'))
const { MIAO_PROFILE_LINK } = await import(mod('components/constants.js'))
const { reloadAliasMap } = await import(pathToFileURL(atlasLoaderFile).href)

const { check, finish } = checker()

// 断言前提：本次确实走 Atlas 路径，否则测的是兜底，结论不成立
const source = getAliasSource()
check('别名来源为 Atlas（否则本套件无意义）', source.kind === 'atlas', JSON.stringify(source))
buildAliasMap() // 与 index.js 启动一致：本地表仅作降级兜底

// 夹具：标准名 胡桃、别名 堂主、热更新用的 琴，都建在默认图库下
const typeDir = path.join(MIAO_PROFILE_LINK, 'normal-character')
const FIXTURE_ROLES = ['胡桃', '堂主', '琴']
const createdDirs = []
for (const role of FIXTURE_ROLES) {
  const dir = path.join(typeDir, role)
  if (fs.existsSync(dir)) continue
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, `${role}_10001_甲_乙.webp`), 'x')
  createdDirs.push(dir)
}
const hutaoDir = path.join(typeDir, '胡桃')

try {
  try {
    // 登记「胡桃：堂主」：Atlas 的表随之变成双向
    fs.writeFileSync(cfgFile, '胡桃：堂主\n', 'utf8')
    reloadAliasMap()

    // ---- 1. 方向：canonical 明确指向标准名 ----
    const canonicalHutao = atlasApi.resolveCanonical('胡桃', 'gi', { type: 'character' })
    const canonicalTangzhu = atlasApi.resolveCanonical('堂主', 'gi', { type: 'character' })
    check('标准名查自己 → 自身', canonicalHutao.canonical === '胡桃', JSON.stringify(canonicalHutao))
    check('别名查规范名 → 标准名', canonicalTangzhu.canonical === '胡桃', JSON.stringify(canonicalTangzhu))

    // ---- 2. type 过滤：武器条目在 character 过滤下不给 canonical ----
    const weaponRaw = atlasApi.resolveCanonical('护摩之杖', 'gi')
    if (weaponRaw.type === 'weapon') {
      const weaponChar = atlasApi.resolveCanonical('护摩之杖', 'gi', { type: 'character' })
      check('武器名在 type=character 过滤下不返回规范名', weaponChar.canonical === null,
        JSON.stringify({ raw: weaponRaw.canonical, char: weaponChar.canonical }))
    } else {
      console.log('  ⤵ 略过：Atlas 表里没有「护摩之杖」武器条目，跳过 type 过滤断言')
    }

    // ---- 3. 标准名有目录时取标准名，别名仍解析到标准名 ----
    check('标准名保持自身目录（胡桃 与 堂主 并存时仍取胡桃）',
      resolveRoleName('胡桃', 'gs') === '胡桃', resolveRoleName('胡桃', 'gs'))
    check('别名仍解析到标准名（堂主 → 胡桃）',
      resolveRoleName('堂主', 'gs') === '胡桃', resolveRoleName('堂主', 'gs'))

    // ---- 4. 只有别名目录时的回退（历史图库可能只留了别名目录）----
    fs.rmSync(hutaoDir, { recursive: true, force: true })
    check('只剩别名目录：输入标准名回退到别名目录',
      resolveRoleName('胡桃', 'gs') === '堂主', resolveRoleName('胡桃', 'gs'))
    check('只剩别名目录：输入别名仍返回别名本身',
      resolveRoleName('堂主', 'gs') === '堂主', resolveRoleName('堂主', 'gs'))
    // 恢复标准名目录
    fs.mkdirSync(hutaoDir, { recursive: true })
    fs.writeFileSync(path.join(hutaoDir, '胡桃_10001_甲_乙.webp'), 'x')
    check('标准名目录恢复后重新取标准名',
      resolveRoleName('胡桃', 'gs') === '胡桃', resolveRoleName('胡桃', 'gs'))

    // ---- 5. 表重建后解析跟着变 ----
    fs.writeFileSync(cfgFile, '琴：胡桃\n', 'utf8')
    reloadAliasMap()
    check('表重建后标准名改判到 cfg 指定的角色（胡桃 → 琴）',
      resolveRoleName('胡桃', 'gs') === '琴', resolveRoleName('胡桃', 'gs'))
  } finally {
    fs.rmSync(cfgFile, { force: true })
    reloadAliasMap()
  }
  check('删除 cfg 后标准名恢复（胡桃）', resolveRoleName('胡桃', 'gs') === '胡桃', resolveRoleName('胡桃', 'gs'))
} finally {
  for (const dir of createdDirs.reverse()) fs.rmSync(dir, { recursive: true, force: true })
  fs.rmSync(cfgFile, { force: true })
  // 逆序清理创建出的空目录链（只删空目录）
  for (const d of [typeDir, MIAO_PROFILE_LINK]) {
    try {
      if (fs.existsSync(d) && fs.readdirSync(d).length === 0) fs.rmdirSync(d)
    } catch { /* 非空则保留 */ }
  }
}

finish()