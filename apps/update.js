import { gitExecAsync, getRemoteShaAsync, getLocalSha, fastForwardPullAsync, forceResetAsync, acquireLock, getRepoBranch } from '../model/git.js'
import { checkRepo, checkBlockedGallery } from '../model/gallery.js'
import { notifyMaster, restartHint, buildSyncReport } from '../components/notify.js'
import { getPluginConfig } from '../components/config.js'
import { BLOCKED_REPO_DIR, getRepoDir, getRepoConfig } from '../components/constants.js'
import { getActiveRepoIds } from '../model/mapJson.js'
import { setRepoVersion } from '../model/repoVersions.js'
import { getThirdPartyRepos, thirdPartyLockId } from '../model/galleryConfig.js'
import { syncProfileImgSrc } from '../model/profileSrc.js'
import { guardLayout } from '../model/layoutGuard.js'

const BLOCKED_CONFLICT = '屏蔽图库：存在未解决的 Git 冲突，请在本地手动处理后再更新'

// 只看索引中的未合并条目，避免依赖 Git 的报错语言或回显冲突路径。
async function hasBlockedConflict () {
  const result = await gitExecAsync(BLOCKED_REPO_DIR, ['ls-files', '--unmerged'], 10000)
  return result.ok && !!result.stdout
}

