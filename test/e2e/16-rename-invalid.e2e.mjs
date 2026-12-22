import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { panel, master } from './_panel.mjs'

export const meta = { name: '重命名拒绝非法字符与版权分隔符' }

export default async function (ctx) {
  const { file, bytes, dir, send } = await panel(ctx)
  await send(master, '#重命名胡桃面板图1 甲 乙? 备注', /重命名失败：来源含非法字符/)
  await send(master, '#重命名胡桃面板图1 甲_乙 丙 备_注', /重命名失败：作者、备注不允许包含下划线/)
  assert.deepEqual(fs.readdirSync(dir), [path.basename(file)])
  assert.deepEqual(fs.readFileSync(file), bytes)
}
