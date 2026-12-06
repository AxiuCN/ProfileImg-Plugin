/**
 * 图库状态 · ready（有主仓库夹具）
 *
 * 每个场景自己 seed：同实例顺序执行时 10 已铺好，单独调试本场景时这里补上（seed 幂等）。
 */
import { seedGallery } from './_seed.mjs'

export const meta = { name: '图库状态-ready', timeout: 180000 }

export default async function (ctx) {
  const { peer } = ctx
  await seedGallery(ctx)

  await peer.sendGroupMessage({ group: '200000001', user: '10000003', text: '#图库状态' })
  const reply = await peer.expectGroupReply({ group: '200000001', timeout: 60000 })
  if (!reply.segments?.some(s => s.type === 'image')) {
    throw new Error(`未收到状态图：${reply.text || JSON.stringify(reply.segments)}`)
  }
}