# 部署与运维

> 线上两个站点都跑在 **Vercel**；GitHub Pages 只作纯静态只读镜像。
> **不使用任何「平台代理」**：Vercel 的 Acceptable Use Policy 禁止 proxy，
> 第三方数据一律由自家 Function 查询（Fair Use 明确允许 Functions that query APIs）。
> 书籍数据源的三层链路见 [CDN.md](CDN.md)。

| 站点 | 域名 | Vercel 项目连的仓库 | 根目录 |
|---|---|---|---|
| 群档案（主站） | <https://grp.blacknet.cc.cd> | `Chengxidaxia/GroupBlackNet` | 仓库根 |
| 群书阁（子站） | <https://book.blacknet.cc.cd> | `Chengxidaxia/BookBlackNet` | 仓库根 |

两站都是纯静态 + 同源 Serverless Function，**没有数据库、没有容器**。

---

## 1. 主站（Vercel）

`vercel.json` 已写死全部配置，面板上不需要改任何构建设置。

| 项 | 值 |
|---|---|
| Framework Preset | Other |
| Build Command | `bash scripts/build.sh` |
| Output Directory | `dist` |
| Install Command | 无（没有依赖，`package.json` 只声明 `"type": "module"`） |
| Node | 22.x |

构建做的事：把页面、`assets/`、`img/`、`vditor/`、`book/`（按需）复制到 `dist/`，
再跑三道自检，然后打印产物文件数与体积。源码、`scripts/`、`.md`、`_edge*/` 一律不进产物。

### 1.1 路由

| 规则 | 作用 |
|---|---|
| `cleanUrls: true` | 线上路径没有 `.html`：`/about`、`/archive`、`/subscribe` |
| `trailingSlash: false` | `/about/` 会跳回 `/about` |
| `/feed.xml` → `/api/feed` | RSS 2.0，每次请求实时读 Discussions |
| `/api/discussions`、`/api/gh/*`、`/api/oauth/*` | 同源 Function |
| `/api/status` | 服务状态数据（读 Upstash `bn:status:v1`，见 §10）。**主站只作上游备用**，正式状态页是独立项目 |
| ~~`/proxy/<host>/*`~~ | **已删除**：平台代理违反 Vercel 条款，第三方数据改由自家 Function 查询（见 §4） |

> **`cleanUrls` 的副作用**：`location.pathname` 里没有 `.html`，任何「按文件名比对」的逻辑都会失效
> （导航高亮就踩过这个坑，现在按「去扩展名后比对」实现）。新写脚本时注意。

### 1.2 环境变量

| 变量 | 必填 | 用途 |
|---|---|---|
| `GH_TOKEN` | 是 | 读 Discussions 的只读令牌（`/api/discussions`、`/feed.xml`） |
| `GITHUB_CLIENT_ID` | 是 | OAuth App 的 Client ID |
| `GITHUB_CLIENT_SECRET` | 是 | OAuth App 的 Secret |
| `OAUTH_REDIRECT_URI` | 否 | 默认 `https://grp.blacknet.cc.cd/api/oauth/callback` |
| `FRONTEND_URL` | 否 | 登录完成后回跳地址，默认主站 |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | 建议 | 与书阁同一个库；分类与公告存在键 `bn:content`。缺失时 `/api/content` 回退内置默认值 |
| `CONTENT_ADMIN` | 否 | `/api/content` 的 PUT 白名单（逗号分隔 GitHub 登录名），默认 `Chengxidaxia` |
| `CONTENT_JSON` | 否 | 应急覆盖：整段内容 JSON 直接放这里，优先级高于 Upstash |

改动环境变量后必须 **Redeploy** 才会带进新的 Function 实例。
`GH_TOKEN` 缺失时列表页直接空 —— 这是最常见的「线上打不开」原因。

> 分类与公告存在 **Upstash Redis 的 `bn:content`**（与书阁同一个库、同一个键）。
> 改内容两种方式：Upstash 控制台 Data Browser 直接编辑，或 `PUT /api/content`
>（需群档案 GitHub 登录且账号在 `CONTENT_ADMIN` 名单里）。首次访问若键为空会自动播种默认值。
> 仓库里的 `assets/data/categories.json`、`announcements.json` 保留为兜底：
> 线上优先走 `/api/content`，读不到才回落静态文件。

