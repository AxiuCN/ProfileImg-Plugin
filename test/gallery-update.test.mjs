import { checker, installFrameworkStubs, mod } from './_helper.mjs'

installFrameworkStubs()
const { Update } = await import(mod('apps/update.js'))
const { check, finish } = checker()
const rule = new Update().rule.find(item => item.fnc === 'updateThirdParty')
const reg = new RegExp(rule.reg)
check('仅主人能更新', rule.permission === 'master')
check('省略图库名', reg.test('#更新第三方图库'))
check('指定图库名', reg.exec('#更新第三方图库  测试库')?.[1] === '测试库')
check('名称前必须有空格', !reg.test('#更新第三方图库测试库'))
check('不把字母 s 当成空格', !reg.test('#更新第三方图库s测试库'))
finish()
