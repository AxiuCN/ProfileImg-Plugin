import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { appRoot, checker, ensureTmpDir, installFrameworkStubs, logs, mod, skip } from './_helper.mjs'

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
} finally {
  process.chdir(appRoot)
  fs.rmSync(root, { recursive: true, force: true })
}
finish()