### 1.3 缓存与安全头

`vercel.json → headers`：

| 路径 | Cache-Control | 理由 |
|---|---|---|
| `/assets/*` | `max-age=0, must-revalidate` | 站点脚本/样式，改版要立刻生效 |
| `/img/*` | `max-age=2592000` | 静态图片 |
| `/vditor/*` | `max-age=31536000, immutable` | 带版本号的第三方库目录 |

全站附带 `X-Content-Type-Options: nosniff`、`X-Frame-Options: SAMEORIGIN`、
`Referrer-Policy: strict-origin-when-cross-origin`、`Permissions-Policy` 收紧摄像头/麦克风/定位。

---

## 2. 群书阁（Vercel）

| 项 | 值 |
|---|---|
| 仓库 | `Chengxidaxia/BookBlackNet`（**根即站点**，不是主仓库 + Base directory） |
| Build Command | 无 |
| Output Directory | `.` |
| 配置 | 该仓库根的 `vercel.json`（`cleanUrls`、`/api/*`、`/api/repo`、`/docs/books/*` 头） |

> **为什么连 `BookBlackNet` 而不是主仓库的 `book/` 目录**：读书是「同源优先」。
> 连主仓库副本的话，线上写作台发布的新书不会出现在同源里，要等手动同步。
> 连 `BookBlackNet` 时同源就是真源，发布完刷新即见。

环境变量：

| 变量 | 用途 |
|---|---|
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | 邮箱账号、会话、账号书架（`/api/auth`、`/api/shelf`） |
| `KV_REST_API_URL` / `KV_REST_API_TOKEN` | 同上；Vercel Marketplace 集成写的是这套名字，代码两种都认 |

绑定方式：Vercel → Storage → 新建 Upstash Redis → Connect 到本项目，变量自动注入。
没有这两个变量时：`/api/auth` 返回 503，书架自动退回「仅保存在本机」，其余功能不受影响。

---

## 3. 域名与 DNS

三个域都在 Cloudflare，记录指向 Vercel。**三个子域分属三个 Vercel 项目**，不要混：

| 域名 | 记录 | 目标 | Vercel 项目 |
|---|---|---|---|
| `grp.blacknet.cc.cd` | CNAME | `56439f02d4832c87.vercel-dns-017.com`（Vercel 项目专用值，不是 `cname.vercel-dns.com`） | `groupblacknet`（根目录 `.`） |
| `book.blacknet.cc.cd` | CNAME | 同上 | `bookblacknet`（根目录 `.`，独立仓库 BookBlackNet） |
| `status.blacknet.cc.cd` | CNAME | 同上，**代理状态选「仅 DNS」灰云** | `blacknet-status`（根目录 `.`，独立仓库 `StatusBlackNet`） |

要点：

1. **代理状态先设灰云（DNS only）**，等 Vercel 里证书状态变成 Valid 再考虑开橙云。
2. 如果该域**历史上指向过 GitHub Pages**（4 条 A 记录 `185.199.108-111.153`），必须
   **全部删掉**只留 CNAME —— 两种记录并存会一半请求打到旧站，表现为「页面时好时坏」。
3. Vercel 项目 → Settings → Domains 里加域，按提示加 TXT 验证（若提示需要）。

> `github_token` Cookie 的 Domain 是 `.blacknet.cc.cd`，所以主站与书阁共享登录态；
> 换域名会直接掉登录，届时 Cookie 的 Domain 与 oauth Worker 的 CORS / `FRONTEND_URL` 要一起改。

---

## 4. 第三方数据访问：BFF，不做平台代理

**结论先写死：不要再加 `/proxy/<host>/<path>` 这类转发。**

依据（2026-12 核对原文）：

| 文档 | 原文 | 含义 |
|---|---|---|
| Vercel Acceptable Use Policy §2 | `Scrape, proxy, act as a VPN, or host media for hot-linking` | 用平台中转第三方流量属禁止行为 |
| Vercel Fair Use Guidelines | `Never fair use: Proxies and VPNs / Media hosting for hot-linking` | 代理、图床外链明确不属于合理使用 |
| 同上 | `Examples of fair use: Functions that query DBs or APIs` | 自家 Function 去查第三方 API 是**允许**的 |

