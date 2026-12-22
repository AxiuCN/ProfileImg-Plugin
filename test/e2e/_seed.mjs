/**
 * 阶段 B 图库夹具：把一个最小主仓库镜像进框架，让布局从 fresh 变成 ready
 *
 * 为什么用主仓库而不是第三方源：第三方图库不参与序号（`displayN` 恒为 `null`），
 * `#预览胡桃面板图1` 永远找不到图；主仓库用 1~9999 段位，`胡桃_1_甲_乙.png` 直接命中序号 1。
 *
 * 为什么只建目录就够：`getActiveRepoIds()` 恒含仓库 0，`buildSrcList()` 探到目录可直读即收录，
 * `#图库初始化` 会把它写进 miao 的 profileImgSrc，布局随之变为 ready。
 *
 * 幂等：重复调用只覆盖同一份夹具，不追加。
 */
import fs from 'node:fs'
import path from 'node:path'

export async function seedGallery ({ framework, fixtures, peer }) {
  const plugin = path.join(framework.root, 'plugins/ProfileImg-Plugin')
  const repoDir = path.join(plugin, 'resources/gallery/ProfileImg/miao-plugin-ProfileImg')
  const source = path.join(fixtures[0], 'gallery')

  fs.rmSync(repoDir, { recursive: true, force: true })
  fs.cpSync(source, repoDir, { recursive: true })

  await peer.sendGroupMessage({ group: '200000001', user: '10000002', text: '#图库初始化' })
  await peer.expectGroupReply({ group: '200000001', match: /正在检查图库初始化项/ })
  const done = await peer.expectGroupReply({
    group: '200000001',
    match: /初始化项检查完成|无法注册图库源/,
    timeout: 60000,
  })
  if (/无法注册图库源/.test(done.text || '')) {
    throw new Error('miao companion 不支持 profileImgSrc（多图库源），无法进入 ready 布局')
  }
  return repoDir
}