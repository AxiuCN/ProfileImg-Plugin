import assert from 'node:assert/strict'
import fs from 'node:fs'
import { panel, master } from './_panel.mjs'

export const meta = { name: '替换时缺图片或解码失败保留原图' }

export default async function (ctx) {
  const { file, bytes, send } = await panel(ctx)
  const command = '#替换胡桃面板图1'
  await send(master, command, /消息中未找到图片/)
  assert.deepEqual(fs.readFileSync(file), bytes)

  // data URL 保证下载成功，传给转换器的实际内容不是 PNG。
  const url = 'data:image/png;base64,' + Buffer.from('broken image').toString('base64')
  await send(master, command, /图片转换失败，请换一张 png 图片重试/, [
    { type: 'image', data: { file: 'broken.png', url } }
  ])
  assert.deepEqual(fs.readFileSync(file), bytes)
}
