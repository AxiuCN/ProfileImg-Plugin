/**
 * 面板图预览 · fresh 守卫
 *
 * 预览依赖图库序号，但 fresh 下先被 guardLayout 拦截，不会进入虚拟面板渲染。
 */
export const meta = { name: '面板图预览-fresh 守卫' }

export default async function ({ peer }) {
  await peer.sendGroupMessage({ group: '200000001', user: '10000003', text: '#预览胡桃面板图1' })
  const reply = await peer.expectGroupReply({ group: '200000001', match: /图库尚未就绪/ })
  if (!/图库尚未就绪/.test(reply.text || '')) {
    throw new Error(`期望 fresh 守卫提示，实际：${reply.text || JSON.stringify(reply.segments)}`)
  }
}