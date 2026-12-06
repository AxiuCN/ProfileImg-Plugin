/**
 * 图库帮助 · 出图
 *
 * 帮助图不走 guardLayout（fresh 下也出图），是本试点验证「渲染链路在 CI 可用」的核心场景。
 * 只断言存在 image 段，不比像素/字体/颜色——三平台 Chrome 与字体不同。
 */
export const meta = { name: '图库帮助-出图', timeout: 180000 }

export default async function ({ peer }) {
  await peer.sendGroupMessage({ group: '200000001', user: '10000003', text: '#图库帮助' })
  const reply = await peer.expectGroupReply({ group: '200000001', timeout: 60000 })
  if (!reply.segments?.some(s => s.type === 'image')) {
    throw new Error(`未收到图片段：${reply.text || JSON.stringify(reply.segments)}`)
  }
}