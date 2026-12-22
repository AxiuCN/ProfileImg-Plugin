import assert from 'node:assert/strict'
import fs from 'node:fs'
import { panel, member } from './_panel.mjs'

export const meta = { name: '未授权成员不能删除主图库图片' }

export default async function (ctx) {
  const { file, bytes, send } = await panel(ctx)
  await send(member, '#删除胡桃面板图1', /该指令仅主人或已授权群成员可使用/)
  assert.deepEqual(fs.readFileSync(file), bytes)
}