// Git 的原始输出可能包含带凭据的地址、命令和本地路径，日志只使用固定类别。
function logPullFailure (label, message = '') {
  let reason = 'Git 执行失败'
  if (/authentication failed|permission denied|access denied|认证失败|权限被拒绝/i.test(message)) reason = '认证或权限错误'
  else if (/could not resolve host|failed to connect|timed out|无法连接/i.test(message)) reason = '网络连接失败'
  else if (/not possible to fast-forward|无法快进/i.test(message)) reason = '无法快进合并'
  else if (/couldn't find remote ref|找不到远程引用/i.test(message)) reason = '远程分支不存在'
  else if (/does not appear to be a git repository|could not read from remote repository|repository .*not found|无法读取远程仓库/i.test(message)) reason = '远程仓库不可用'
  logger.warn(`[ProfileImg-Plugin] ${label} git pull 失败：${reason}`)
}

// 本地领先时拉取可能不移动 HEAD，屏蔽图库合并后也可能产生新的本地提交。
function describePull (before, after) {
  if (!before || !after) return '无法确认本地版本变化'
  if (before === after) return '本地版本未变化'
  return `更新成功（${before} -> ${after}）`
}

/**
 * 多仓库图库更新（手动 + cron 自动，全程异步不阻塞 Bot）
 *
 * 多图库源布局：各图库仓库（主仓库 / 第三方仓库）由 miao 通过 profileImgSrc 直接读取，
 * 更新只做 git pull，不再复制到主仓库、不再维护 junction；
 * 每次更新完成后重新注册图库源（仓库数量 / 结构变化时需重启 Yunzai 生效）。
 */
export class Update extends plugin {
  constructor() {
    super({
      name: '[面板图图库管理器]更新',
      dsc: '管理面板图图库的更新',
      event: 'message',
      priority: 5,
      rule: [
        { reg: '^#主图库更新$', fnc: 'updateMain', permission: 'master' },
        { reg: '^#主图库强制更新$', fnc: 'forceUpdateMain', permission: 'master' },
        { reg: '^#屏蔽图库更新$', fnc: 'updateBlocked', permission: 'master' },
        { reg: '^#屏蔽图库强制更新$', fnc: 'forceUpdateBlocked', permission: 'master' },
        { reg: /^#更新第三方图库(?:\s+(.+))?$/, fnc: 'updateThirdParty', permission: 'master' }
      ]
    })
    this._registerCronTasks()
  }

  _getActiveRepos() {
    return getActiveRepoIds().map(id => getRepoConfig(id))
  }

  /** 更新后记录仓库版本（图库源由 syncProfileImgSrc 统一注册） */
  _recordRepoVersion(repoId) {
    const sha = getLocalSha(getRepoDir(repoId))
    if (sha) setRepoVersion(repoId, sha)
  }

  /** 压缩错误文本用于回复（exec 的错误信息含完整命令与多行输出） */
  _shortMsg(msg) {
    const s = String(msg || '未知错误').replace(/\s+/g, ' ').trim()
    return s.length > 120 ? s.slice(0, 120) + '…' : s
  }

  _registerCronTasks() {
    const config = getPluginConfig()
    const autoCfg = config?.gallery?.autoUpdate || {}
    // 所有图库统一一个 cron，按主图库 → 屏蔽图库 → 第三方图库 → 图库源同步顺序执行
    if (autoCfg.enabled !== false && autoCfg.cron) {
      this.task = [{
        name: '图库自动更新',
        cron: autoCfg.cron,
        fnc: () => this._autoUpdateAll(),
        log: false
      }]
    }
  }

  /**
   * 统一自动更新链（异步，有锁保护）
   * 按主图库 → 屏蔽图库 → 第三方图库 → 图库源同步顺序执行，
   * 每个步骤独立 try/catch，单个失败不中断后续，末尾统一汇总通知。
   */
  async _autoUpdateAll() {
    const cfg = getPluginConfig()?.gallery || {}
    const lines = []
    let checked = 0

    // ① 主图库（逐仓库）
    for (const repo of this._getActiveRepos()) {
      if (repo.autoUpdate === false) continue
      const repoDir = getRepoDir(repo.id)
      const check = checkRepo(repoDir)
      if (!check.ok) { lines.push(`主图库仓库${repo.id}：${check.msg}`); continue }

      const lock = acquireLock(String(repo.id), '自动更新', 'update')
      if (!lock.ok) {
        lines.push(`主图库仓库${repo.id}：本次跳过，${lock.msg}`)
        continue
      }
      try {
        const branch = getRepoBranch(repoDir)
        const remoteSha = await getRemoteShaAsync(repoDir, branch)
        if (!remoteSha) {
          lines.push(`主图库仓库${repo.id}：检查远程版本失败，请稍后重试`)
          continue
        }
        const localSha = getLocalSha(repoDir)
        checked++
        if (remoteSha === localSha) continue
        const result = await fastForwardPullAsync(repoDir, branch)
        if (!result.ok) {
          lines.push(`主图库仓库${repo.id}：更新失败，请稍后重试`)
          continue
        }
        this._recordRepoVersion(repo.id)
        lines.push(`主图库仓库${repo.id}：${describePull(result.before, result.after)}`)
      } catch (err) {
        lines.push(`主图库仓库${repo.id}：更新失败，请稍后重试`)
      } finally {
        lock.release()
      }
    }

    // ② 屏蔽图库
    if (cfg.blocked?.enabled !== false) {
      const check = checkBlockedGallery()
      if (check.ok) {
        const lock = acquireLock('blocked', '自动更新', 'update')
        if (lock.ok) {
          try {
            const blockedBranch = getRepoBranch(BLOCKED_REPO_DIR)
            const conflicted = await hasBlockedConflict()
            const remoteSha = conflicted ? null : await getRemoteShaAsync(BLOCKED_REPO_DIR, blockedBranch)
            if (conflicted) {
              lines.push(BLOCKED_CONFLICT)
            } else if (!remoteSha) {
              lines.push('屏蔽图库：检查远程版本失败，请稍后重试')
            } else {
              const localSha = getLocalSha(BLOCKED_REPO_DIR)
              checked++
              if (remoteSha !== localSha) {
                const r = await gitExecAsync(BLOCKED_REPO_DIR, ['pull', 'origin', blockedBranch, '--allow-unrelated-histories'], 60000)
                if (r.ok) {
                  lines.push(`屏蔽图库：${describePull(localSha, getLocalSha(BLOCKED_REPO_DIR))}`)
                } else {
                  lines.push(await hasBlockedConflict() ? BLOCKED_CONFLICT : '屏蔽图库：更新失败，请稍后重试')
                }
              }
            }
          } catch (err) {
            lines.push(`屏蔽图库：更新失败，请稍后重试`)
          } finally {
            lock.release()
          }
        } else {
          lines.push(`屏蔽图库：本次跳过，${lock.msg}`)
        }
      } else {
        lines.push(`屏蔽图库：${check.msg}`)
      }
    }

    // ③ 第三方图库（逐个，仅 git pull；未配置远程地址的本地只读源跳过）
    if (cfg.thirdPartyUpdate?.enabled !== false) {
      const tps = getThirdPartyRepos().filter(tp => tp.enabled)
      for (const tp of tps) {
        if (!tp.remoteUrl) {
          lines.push(`第三方「${tp.name}」：本地只读源（未配置远程地址），跳过更新`)
          continue
        }
        const check = checkRepo(tp.dir)
        if (!check.ok) { lines.push(`第三方「${tp.name}」：${check.msg}`); continue }

        const lock = acquireLock(thirdPartyLockId(tp), '第三方图库自动更新', 'update')
        if (!lock.ok) {
          lines.push(`第三方「${tp.name}」：本次跳过，${lock.msg}`)
          continue
        }
        try {
          const branch = getRepoBranch(tp.dir)
          const remoteSha = await getRemoteShaAsync(tp.dir, branch)
          if (!remoteSha) {
            lines.push(`第三方「${tp.name}」：检查远程版本失败，请稍后重试`)
            continue
          }
          const localSha = getLocalSha(tp.dir)
          checked++
          if (remoteSha === localSha) continue
          const result = await fastForwardPullAsync(tp.dir, branch)
          if (!result.ok) {
            logPullFailure(`第三方图库「${tp.name}」`, result.msg)
            lines.push(`第三方「${tp.name}」：更新失败，请稍后重试`)
            continue
          }
          lines.push(`第三方「${tp.name}」：${describePull(result.before, result.after)}`)
        } catch (err) {
          logPullFailure(`第三方图库「${tp.name}」`, err?.message)
          lines.push(`第三方「${tp.name}」：更新失败，请稍后重试`)
        } finally {
          lock.release()
        }
      }
    }

    // ④ 图库源同步（仓库数量 / 目录结构变化时写入 miao profileImgSrc）
    try {
      const synced = syncProfileImgSrc()
      if (!synced.ok) {
        lines.push(`图库源同步：失败，请稍后重试`)
      } else {
        if (synced.changed) {
          lines.push('图库源同步：已更新')
          lines.push(restartHint().trim())
        }
        if (synced.skipped.length) {
          lines.push(`图库源同步：${synced.skipped.length} 个仓库无法直读（` +
            synced.skipped.map(s => `${s.label}（${s.reason}）`).join('；') + '）')
        }
      }
    } catch (err) {
      lines.push(`图库源同步：失败，请稍后重试`)
    }

    if (!lines.length) {
      lines.push(checked ? `本次检查的 ${checked} 个图库已是最新` : '本次没有启用自动更新的图库')
    }
    notifyMaster(`[面板图图库管理器] 自动更新完成\n${lines.join('\n')}`)
  }

  // ========== 手动更新命令（全异步） ==========

  /** #更新第三方图库 [图库名] — pull 第三方仓库（可指定单个），不复制图片 */
  async updateThirdParty(e) {
    if (!(await guardLayout(e, { allowFresh: true }))) return true

    const match = e.msg.match(/^#更新第三方图库(?:\s+(.+))?$/)
    const arg = match?.[1]?.trim() || ''

    let tps = getThirdPartyRepos().filter(tp => tp.enabled)
    if (arg) {
      tps = tps.filter(tp => tp.name === arg)
      if (tps.length === 0) {
        return e.reply(`[面板图图库管理器] 未找到启用的第三方图库「${arg}」`)
      }
    }
    if (tps.length === 0) {
      return e.reply('[面板图图库管理器] 未配置启用的第三方图库')
    }

    e.reply(`[面板图图库管理器] 开始更新 ${arg ? `第三方图库「${arg}」` : `${tps.length} 个第三方图库`}...`)
    const results = []

    for (const tp of tps) {
      if (!tp.remoteUrl) {
        results.push(`图库「${tp.name}」：本地只读源（未配置远程地址），跳过更新`)
        continue
      }
      const check = checkRepo(tp.dir)
      if (!check.ok) {
        results.push(`图库「${tp.name}」：${check.msg}`)
        continue
      }

      const lock = acquireLock(thirdPartyLockId(tp), '更新第三方图库', 'update')
      if (!lock.ok) {
        results.push(`图库「${tp.name}」：${lock.msg}`)
        continue
      }

      try {
        const result = await fastForwardPullAsync(tp.dir, getRepoBranch(tp.dir))
        if (!result.ok) logPullFailure(`第三方图库「${tp.name}」`, result.msg)
        results.push(`图库「${tp.name}」：${result.ok ? result.msg : '更新失败，请稍后重试'}`)
      } catch (err) {
        logPullFailure(`第三方图库「${tp.name}」`, err?.message)
        results.push(`图库「${tp.name}」：更新失败，请稍后重试`)
      } finally {
        lock.release()
      }
    }
    return e.reply('[面板图图库管理器] 第三方图库更新\n' + results.join('\n') + buildSyncReport(syncProfileImgSrc()))
  }

  async updateMain(e) {
    if (!(await guardLayout(e, { allowFresh: true }))) return true

    const repos = this._getActiveRepos()
    const total = repos.length
    e.reply(`[面板图图库管理器] 开始更新主图库（${total} 个仓库）...`)

    const results = []
    let completed = 0
    for (const repo of repos) {
      const repoDir = getRepoDir(repo.id)
      const check = checkRepo(repoDir)
      if (!check.ok) { results.push(`仓库${repo.id}：${check.msg}`); completed++; continue }

      const lock = acquireLock(String(repo.id), '更新主图库', 'update')
      if (!lock.ok) {
        completed++
        results.push(`仓库${repo.id}(${repo.name || '默认'})：${lock.msg}`)
        if (total > 1) {
          e.reply(`[面板图图库管理器] 更新进度：${completed}/${total}\n仓库${repo.id}(${repo.name || '默认'})：${lock.msg}`)
        }
        continue
      }

      try {
        const result = await fastForwardPullAsync(repoDir, getRepoBranch(repoDir))
        if (result.ok) this._recordRepoVersion(repo.id)
        completed++
        const line = result.ok ? result.msg : `更新失败，请稍后重试`
        results.push(`仓库${repo.id}(${repo.name || '默认'})：${line}`)
        if (total > 1) {
          e.reply(`[面板图图库管理器] 更新进度：${completed}/${total}\n仓库${repo.id}(${repo.name || '默认'})：${line}`)
        }
      } finally {
        lock.release()
      }
    }
    return e.reply('[面板图图库管理器] 主图库更新\n' + results.join('\n') + buildSyncReport(syncProfileImgSrc()))
  }

  async forceUpdateMain(e) {
    if (!(await guardLayout(e, { allowFresh: true }))) return true

    const repos = this._getActiveRepos()
    const total = repos.length
    e.reply(`[面板图图库管理器] 开始强制更新主图库（${total} 个仓库）...`)

    const results = []
    let completed = 0
    for (const repo of repos) {
      const repoDir = getRepoDir(repo.id)
      const check = checkRepo(repoDir)
      if (!check.ok) { results.push(`仓库${repo.id}：${check.msg}`); completed++; continue }

      const lock = acquireLock(String(repo.id), '强制更新主图库', 'update')
      if (!lock.ok) {
        completed++
        results.push(`仓库${repo.id}(${repo.name || '默认'})：${lock.msg}`)
        if (total > 1) {
          e.reply(`[面板图图库管理器] 强制更新进度：${completed}/${total}\n仓库${repo.id}(${repo.name || '默认'})：${lock.msg}`)
        }
        continue
      }

      try {
        await forceResetAsync(repoDir, getRepoBranch(repoDir))
        this._recordRepoVersion(repo.id)
        completed++
        results.push(`仓库${repo.id}：强制更新成功`)
      } catch (err) {
        completed++
        results.push(`仓库${repo.id}：强制更新失败，请稍后重试`)
      } finally {
        lock.release()
      }
      if (total > 1) {
        e.reply(`[面板图图库管理器] 强制更新进度：${completed}/${total}\n仓库${repo.id}：${results[results.length - 1]}`)
      }
    }
    return e.reply('[面板图图库管理器] 主图库强制更新\n' + results.join('\n') + buildSyncReport(syncProfileImgSrc()))
  }

  async updateBlocked(e) {
    if (!(await guardLayout(e, { allowFresh: true }))) return true

    const check = checkBlockedGallery()
    if (!check.ok) return e.reply(check.msg)

    const lock = acquireLock('blocked', '更新屏蔽图库', 'update')
    if (!lock.ok) return e.reply(`[面板图图库管理器] ${lock.msg}`)

    try {
      if (await hasBlockedConflict()) return e.reply('[面板图图库管理器] ' + BLOCKED_CONFLICT)
      e.reply('[面板图图库管理器] 开始更新屏蔽图库...')
      const result = await fastForwardPullAsync(BLOCKED_REPO_DIR, getRepoBranch(BLOCKED_REPO_DIR))
      if (!result.ok) {
        logPullFailure('屏蔽图库', result.msg)
        return e.reply('[面板图图库管理器] 屏蔽图库更新失败，请稍后重试')
      }
      return e.reply('[面板图图库管理器] 屏蔽图库更新\n' + result.msg)
    } catch (err) {
      logPullFailure('屏蔽图库', err?.message)
      return e.reply('[面板图图库管理器] 屏蔽图库更新失败，请稍后重试')
    } finally {
      lock.release()
    }
  }

  async forceUpdateBlocked(e) {
    if (!(await guardLayout(e, { allowFresh: true }))) return true

    const check = checkBlockedGallery()
    if (!check.ok) return e.reply(check.msg)

    const lock = acquireLock('blocked', '强制更新屏蔽图库', 'update')
    if (!lock.ok) return e.reply(`[面板图图库管理器] ${lock.msg}`)

    try {
      e.reply('[面板图图库管理器] 开始强制更新屏蔽图库...')
      await forceResetAsync(BLOCKED_REPO_DIR, getRepoBranch(BLOCKED_REPO_DIR))
      return e.reply('[面板图图库管理器] 屏蔽图库强制更新成功')
    } catch (err) {
      return e.reply('[面板图图库管理器] 屏蔽图库强制更新失败，请稍后重试')
    } finally {
      lock.release()
    }
  }
}