所以做成「业务接口」而不是「透传」：

| 需求 | 旧做法（已删） | 现行做法 |
|---|---|---|
| 读文章列表 | `/proxy/api.blacknet.cc.cd/...` | `/api/discussions`（服务端固定 GraphQL 查询 + 缓存） |
| 登录态 | `/proxy/oauth.../me` | `/api/gh/me`（服务端读 Cookie 问 GitHub） |
| 书阁读/写书籍 | `/proxy/api.github.com/repos/...` | `book/api/repo.js`：`?text=1&p=` 读、`PUT ?p=` 写、`DELETE ?p=` 删，只允许 `docs/` 下路径 |
| 书阁草稿箱 | `/proxy/api.github.com/gists...` | `book/api/repo.js` 的 `?gist=` 分支：list / get / create / update，只转发 gist 字段 |
| 图床图片 | `/proxy/img.blacknet.cc.cd/...` | 前端直接 `<img src="https://img.blacknet.cc.cd/...">`（`<img>` 不走 CORS，也不需要中转） |

前端 `PROXY` 配置已置为 `mode: 'off'`（`config.js` 两份），`net.js` 默认也是 `off`；
代理代码保留只为「自建允许反代的通道」偶发使用，宿主平台不支持就别打开。

换域名部署被 CORS 拦时：把新域加进对应 Worker 的 CORS 白名单，**不要**恢复站点转发。

## 5. 构建产物与自检

`scripts/build.sh` 的复制清单：

```
主站：index blog edit about contact sponsor archive subscribe 404
      head foot load-commons config oauth main blog edit archive.js favicon.ico .nojekyll
      assets/ img/ vditor/
书阁：index book books shelf convert sponsor read write editor 404 + assets/ api/
      docs/（BOOKS_INCLUDE=0 时不带）
```

**不会**进产物：`backend/`、`.workbuddy/`、`CLIENTApplication/`、`scripts/`、`*.toml`、
`vercel.json`、`dist/`、`_edge*/`、所有 `.md`。

自检（任一失败即中止构建）：

1. 关键文件存在：`index.html`、`assets/site.css`、`assets/site.js`、`assets/net.js`；
2. 带书籍时检查 `book/docs/books/index.json`；
3. 每个 `.book`：
   - 是分块清单（`format: bookblacknet.chunks`）→ 校验清单里列出的 `.pXXX` 确实存在；
   - 是旧版单文件 → 必须是 JSON 且含 `"crypto"`（防止明文正文入库）。

可选环境变量：

| 变量 | 默认 | 作用 |
|---|---|---|
| `BOOKS_INCLUDE` | `1` | `0` 时产物不带 `book/docs`，书籍全部走 CDN 真源（主站生产用的就是 `0`） |
| `DIST_DIR` | `dist` | 换一个输出目录（本地对比测试用） |

本地先跑一遍：

```bash
bash scripts/build.sh
```

---

## 6. 备用通道：GitHub Pages

`.github/workflows/static.yml` 在 push 到 `main` 时把**整个仓库**作为站点发布，
`CNAME`（内容 `grp.blacknet.cc.cd`）随仓库下发。

- 书籍数据不在仓库里（`book/` 已 gitignore），所以 Pages 上 `/book/` 只是空壳；
- 没有后端 Function，`/api/*` 全部 404；页面能开但读不到数据，仅供静态内容兜底；
- 与 Vercel 同时在跑会导致 DNS 抢流量，**只在 Vercel 故障时临时切回**。

---

## 7. 故障排查

