/**
 * 上传完成回复的 @ 段：私聊不能 at
 *
 * 私聊消息段不支持 at，协议端会直接报错。这里钉住回复组装规则：
 * 私聊只发文字（空数组，正文也不带前导空格），群聊才 at 发送者，名字优先取群名片并截断。
 */
import { mod, checker, installFrameworkStubs } from './_helper.mjs'

installFrameworkStubs()

const { mentionSegments } = await import(mod('apps/upload.js'))

const { check, finish } = checker()

const groupEvent = {
  group_id: 123456,
  user_id: 10001,
  sender: { card: '群名片超过八个字了', nickname: '昵称' }
}
const privateEvent = { user_id: 10001, sender: { nickname: '昵称' } }

// ---- 1. 私聊：不加 at ----
const privateSegs = mentionSegments(privateEvent)
check('私聊回复不含 at 段（私聊不支持 at）', privateSegs.length === 0, JSON.stringify(privateSegs))
check('私聊缺 sender 也不抛错', Array.isArray(mentionSegments({ user_id: 10001 })))
check('事件为空也不抛错', Array.isArray(mentionSegments()))

// ---- 2. 群聊：at 发送者 + 间隔空格 ----
const groupSegs = mentionSegments(groupEvent)
check('群聊回复 at 发送者',
  groupSegs[0]?.type === 'at' && groupSegs[0].qq === 10001, JSON.stringify(groupSegs))
check('群聊 at 后带间隔空格（正文不再自带前导空格）',
  groupSegs[1] === ' ' && groupSegs.length === 2, JSON.stringify(groupSegs))
check('群聊 at 用群名片且截断到 8 字',
  groupSegs[0]?.name === '群名片超过八个字', String(groupSegs[0]?.name))
check('群名片为空时回退昵称',
  mentionSegments({ group_id: 1, user_id: 2, sender: { nickname: '昵称' } })[0]?.name === '昵称')

finish()