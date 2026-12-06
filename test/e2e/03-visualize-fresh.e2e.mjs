/**
 * 面板图可视化 · fresh 守卫
 *
 * 同前：fresh 下可视化被 guardLayout 拦截，不出图。
 */
export const meta = { name: '面板图可视化-fresh 守卫' }

export default async function ({ peer }) {
  await peer.sendGroupMessage({ group: '200000001', user: '10000003', text: '#胡桃面板图可视化' })
  const reply = await peer.expectGroupReply({ group: '200000001', match: /图库尚未就绪/ })
  if (!/图库尚未就绪/.test(reply.text || '')) {
    throw new Error(`期望 fresh 守卫提示，实际：${reply.text || JSON.stringify(reply.segments)}`)
  }
}