| 现象 | 原因 | 处理 |
|---|---|---|
| Vercel 构建报 `!! 产物缺少 xxx` | 关键文件没进仓库 | 本地跑一遍 `bash scripts/build.sh` 复现，补齐再 push |
| 构建报 `!! 清单分块缺失` | `.book` 清单里引用的 `.pXXX` 没提交 | 跑 `node scripts/book-chunk.mjs --dry` 看清单，补齐分块 |
| 构建报 `!! 缺少加密信息` | 有人把明文 `.book` 提交进来了 | 用站点重新发布那本书，或 `book-chunk.mjs` 重写 |
| 构建成功但页面 404 | Output Directory 被面板手改 | 改回 `dist`，或删掉面板里的覆盖值让 `vercel.json` 生效 |
| 首页一片空白 | 缺 `GH_TOKEN`，Function 读不到 Discussions | 补变量后 Redeploy |
| 导航高亮全部失效 | `cleanUrls` 下 pathname 无 `.html` | 比对前去掉扩展名 |
| Console 报 CORS | 上游白名单没有当前域 | 把域加进对应 Worker 的 CORS 白名单；**不要**再开站点 `/proxy` 转发（违反平台条款） |
| 登录后刷新掉登录 | Cookie Domain / `FRONTEND_URL` / 回调地址不一致 | 三处都必须是 `*.blacknet.cc.cd` 体系内的域 |
| 发布后书籍还是旧的 | CDN 边缘缓存 | 发布成功会 `bustCdn()` 换版本戳；全网刷新见 [CDN.md](CDN.md) §2 |
| 书阁仓库改了线上却没变 | 同步脚本的 push 被静默吞掉 | 手动 `git push` 后核对 `git ls-remote origin main`，SHA 变了才算成功 |

---

## 8. 回滚

| 平台 | 操作 |
|---|---|
| Vercel | Deployments → 选上一个成功部署 → **Promote to Production** |
| 书阁数据 | 书籍在 `BookBlackNet` 仓库，`git revert` 对应提交即可；书目索引是 `docs/books/index.json` |
| 域名 | 把 CNAME 改回上一家（Pages 的 A 记录需重新加回），几分钟生效 |

---

## 10. 服务状态页（status.blacknet.cc.cd/bnet）

**状态页已经独立成仓库 `Chengxidaxia/StatusBlackNet`**，本仓库不再包含它的源码，
只保留 `api/status.js` 作为它的备用上游。Vercel 项目 `blacknet-status` 的 Root Directory 是仓库根，
与主站 `groupblacknet`、书阁 `bookblacknet` 分开部署、分开回滚。

| 地址 | 内容 |
|---|---|
| `https://status.blacknet.cc.cd/` | 入口 hub 页，目前只指向 `/bnet` |
| `https://status.blacknet.cc.cd/bnet` | 状态页 |
| `https://status.blacknet.cc.cd/api/bnet/status` | 只读取数接口 |

主站与书阁里**没有**状态界面，只有页脚的一个外链指过来。

分工一句话：**CF 只当探针，Vercel 只当页面**。

```
CF Worker「status-probe」 cron 每 2 分钟   ← 只在后台写库，不对外提供页面
      │  探测 25 个端点，只取状态码（超时 10 秒判异常）
      ▼
Upstash Redis  键 bn:status:v1
      │  最近 24 小时逐次位串 + 最近 90 天日聚合（含每项样本数 cnt）
      ▼
StatusBlackNet/api/bnet/status.js（边缘缓存 30 秒）
      ▼
StatusBlackNet/bnet/index.html  →  https://status.blacknet.cc.cd/bnet
```

### 10.1 探活 Worker

| 项 | 值 |
|---|---|
| 源码 | `StatusBlackNet/worker/status-probe.js`（**真源在新仓库**） |
| 配置 | `StatusBlackNet/worker/wrangler.toml`（name `status-probe`，cron `*/2 * * * *`） |
| 自定义域 | **不绑**：只跑 cron，调试用 workers.dev 的 `/run`，避免与 `status.` 的 Vercel CNAME 冲突 |

```cmd
git clone git@github.com:Chengxidaxia/StatusBlackNet.git
cd StatusBlackNet
wrangler deploy -c worker\wrangler.toml
wrangler secret put UPSTASH_REDIS_REST_URL -c worker\wrangler.toml
wrangler secret put UPSTASH_REDIS_REST_TOKEN -c worker\wrangler.toml
```

本机 `backend/status-probe.blacknet.cc.cd.js`、`backend/wrangler.status.toml` 是拆分前的旧副本，
已不参与部署；改探针请改新仓库。

