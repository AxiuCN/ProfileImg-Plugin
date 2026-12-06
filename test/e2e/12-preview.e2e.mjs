/**
 * 面板图预览 · ready（主仓库夹具）
 *
 * 序号 1 来自主仓库段位（`胡桃_1_甲_乙.png`），预览用虚拟面板数据，不需要真实账号。
 */
import { seedGallery } from './_seed.mjs'

export const meta = { name: '面板图预览-ready', timeout: 180000 }

export default async function (ctx) {
  const { peer } = ctx
  await seedGallery(ctx)

  await peer.sendGroupMessage({ group: '200000001', user: '10000003', text: '#预览胡桃面板图1' })
  const reply = await peer.expectGroupReply({ group: '200000001', timeout: 60000 })
  if (!reply.segments?.some(s => s.type === 'image')) {
    throw new Error(`未收到预览图：${reply.text || JSON.stringify(reply.segments)}`)
  }
}