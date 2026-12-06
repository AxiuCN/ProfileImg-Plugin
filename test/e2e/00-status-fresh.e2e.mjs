/**
 * 图库状态 · fresh 守卫
 *
 * 顺序即依赖：本场景在 `#图库初始化` 之前执行。CI 全新安装时 miao 的 profileImgSrc
 * 只有 'profile'，布局状态为 fresh，数据类命令应被 guardLayout 拦下。
 */
export const meta = { name: '图库状态-fresh 守卫' }

export default async function ({ peer }) {
  await peer.sendGroupMessage({ group: '200000001', user: '10000003', text: '#图库状态' })
  const reply = await peer.expectGroupReply({ group: '200000001', match: /图库尚未就绪/ })
  if (!/图库尚未就绪/.test(reply.text || '')) {
    throw new Error(`期望 fresh 守卫提示，实际：${reply.text || JSON.stringify(reply.segments)}`)
  }
}