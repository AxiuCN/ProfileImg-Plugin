import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { panel, master, member } from './_panel.mjs'

export const meta = { name: '删除后保留相邻序号且不重复删除' }

export default async function (ctx) {
  const { file, bytes, dir, send } = await panel(ctx)
  const other = path.join(dir, '胡桃_2_丙_丁.png')
  fs.copyFileSync(file, other, fs.constants.COPYFILE_EXCL)
  try {
    await send(master, '#删除胡桃面板图1', /删除胡桃第1张面板图\(胡桃_1_甲_乙\.png\)/)
    assert.ok(!fs.existsSync(file))
    // 用等价的移除命令让第二次删除也进入插件，避免被框架按重复消息过滤。
    await send(master, '#移除胡桃面板图1', /序号无效：角色胡桃没有第1张图.*请在源仓库中管理/s)
    await send(member, '#预览胡桃面板图1', /序号无效：角色胡桃没有第1张图.*#胡桃面板图列表/s)
    assert.deepEqual(fs.readFileSync(other), bytes)
  } finally {
    fs.rmSync(other, { force: true })
    fs.writeFileSync(file, bytes)
  }
}
