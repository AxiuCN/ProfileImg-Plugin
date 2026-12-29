import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { appRoot, checker, ensureTmpDir, installFrameworkStubs, logs, pluginRoot, skip } from './_helper.mjs'

installFrameworkStubs()
try {
  execFileSync('git', ['--version'], { stdio: 'ignore' })
} catch {
  skip('未找到 git 可执行文件')
}

const { check, finish } = checker()
const root = fs.mkdtempSync(path.join(ensureTmpDir(), 'gallery-update-'))
try {
  // 插件按 cwd 定位图库与 miao 配置，导入前切换到临时 bot 根。
  process.chdir(root)
  // 锁目录跟随 git.js 的位置。只在副本中占锁和制造目录故障，避免碰到运行中的仓库锁。
  const sandbox = path.join(root, 'plugins/ProfileImg-Plugin')
  for (const part of ['apps/update.js', 'components', 'model']) {
    fs.cpSync(path.join(pluginRoot, part), path.join(sandbox, part), { recursive: true })
  }
  const mod = file => pathToFileURL(path.join(sandbox, file)).href
  const { Update } = await import(mod('apps/update.js'))
  const app = new Update()
  const rule = app.rule.find(item => item.fnc === 'updateThirdParty')
  const reg = new RegExp(rule.reg)
  check('仅主人能更新', rule.permission === 'master')
  check('省略图库名', reg.test('#更新第三方图库'))
  check('指定图库名', reg.exec('#更新第三方图库  测试库')?.[1] === '测试库')
  check('名称前必须有空格', !reg.test('#更新第三方图库测试库'))
  check('不把字母 s 当成空格', !reg.test('#更新第三方图库s测试库'))

  const config = path.join(root, 'plugins/ProfileImg-Plugin/config')
  const miaoConfig = path.join(root, 'plugins/miao-plugin/config')
  fs.mkdirSync(miaoConfig, { recursive: true })
  fs.writeFileSync(path.join(miaoConfig, 'profile_default.js'), "export const profileImgSrc = ['profile']\n")
  const remoteUrl = path.join(root, 'fake-token@missing-remote')
  const thirdParty = ['缺目录', '空目录', '断开'].map(name => ({ name, dir: path.join(root, name), remoteUrl }))
  fs.mkdirSync(config, { recursive: true })
  fs.writeFileSync(path.join(config, 'gallery_config.yaml'), JSON.stringify({ thirdParty }))
  fs.mkdirSync(thirdParty[1].dir)
  const repo = thirdParty[2].dir
  // 固定本地 Git 错误文案，避免系统语言影响错误类别断言。
  process.env.LANGUAGE = 'C'
  process.env.GIT_ALLOW_PROTOCOL = 'file'
  // 屏蔽图库分叉时让 pull 生成合并提交，不依赖宿主机的身份、签名或拉取偏好。
  process.env.GIT_MERGE_AUTOEDIT = 'no'
  process.env.GIT_CONFIG_GLOBAL = path.join(root, 'gitconfig')
  fs.writeFileSync(process.env.GIT_CONFIG_GLOBAL, [
    '[user]', 'name = CI', 'email = ci@example.org',
    '[commit]', 'gpgsign = false',
    '[pull]', 'rebase = false', 'ff = true'
  ].join('\n'))
  // 临时 bot 根嵌在插件的测试目录里，Windows 下 Git 的内部路径可能超过 260 字符。
  if (process.platform === 'win32') {
    process.env.GIT_CONFIG_PARAMETERS = `${process.env.GIT_CONFIG_PARAMETERS || ''} 'core.longpaths=true'`.trim()
  }
  execFileSync('git', ['init', '-q', '-b', 'main', repo])
  execFileSync('git', ['-C', repo, 'remote', 'add', 'origin', remoteUrl])

  async function update (name = '') {
    const replies = []
    logs.length = 0
    await app[rule.fnc]({ msg: ('#更新第三方图库 ' + name).trim(), group_id: 1, reply: m => replies.push(m) })
    const text = replies.join('\n')
    const log = logs.flat().join('\n')
    check(`${name || '批量'}：回复和日志不含本地路径或远端凭据`, !/gallery-update-|fake-token/.test(text + log))
    return { text, log }
  }

  const missing = await update('缺目录')
  check('按名更新只提示目标目录缺失', missing.text.includes('图库「缺目录」：仓库目录不存在') && !missing.text.includes('图库「空目录」'))
  const failed = await update('断开')
  check('按名拉取失败记录图库、拉取步骤和失败类别', /图库「断开」.*git pull.*远程仓库不可用/.test(failed.log))
  const batch = await update()
  check('批量更新区分目录缺失和未初始化', batch.text.includes('图库「缺目录」：仓库目录不存在') && batch.text.includes('图库「空目录」：仓库未初始化 Git'))
  check('拉取失败群内只提示重试', batch.text.includes('图库「断开」：更新失败，请稍后重试') && !/fatal:|git pull/i.test(batch.text))
  check('批量拉取失败也有安全诊断', batch.log === failed.log)

  // 三类图库都来自同一个本地远端。先验证版本一致，再断开远端，保留上次的跟踪分支。
  const { DEFAULT_REPO_DIR, BLOCKED_REPO_DIR } = await import(mod('components/constants.js'))
  const origin = path.join(root, 'origin')
  const role = path.join(origin, 'normal-character', '胡桃')
  fs.mkdirSync(role, { recursive: true })
  fs.writeFileSync(path.join(role, '1.png'), '')
  execFileSync('git', ['init', '-q', '-b', 'main', origin])
  execFileSync('git', ['-C', origin, 'add', '.'])
  const commit = (message, dir = origin) => execFileSync('git', ['-C', dir, '-c', 'commit.gpgsign=false', 'commit', '-qm', message])
  commit('seed')
  const extra = { name: '外部', dir: path.join(root, 'extra'), remoteUrl: origin }
  fs.writeFileSync(path.join(config, 'gallery_config.yaml'), JSON.stringify({ thirdParty: [extra] }))
  for (const dir of [DEFAULT_REPO_DIR, BLOCKED_REPO_DIR, extra.dir]) {
    execFileSync('git', ['clone', '-q', origin, dir])
  }
  const notices = []
  globalThis.Bot = { masterQQ: [1], pickFriend: () => ({ sendMsg: m => notices.push(m) }) }
  const { syncProfileImgSrc } = await import(mod('model/profileSrc.js'))
  syncProfileImgSrc()
  await app._autoUpdateAll()
  check('三类图库均可访问且版本一致时报告检查数量', notices.pop()?.endsWith('本次检查的 3 个图库已是最新'))

  const replies = []
  const group = { group_id: 1, reply: m => replies.push(m) }
  await app.updateBlocked(group)
  check('屏蔽图库正常拉取时保留版本提示', replies.at(-1)?.endsWith('屏蔽图库更新\n已是最新'))

  const { acquireLock, acquireLocks, getLocalSha } = await import(mod('model/git.js'))
  const { thirdPartyLockId } = await import(mod('model/galleryConfig.js'))
  const labels = ['主图库仓库0', '屏蔽图库', '第三方「外部」']
  const dirs = [DEFAULT_REPO_DIR, BLOCKED_REPO_DIR, extra.dir]
  const old = getLocalSha(origin)
  fs.writeFileSync(path.join(role, '2.png'), 'new')
  execFileSync('git', ['-C', origin, 'add', '.'])
  commit('second')
  const latest = getLocalSha(origin)
  const held = acquireLocks(['0', 'blocked', thirdPartyLockId(extra)].map(id => ({ id, operation: remoteUrl })))
  if (!held.ok) throw new Error(held.msg)
  try {
    await app._autoUpdateAll()
    const busy = notices.pop() || ''
    for (const label of labels) {
      check(`${label}：通知本次因占用跳过`, busy.includes(`${label}：本次跳过，图库正在被其他操作占用`))
    }
    check('被占用时不误报最新或回显锁文件内容', !/已是最新|fake-token/.test(busy))
    check('已占用的仓库未被修改', old && old !== latest && dirs.every(dir => getLocalSha(dir) === old))
  } finally {
    held.release()
  }
  const main = acquireLock('0', '维护')
  if (!main.ok) throw new Error(main.msg)
  try {
    await app._autoUpdateAll()
    check('主库被占用时仍继续更新其余图库', getLocalSha(DEFAULT_REPO_DIR) === old &&
      getLocalSha(BLOCKED_REPO_DIR) === latest && getLocalSha(extra.dir) === latest)
  } finally {
    main.release()
  }
  await app._autoUpdateAll()
  check('释放后均能拉取新版本', dirs.every(dir => getLocalSha(dir) === latest))

  // 远端继续前进，关闭更新的图库应保持原版本，且不计入「已是最新」。
  fs.writeFileSync(path.join(role, '3.png'), 'third')
  execFileSync('git', ['-C', origin, 'add', '.'])
  commit('third')
  const configFile = path.join(config, 'config.yaml')
  const gallery = { repos: [{ id: 0, autoUpdate: false }], blocked: { enabled: false }, thirdPartyUpdate: { enabled: false } }
  fs.writeFileSync(configFile, JSON.stringify({ gallery }))
  await app._autoUpdateAll()
  check('未启用任何图库时不误报最新', notices.pop()?.endsWith('本次没有启用自动更新的图库') &&
    dirs.every(dir => getLocalSha(dir) === latest))
  gallery.blocked.enabled = true
  fs.writeFileSync(configFile, JSON.stringify({ gallery }))
  await app._autoUpdateAll()
  check('仅启用屏蔽图库时能更新该库', notices.pop()?.includes('屏蔽图库：更新成功') &&
    getLocalSha(BLOCKED_REPO_DIR) === getLocalSha(origin))
  await app._autoUpdateAll()
  check('仅屏蔽图库追平时只报告本次检查的一个图库', notices.pop()?.endsWith('本次检查的 1 个图库已是最新') &&
    getLocalSha(DEFAULT_REPO_DIR) === latest && getLocalSha(extra.dir) === latest)
  fs.unlinkSync(configFile)

  await app._autoUpdateAll()
  const fastForward = notices.pop() || ''
  const third = getLocalSha(origin)
  check('主图库和第三方图库快进时报告实际版本', [0, 2].every(i =>
    getLocalSha(dirs[i]) === third && fastForward.includes(`${labels[i]}：更新成功（${latest} -> ${third}）`)))

  // 三个克隆分别领先远端一个提交。拉取成功时本地版本仍可能保持原样。
  for (const dir of dirs) {
    fs.writeFileSync(path.join(dir, 'local.txt'), 'local')
    execFileSync('git', ['-C', dir, 'add', 'local.txt'])
    commit('local', dir)
  }
  const ahead = dirs.map(getLocalSha)
  await app._autoUpdateAll()
  const unchanged = notices.pop() || ''
  for (const [i, label] of labels.entries()) {
    check(`${label}：本地领先时保留提交且不报告版本变化`, ahead[i] && ahead[i] !== third &&
      getLocalSha(dirs[i]) === ahead[i] && unchanged.split('\n').includes(`${label}：本地版本未变化`))
  }

  fs.writeFileSync(path.join(role, '4.png'), 'fourth')
  execFileSync('git', ['-C', origin, 'add', '.'])
  commit('fourth')
  await app._autoUpdateAll()
  const diverged = notices.pop() || ''
  const merged = getLocalSha(BLOCKED_REPO_DIR)
  check('屏蔽图库分叉后报告本地合并提交', merged && merged !== ahead[1] && merged !== getLocalSha(origin) &&
    diverged.includes(`屏蔽图库：更新成功（${ahead[1]} -> ${merged}）`))
  check('主图库和第三方图库分叉时仍拒绝非快进更新', [0, 2].every(i =>
    getLocalSha(dirs[i]) === ahead[i] && diverged.includes(`${labels[i]}：更新失败，请稍后重试`)))

  const lockDir = path.join(sandbox, 'data/git-locks')
  fs.rmdirSync(lockDir)
  fs.writeFileSync(lockDir, '占用目录位置')
  await app.updateBlocked(group)
  check('锁文件创建失败时群内不显示本机路径', replies.at(-1) === '[面板图图库管理器] 无法获取图库操作锁，请稍后重试')
  await app._autoUpdateAll()
  const unavailable = notices.pop() || ''
  check('锁异常逐项通知且不回显错误原文', labels.every(label => unavailable.includes(label)) &&
    unavailable.includes('无法获取图库操作锁') && !/已是最新|gallery-update-|git-locks/.test(unavailable))
  fs.unlinkSync(lockDir)
  const dataDir = path.dirname(lockDir)
  fs.renameSync(dataDir, dataDir + '-backup')
  fs.writeFileSync(dataDir, '阻止创建锁目录')
  const error = acquireLock('blocked', '测试')
  check('锁目录无法创建时返回安全提示', !error.ok && error.msg === '无法获取图库操作锁，请稍后重试')
  fs.unlinkSync(dataDir)
  fs.renameSync(dataDir + '-backup', dataDir)

  fs.renameSync(origin, remoteUrl)
  logs.length = 0
  await app.updateBlocked(group)
  check('屏蔽图库拉取失败只提示重试', replies.at(-1) === '[面板图图库管理器] 屏蔽图库更新失败，请稍后重试')
  check('屏蔽图库拉取失败记录错误类别', /屏蔽图库.*git pull.*远程仓库不可用/.test(logs.flat().join('\n')))
  await app._autoUpdateAll()
  const notice = notices.pop() || ''
  for (const label of labels) {
    check(`${label}：无法获取远端版本时明确提示`, notice.includes(`${label}：检查远程版本失败`))
  }
  check('自动检查失败不能误报已是最新', !notice.includes('已是最新'))
  check('通知、群回复与日志不回显 Git 原文或路径', !/gallery-update-|fatal:|Command failed/i.test([notice, ...replies, ...logs.flat()].join('\n')))

  // 双方分别提交同一张二进制图片，让自动拉取在真实的合并中产生冲突。
  fs.renameSync(remoteUrl, origin)
  const blockedGit = (...args) => execFileSync('git', ['-C', BLOCKED_REPO_DIR, ...args], { encoding: 'utf8' }).trim()
  blockedGit('config', 'pull.rebase', 'false')
  blockedGit('config', 'pull.ff', 'true')
  blockedGit('config', 'user.name', 'CI')
  blockedGit('config', 'user.email', 'ci@example.org')
  const image = path.join(BLOCKED_REPO_DIR, 'normal-character', '胡桃', '1.png')
  const localImage = Buffer.from([0, 42])
  fs.writeFileSync(image, localImage)
  blockedGit('-c', 'commit.gpgsign=false', 'commit', '-qam', 'local image')
  const local = getLocalSha(BLOCKED_REPO_DIR)
  fs.writeFileSync(path.join(role, '1.png'), Buffer.from([0, 99]))
  execFileSync('git', ['-C', origin, 'add', '.'])
  commit('remote image')
  const remote = getLocalSha(origin)

  logs.length = 0
  const conflict = msg => /屏蔽图库.*冲突.*手动/.test(msg) && !/稍后重试|已是最新|更新成功/.test(msg)
  for (const attempt of ['首次', '再次']) {
    replies.length = 0
    await app._autoUpdateAll()
    const summary = notices.pop() || ''
    check(attempt + '自动更新提示手动处理屏蔽图库冲突', conflict(summary.split('\n').find(line => line.startsWith('屏蔽图库：'))))
    check(attempt + '自动更新仍检查第三方图库', summary.includes('第三方「外部」'))
    await app.updateBlocked(group)
    check(attempt + '手动更新也提示冲突', conflict(replies.at(-1)))
    check(attempt + '更新保留合并现场和本地图片', getLocalSha(BLOCKED_REPO_DIR) === local &&
      blockedGit('rev-parse', '--short', 'MERGE_HEAD') === remote &&
      blockedGit('ls-files', '--unmerged').includes('1.png') && fs.readFileSync(image).equals(localImage))
    check(attempt + '冲突通知、回复和日志不回显路径', !/gallery-update-|1\.png|fake-token|fatal:|Command failed/i.test(
      [summary, ...replies, ...logs.flat()].join('\n')))
    if (attempt === '首次') fs.renameSync(origin, remoteUrl)
  }
} finally {
  delete globalThis.Bot
  process.chdir(appRoot)
  fs.rmSync(root, { recursive: true, force: true })
}
finish()
