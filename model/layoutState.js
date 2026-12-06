import { readProfileImgSrc, DEFAULT_SRC_VALUE } from './profileSrc.js'

/**
 * 图库布局状态
 *
 * ready — 已注册自有图库源（主仓库 / 第三方），可正常使用
 * fresh — 未注册任何自有图库源，需 #图库初始化 或下载图库
 *
 * 旧版 junction 聚合布局的识别与自动迁移已退役：不再检测 junction，
 * 也不再据此拦截命令，该布局按普通目录处理。
 * @returns {'ready'|'fresh'}
 */
export function getLayoutState() {
  const src = readProfileImgSrc()
  if (src.ok && src.hasDecl && src.list.some(v => v !== DEFAULT_SRC_VALUE)) return 'ready'
  return 'fresh'
}