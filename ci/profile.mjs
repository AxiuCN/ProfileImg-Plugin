/**
 * 公共 CI 的消费者配置（schema 1）
 *
 * 约定见 Yunzai-Plugin-CI `docs/契约.md`：
 * - companions 里的 miao-plugin 必须带 `profileImgSrc`（多图库源，miao 2.5.20+）
 * - identity 只用合成号码，不得写真实 QQ 号
 * - fixtures 只放合成数据（最小 PNG），不含真实用户图
 */
export default {
  schema: 1,
  companions: [
    { repo: 'https://github.com/AxiuCN/Atlas-Plugin', ref: 'master', dir: 'Atlas-Plugin' },
    {
      repo: 'https://github.com/AxiuCN/miao-plugin',
      ref: 'master',
      dir: 'miao-plugin',
    },
  ],
  // sharp 需要跑安装脚本，否则出图与压缩拿不到二进制
  install: { builtDependencies: ['sharp'] },
  identity: {
    selfId: '10000001',
    masterId: '10000002',
    groups: [
      {
        id: '200000001',
        name: 'CI 测试群',
        members: [
          { id: '10000002', nickname: '主人', role: 'owner' },
          { id: '10000003', nickname: '测试用户', role: 'member' },
        ],
      },
    ],
    friends: [{ id: '10000003', nickname: '测试用户' }],
  },
  // 阶段 B 的最小图库夹具（合成 PNG，不含真实用户图）
  fixtures: ['ci/fixtures'],
  e2e: {
    dirs: ['test/e2e'],
    // 出图要等 Chrome 冷启动 + sharp，单次等待放宽到 60s
    timeouts: { scenario: 180000, expect: 60000 },
  },
}