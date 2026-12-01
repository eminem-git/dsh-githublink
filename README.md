# dsh-github-studio

DSH Web GUI 的 GitHub 工作台插件：一个侧边栏入口，覆盖登录、仓库管理、版本提交、git push、开源项目浏览与代码审查。

## 功能

| 分区 | 能做什么 |
| --- | --- |
| 仓库 | 登录后列出你的仓库（含私有，可分页、过滤）；查看仓库详情（描述、星标、分支、最近提交、语言、README）；克隆到本地；扫描本地 git 仓库 |
| 发布 | **选一个本地文件夹 → 新建 GitHub 仓库并提交上去**：文件夹选择器（桌面版走系统对话框，纯 Web 走内置目录浏览器）；先「检查」看清状态（是否已是仓库、有多少文件、哪些被忽略、GitHub 上是否已有同名分支）；一键 `git init` → 首次提交 → 在 GitHub 建仓库 → `push`；可设公开/私有、所属组织、分支名、描述、首个提交信息、HTTPS/SSH 推送方式；也可只「新建本地仓库」不碰 GitHub |
| 提交 | 读取工作区状态（分支/上游/领先落后/改动文件）；查看差异（含**未跟踪的新文件**）；写提交信息并提交；Push / Pull / Fetch；设置 remote |
| 开源 | 按关键词、语言、排序搜索 GitHub 公开仓库；查看今日/本周/本月热门；打开仓库详情与 README |
| 审查 | 列出仓库的 Pull Request；查看 PR 正文、改动文件与逐文件 patch、已有审查；提交评论 / 批准 / 请求修改 |
| 设置 | GitHub token 登录与退出；API 地址；HTTP 代理；本地仓库根目录；扫描深度 |

### 「发布」的工作方式

1. **选择文件夹**：`选择文件夹…` 在桌面版触发系统对话框，纯 Web 会话则退回内置目录浏览器（`GET /fs/list`）。文件夹必须在磁盘上存在，且不能是盘符根目录、`.git` 目录或家目录本身。
2. **检查**：`POST /publish/preview` 只读——报告是否已是 git 仓库（以该文件夹自己的 `.git` 为准，不会把外层仓库当成它）、当前分支、已跟踪/未跟踪/被忽略的文件数、以及 GitHub 上目标仓库与分支的现状。已有同名**非空**仓库或已有同名分支时会明确告警，不会静默覆盖。
3. **发布**：`POST /publish/commit` 立刻返回 job id，宿主在后台依次执行 `git init`（需要时）、`remote add origin`、首次提交（仓库还没有 HEAD 时；本机没有 `user.name/user.email` 时用 `github-studio` 占位身份并在检查页提示）、`POST /user/repos` 建仓库、`git push --set-upstream`。面板轮询 `GET /publish/job` 显示阶段。整个流程幂等：推送失败后重跑不会重复建仓库，GitHub 上已有同名**空**仓库时直接推入。

## 安装位置

```
~/.dsh/profiles/desktop/node_modules/dsh-github-studio/   ← 已安装的插件包
~/.dsh/profiles/desktop/package.json                      ← dsh.profile.bundles 中登记了 dsh-github-studio
~/.dsh/github-studio.json                                 ← 本插件的配置与凭据（0600）
```

插件由 `cordis.patch.yml` 插入一行 Loader 条目：

```yaml
- insert:
    - id: github-studio
      name: 'dsh-github-studio'
```

宿主半边（`lib/index.js`，`exports "."`）跑在 Host 进程里；`package.json` 的 `dsh.client` 声明让浏览器半边（`lib/client.js`，`exports "./client"`）由 `/plugins/github-studio/client.js` 加载。

## 入口

侧边栏（左侧图标列）里的 **GitHub** 图标。点击后主区域切换为面板。

## 架构

```
浏览器 (lib/client.js)
  sidebar.panellist  → GitHub 图标（注册 options: id/order/label）
  main (keyed)       → 面板组件（key = github-studio）
        │  fetch /api/github-studio/*
        ▼
宿主 (lib/index.js)
  单条 prefix 路由 /api/github-studio —— 先于 DSH 自带的 /api 围栏匹配，
  因此自己复核回环来源
        ├── GitHub REST（fetch，可选 token，可选代理）
        └── git 子进程（status/diff/log/branch/commit/push/pull/clone/remote/init）
```

### 路由表

`GET /api/github-studio` 返回完整路由索引。

