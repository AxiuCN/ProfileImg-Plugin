import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { seedGallery } from './_seed.mjs'

export const group = '200000001'
export const master = '10000002'
export const member = '10000003'

/** 独立重铺主图库。每个用例只操作这一张合成图及明确指定的相邻文件。 */
export async function panel (ctx) {
  const repo = await seedGallery(ctx)
  const dir = path.join(repo, 'normal-character', '胡桃')
  const file = path.join(dir, '胡桃_1_甲_乙.png')
  const bytes = fs.readFileSync(file)
  const send = async (user, text, expected, segments = []) => {
    await ctx.peer.sendGroupMessage({ group, user, text, segments })
    const reply = await ctx.peer.expectGroupReply({ group, timeout: 10000 })
    assert.match(reply.text, expected, `${text} 收到意外回复：${reply.text}`)
  }
  return { dir, file, bytes, send }
}
