/**
 * 图库初始化 · master
 *
 * 放在最后：它是唯一会改状态的场景（刷新配置注释、补登记、写 profileImgSrc）。
 * CI 里没有主仓库 / 第三方目录，所以初始化后仍应为 fresh——这里一并钉住这个前提，
 * 将来若有目录被意外带入，报错会直接指向「初始化不该造出图库源」。
 */
export const meta = { name: '图库初始化', timeout: 180000 }

export default async function ({ peer }) {
  await peer.sendGroupMessage({ group: '200000001', user: '10000002', text: '#图库初始化' })
  await peer.expectGroupReply({ group: '200000001', match: /正在检查图库初始化项/ })

  const done = await peer.expectGroupReply({
    group: '200000001',
    match: /初始化项检查完成|无法注册图库源/,
    timeout: 60000,
  })
  if (/无法注册图库源/.test(done.text || '')) {
    throw new Error('miao companion 不支持 profileImgSrc（多图库源），请确认 miao-plugin@master')
  }

  // 初始化不应凭空造出图库源：无主仓库 / 第三方目录时仍应是 fresh
  await peer.sendGroupMessage({ group: '200000001', user: '10000003', text: '#图库状态' })
  const status = await peer.expectGroupReply({ group: '200000001', match: /图库尚未就绪|图库源列表/ })
  if (!/图库尚未就绪/.test(status.text || '')) {
    throw new Error(`初始化后不应出现自有图库源，实际：${status.text || JSON.stringify(status.segments)}`)
  }
}