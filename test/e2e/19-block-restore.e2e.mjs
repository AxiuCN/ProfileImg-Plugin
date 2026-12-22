import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { panel, master, member } from './_panel.mjs'

export const meta = { name: '屏蔽、启用主图库图片及屏蔽列表别名' }

export default async function (ctx) {
  const { file, bytes, send } = await panel(ctx)
  const blocked = path.join(ctx.framework.root, 'plugins/ProfileImg-Plugin/resources/gallery/profile/blocked-character/胡桃')
  const existed = fs.existsSync(blocked)
  if (existed) assert.deepEqual(fs.readdirSync(blocked), [], '需要空的屏蔽目录')
  const moved = path.join(blocked, path.basename(file))
  try {
    await send(master, '#屏蔽胡桃面板图1', /胡桃的第1张图移入屏蔽图库/)
    assert.ok(!fs.existsSync(file))
    assert.deepEqual(fs.readFileSync(moved), bytes)
    await send(member, '#原神预览胡桃面板图1', /序号无效：角色胡桃没有第1张图/)
    await send(master, '#启用胡桃面板图1', /胡桃的屏蔽图移回主图库/)
    assert.ok(!fs.existsSync(moved))
    assert.deepEqual(fs.readFileSync(file), bytes)
    await send(member, '#胡桃屏蔽面板图列表', /角色「胡桃」暂无屏蔽面板图/)
  } finally {
    if (fs.existsSync(moved)) fs.renameSync(moved, file)
    if (!existed && fs.existsSync(blocked)) fs.rmdirSync(blocked)
  }
}