**顺序不能反**：Worker 还不存在时 `secret put` 会问
`There doesn't seem to be a Worker called "status-probe". Do you want to create a new Worker…?`，
直接回车默认是 No，会以 `Aborting. No secrets added.` 结束。
所以先把 Worker `deploy` 出来，再补两个 secret（补完下一轮 cron 就会正常写库）。

两个 secret 的值与 Vercel 项目里的 `UPSTASH_REDIS_REST_*` **完全相同**（同一个库）。
不配 secret 时 cron 照样触发，但会返回 `ok:false` 且不写库。

手动跑一次：打开 `https://status-probe.<account>.workers.dev/run`，
返回体就是准备写入 Upstash 的完整文档 —— 排错先看这个。

### 10.2 独立项目的文件与部署

**样式沿用主站设计系统**（`assets/site.css`）：设计令牌、基础排版、按钮，以及第 10 节
「服务状态页（`.st-*`）」整段，取值逐一照搬。独立项目把这一套抽成了 `bnet/style.css`，
**改样式要两边一起改**。

版式：标题 → 总状态横幅 → 工具条（最后检测 / 刷新）→ 服务卡片列表（按分组）→ 近 7 天可用率表格 → 一行页脚。
没有主站页头页脚，也没有原来的三栏说明。

每张卡片：左色边 + 状态圆点 + 名称 + 可点 URL + 右侧 `毫秒 / 24h·7天可用率` + 下方 **48 格细条**
（`--bar-h:6px`，移动端 4px，每格 30 分钟；桶里掉过一次就标红）。

| 文件（在 `StatusBlackNet` 仓库） | 作用 |
|---|---|
| `bnet/style.css` | 设计令牌 + `.st-*` 全套（与 `assets/site.css` 同源） |
| `bnet/index.html` | 状态页骨架 |
| `bnet/app.js` | 拉 `/api/bnet/status`，分组渲染卡片与 7 天表格 |
| `api/bnet/status.js` | 取数：**优先直连 Upstash**；没配密钥时回退到 `grp.blacknet.cc.cd/api/status` |
| `vercel.json` | `/bnet` → `/bnet/index.html` rewrite；安全头与 0 缓存 |
| `index.html` | 根入口 hub 页，目前只指向 `/bnet` |
| `worker/` | 探针源码 + wrangler 配置（10.1） |
| `tools/` | 本地预览、合成数据、探针单测 |
| `api/status.js`（主站那份） | 只是上游备用，主站不再有状态页 |

页面每 30 秒拉一次，标签页隐藏时暂停；`Cache-Control: s-maxage=30` 压住 Upstash 读取次数。

> 根 `index.html` 是交接占位页。接手方要在域名根上放自己的东西，直接覆盖 `index.html`，
> 并把 `vercel.json` 里 `/bnet` 的 rewrite 一并去掉即可，状态页不受影响。

**探测项 25 个**（`StatusBlackNet/worker/status-probe.js` 的 `TARGETS`），按 `group` 分四组显示：

| 组 | 内容 |
|---|---|
| `site` 主站页面 | 主站、归档、写稿台、关于、联系、赞助、订阅 |
| `book` 书阁页面 | 书库、全部书籍、我的书架、作品管理、阅读器、写作台、写作编辑器、作品集 |
| `api` 接口与数据 | 主站接口（Discussions / RSS / 函数自检 / 样式 / 分类公告）、书阁接口自检、书目清单 |
| `ext` 外部依赖 | jsDelivr 书目源、GitHub Raw、GitHub API |

`group` 只影响显示分组，**不影响位序**。

**只能在末尾追加**：`hist` 里每条是位串，位序就是 `TARGETS` 顺序，插在中间会让历史错位
（新增位在旧位串里读不到，`bucketize` 会跳过并保留 null，不会误判）。

**部署靠 Git 集成，不用 CLI**：项目 Root Directory 是**仓库根**（留空），
所以 `git push` 到 `StatusBlackNet` 的 `main` 就直接构建。
主站 `groupblacknet` 构建 `GroupBlackNet` 仓库根，两个项目互不相干。

