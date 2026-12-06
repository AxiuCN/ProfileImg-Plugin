/**
 * 面板图列表 · ready（主仓库夹具）
 *
 * 列表走合并转发，不要用文本匹配；断言框架发出 send_group_forward_msg。
 */
import { seedGallery } from './_seed.mjs'

export const meta = { name: '面板图列表-ready', timeout: 180000 }

export default async function (ctx) {
  const { peer } = ctx
  await seedGallery(ctx)

  await peer.sendGroupMessage({ group: '200000001', user: '10000003', text: '#胡桃面板图列表' })
  await peer.expectAction('send_group_forward_msg', p => String(p.group_id) === '200000001')
}