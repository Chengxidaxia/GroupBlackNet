// ============================================================
// config.js — 全局配置（集中管理，避免各脚本重复硬编码）
// 后端已迁移到 Vercel Functions（同源 /api/*），CF Worker 仅作兜底。
// 修改后端域名 / 数据源时只需改这里；各页面脚本通过 window.BLACKNET 读取。
// ============================================================
window.BLACKNET = {
  // ---- 后端服务（主：同源 Vercel Function；兜底：CF Worker）----
  // 主路径走站点自身 Functions（零 CORS、零质询、Vercel 边缘）；
  // Function 缺失（如本地静态预览、Function 报 5xx）时各调用点经 GB.apiFetch 自动落 CF。
  API_URL:        '/api/discussions',                  // 数据接口（GitHub Discussions 只读代理）
  OAUTH_BASE:     '/api/oauth',                        // GitHub OAuth（登录/评论/反应/顶/发帖）
  API_URL_CF:     'https://api.blacknet.cc.cd',        // 兜底：CF api Worker
  OAUTH_BASE_CF:  'https://oauth.blacknet.cc.cd',      // 兜底：CF oauth Worker
  UPLOAD_URL:     '/api/imgup',                        // 图片上传（同源 Function → pixhost.to）
  DEFAULT_AVATAR: 'https://github.githubassets.com/images/modules/logos_page/GitHub-Mark.png',
  DEFAULT_ICON:   'https://grp.blacknet.cc.cd/img/pole.jpg',

  // ---- 站点 ----
  MAIN_SITE:      'https://grp.blacknet.cc.cd',            // 主站：头部「群档案」标题点击后跳转至此

  // ---- 分类 / 公告：已改静态 JSON（随站点发布），CF KV 不再参与 ----
  CATEGORY_URL:      '/assets/data/categories.json',
  ANNOUNCEMENTS_URL: '/assets/data/announcements.json',

  // ---- Vditor（自托管，带版本号便于升级与缓存隔离）----
  // 目录结构：vditor/4.0.1/dist/…（Vditor 的 cdn 选项会自动在其后拼 dist/）
  VDITOR_BASE: 'vditor/4.0.1',

  // ---- 站点同源反代：已停用（合规）----
  // Vercel 的 Fair Use / 使用条款把「代理」（proxy）列为禁止用途：不允许把平台
  // 当成反向代理去转发第三方流量。原 /proxy/<host>/<path> 转发规则已从
  // vercel.json 删除，前端也不再发这类请求。
  //
  // 生产域 grp.blacknet.cc.cd 本来就在后端 CORS 白名单里，直连即可；
  // 换域名部署（预览域）若需取数，正确做法是把新域加进后端 CORS 白名单，
  // 而不是重新打开站点转发。
  PROXY: {
    mode: 'off',
    base: '/proxy',
    hosts: [],
    skipOn: []
  }
};