> 项目设置里 Root Directory 必须留空。若填成 `bnet`，`api/` 就找不到，接口 404；
> 若把项目连回 `GroupBlackNet` 仓库，`status.blacknet.cc.cd` 会变成主站首页。
>
> 根 `package.json` 的 `"type": "module"` **不能删**。Vercel 默认把 `api/*.js`
> 编译成 CommonJS，运行时却按 ESM 解析，会直接 500 并报
> `ReferenceError: exports is not defined in ES module scope`。声明 module 后 Vercel 不再做转换。

想让它彻底不依赖主站：在 `blacknet-status` 项目里补 `UPSTASH_REDIS_REST_URL` /
`UPSTASH_REDIS_REST_TOKEN`（与探活 Worker 用同一组值），`/api/bnet/status` 就会直连 Upstash，
不再经过 `grp.blacknet.cc.cd`。不配也能用，只是多一跳。

### 10.3 数据结构

存在 Upstash 单键 `bn:status:v1`，每轮探测 **GET + SET 各一条命令**（2 分钟一轮 ≈ 720 次/天）：

```json
{
  "v": 1, "updated": 1762300000000, "seq": 123, "intervalSec": 120,
  "services": [{ "id": "grp", "name": "群档案 · 主站", "short": "主站", "group": "site", "url": "https://grp.blacknet.cc.cd/", "ok": true, "ms": 92, "code": 200, "err": "", "at": 0 }],
  "since": [0, 0, 1762397400000],
  "hist": [[14950211, "1110111111111111111111111"]],
  "days": { "2026-11-07": { "n": 720, "ok": [720, 719, 720], "cnt": [720, 720, 95] } }
}
```

- `hist` 的位串顺序 = `services` 顺序，**新服务只能追加到末尾**，插到中间会让历史错位。
- 同一 2 分钟槽内重跑只覆盖、不重复计数。
- 环境变量名两套都认：`UPSTASH_REDIS_REST_*` 或 `KV_REST_API_*`。

**`since` 与 `cnt`：为什么可用率不能一律拿 `n` 当分母**

监控项是陆续加进来的。假设第 20 项今天 12:00 才上线，当天 `n` 是 720，
而它只有 360 次样本——直接 `ok/720` 会把它算成 50% 可用，纯属冤枉。

- `since[i]`：该项「开始被监控」的时间戳，`0` 表示早于历史记录（视为一直存在）。
  第一轮自动推断：最老位串里有的位 → `0`，否则取该位最早出现的槽，都没有 → 本轮时刻。
- `days[k].cnt[i]`：该项当天**实际被探测到**的次数。有 `cnt` 就直接 `ok[i]/cnt[i]`。
- 老数据（升级前的 `days`）没有 `cnt`：前端 `sampleCount()` 按
  `n × (当天剩余时长 / 24h)` 折算分母；Worker 第一次补 `cnt` 时也用同一套算法给基线，
  **不会从 0 起算**（否则当天可用率会变成几千 %）。
- `hist` 那边靠 `since` 过滤：`slot × 120000 < since[i]` 的时段不计入，
  位串里没有这一位的旧记录本来也会被跳过。

### 10.4 排查

| 现象 | 原因 | 处理 |
|---|---|---|
| 页面显示「暂时读不到状态数据」，`reason: no-data` | Worker 没部署 / cron 没触发 / 写进了别的库 | 先手动开 `/run` 看返回，再核对 secret 与 Vercel 是否同一个 Upstash |
| `reason: no-upstash` | Vercel 项目缺环境变量 | 补 `UPSTASH_REDIS_REST_URL/_TOKEN` 后 Redeploy |
| 条形图整条灰 | `hist` 为空 | 同 `no-data` |
| 条左侧一段浅灰 | 该项上线不足 24 小时，那段本来就没数据 | 正常；不足 12 小时会显示「数据累积中」并贴右画 |
| 7 天表某格是 `—` | 那天该项还没上线（`since` 晚于当天） | 正常 |
| 某一项长期红 | 端点真挂了，或该端点需要鉴权 | 点卡片上的链接自查；需要登录的端点不要放进 `TARGETS` |
