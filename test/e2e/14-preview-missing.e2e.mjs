import assert from 'node:assert/strict'
import { panel, member } from './_panel.mjs'

export const meta = { name: '私聊预览缺失序号时不回退随机图' }

export default async function (ctx) {
  await panel(ctx)
  await ctx.peer.sendPrivateMessage({ user: member, text: '#预览胡桃面板图2' })
  const reply = await ctx.peer.expectPrivateReply({ user: member })
  assert.match(reply.text, /序号无效：角色胡桃没有第2张图/)
  assert.match(reply.text, /#胡桃面板图列表/)
  assert.ok(!reply.segments.some(s => s.type === 'image'), '无效序号不能拿已有的 1 号图代替')
}
