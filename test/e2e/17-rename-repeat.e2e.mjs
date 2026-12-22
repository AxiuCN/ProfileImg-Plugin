import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { panel, master } from './_panel.mjs'

export const meta = { name: '更新版权后同序号可再次定位且重复提交无变化' }

export default async function (ctx) {
  const { file, bytes, dir, send } = await panel(ctx)
  const renamed = path.join(dir, '胡桃_1_丙_丁_新版.png')
  const command = '#重命名胡桃面板图1 丙 丁 新版'
  try {
    await send(master, command, /原文件：胡桃_1_甲_乙\.png\s+新文件：胡桃_1_丙_丁_新版\.png/)
    assert.ok(!fs.existsSync(file))
    // TRSS 过滤紧邻的相同消息。01 与 1 指向同一序号，仍须走插件的幂等分支。
    await send(master, '#重命名胡桃面板图01 丙 丁 新版', /胡桃序号1版权信息未变化，无需重命名/)
    assert.deepEqual(fs.readdirSync(dir), [path.basename(renamed)])
    assert.deepEqual(fs.readFileSync(renamed), bytes)
  } finally {
    if (fs.existsSync(renamed)) fs.renameSync(renamed, file)
  }
}