- `GET status`、`POST login`、`POST logout`、`POST config`
- `GET repos`、`GET repo`、`GET readme`、`GET file`
- `GET search`、`GET trending`
- `GET local`
- `GET git/status`、`GET git/diff`、`GET git/log`、`GET git/branches`
- `POST git/commit`、`POST git/push`、`POST git/pull`、`POST git/fetch`
- `POST git/checkout`、`POST git/remote`、`POST git/init`
- `POST clone`
- `GET fs/list`、`GET fs/check`
- `POST publish/preview`、`POST publish/init`、`POST publish/commit`、`GET publish/job`
- `GET pulls`、`GET pull`、`POST review`

### 安全约束

- 所有路由仅回环可访问（`req.socket.remoteAddress` 必须是 127.0.0.1 / ::1）。
- token 只写入 `~/.dsh/github-studio.json`（0600）；`status` 只报 `tokenSet`，绝不回传 token。
- `apiBase` 必须是 https（回环地址除外）。
- clone 目标必须落在已配置的根目录之内，否则 403。
- 发布不读取也不接收任何凭据：HTTPS 推送复用已保存的 token，且任何输出里的 `x-access-token:` 都会被替换成 `x-access-token:***@` 再返回给前端。发布拒绝盘符根目录、`.git` 目录、家目录本身；家目录在 Windows 上常常是外层 git 仓库的工作区（DSH Desktop 自己的 profile 也在里面）。
- `fs/list` 只列目录、不列文件，跳过点开头的隐藏目录。
- 代理只挂在 REST 调用的 dispatcher 上，不会作为请求头发给 GitHub。

## 测试

两个离线套件都用 Host 自带的 Node 跑（`ELECTRON_RUN_AS_NODE=1`），可直接对源码或**已安装副本**执行：

```powershell
$env:ELECTRON_RUN_AS_NODE="1"
$exe="C:\deepseek\DSH Desktop\DSH Desktop.exe"
# 可选：指向已安装副本
$env:GHS_DIR="C:/Users/24155/.dsh/profiles/desktop/node_modules/dsh-github-studio"

foreach ($t in 'host-contract','client-render') {
  Get-Content "$env:GHS_DIR/test/$t.mjs" -Raw -Encoding UTF8 | & $exe --input-type=module -
}
```

（`github-live.mjs` 会真的访问 api.github.com，需要 token，不在离线回归里跑。）

| 套件 | 覆盖 | 结果 |
| --- | --- | --- |
| `test/host-contract.mjs` | 挂载、回环拦截、路由 404/400/403/409、真实 git 仓库上的 status/diff/log/commit/branch/push 失败路径、根目录越界；`fs/list` 目录列举与隐藏目录过滤；`publish/preview` 的文件夹校验（缺目录 404、非法仓库名 400、盘符根 400、外层仓库里的子文件夹不算仓库）、`publish/init` 真实 `git init` + 首次提交 + `.gitignore` 生效、未登录发布 401、已有提交时拒绝改名分支 | 61/61 |
| `test/client-render.mjs` | 用真实 react + 自建 hook 渲染器把整棵组件树渲染出来并模拟点击：标签切换、提交、推送、发布（检查 → 发布 → 轮询 job → 结果）、目录浏览器、只建本地仓库、搜索、热门、PR 列表/详情/补丁展开、设置页 | 71/71 |
| `test/github-live.mjs` | 真实 api.github.com：login/status/repos/search/trending/repo/readme/file/pulls/logout | 18/18 |

`test/client-render.mjs` 里有一个自建的小型渲染器（嵌套树 + hook 状态 + `useEffect` 依赖比较 + `setState` 重渲染），因为这个 checkout 没有 react-dom。它替换的是渲染器，不是被测代码：被测的仍是真实 `lib/client.js` 与真实 react 的 `createElement`。

## 已知限制

- 需要本机可用的 `git` 命令；推送通道（HTTPS/SSH）由本机 git 凭据决定，插件不代管 SSH 私钥。
- 没有 GitHub OAuth Device Flow，登录用 Personal Access Token（`repo` 权限；私有仓库的 workflow 另需 `workflow`）。
- 发布只做「新仓库的第一次推送」。要发布到一个已经存在且非空的仓库，请先用「仓库」页 clone 或选好本地仓库，再用「提交」页提交与推送。
- 发布后的远端默认分支名取自 git 的 init 默认分支配置（本机没配时是 `master`）；插件不会为已有仓库改写默认分支。
- 系统文件夹对话框只在桌面版可用；纯 Web 会话使用内置目录浏览器（只列目录，不列文件）。
- README 与文件内容按纯文本渲染，不做 Markdown 排版。
- 代理支持依赖能从 Host 解析到 `undici`；解析不到时留空代理即可直连。
