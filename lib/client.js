/**
 * dsh-github-studio — browser half.
 *
 * Hand-written bundle in the shape the DSH Web client loads: a call to
 * `window.__ModuleLoader__.load` whose factory receives `require` and returns
 * the plugin module. Only `react` is required; every icon and every style is
 * inlined so the bundle has no other dependency and needs no build step.
 *
 * It contributes exactly two slots:
 *   - `sidebar.panellist` — the icon row in the sidebar,
 *   - `main` keyed by the same id — the panel that row opens.
 */
window.__ModuleLoader__.load({
  id: "dsh-github-studio",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

    const react = require("react");
    const h = react.createElement;

    /** The id shared by the sidebar entry and the main panel it opens. */
    const PANEL_ID = "github-studio";
    /** Route family root, mirroring `API_ROOT` in the host half. */
    const API = "/api/github-studio";

    //#region styles
    const CSS = `
.ghs-root{height:100%;overflow:auto;box-sizing:border-box;padding:18px 22px 40px;font-size:14px;color:var(--dsw-alias-label-primary,#e6e6e6);background:var(--dsw-specific-sidebar-fill,transparent)}
.ghs-head{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:14px}
.ghs-title{font-size:19px;font-weight:600;margin:0}
.ghs-tabs{display:flex;gap:4px;border-bottom:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.28));margin-bottom:16px;flex-wrap:wrap}
.ghs-tab{appearance:none;background:none;border:none;border-bottom:2px solid transparent;padding:8px 12px;font-size:14px;cursor:pointer;color:inherit;opacity:.72}
.ghs-tab[data-active=true]{opacity:1;border-bottom-color:var(--dsw-alias-brand-primary,#4c8dff);font-weight:600}
.ghs-card{border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.28));border-radius:10px;padding:14px;margin-bottom:14px;background:var(--dsw-alias-bg-l1,rgba(128,128,128,.06))}
.ghs-row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.ghs-col{display:flex;flex-direction:column;gap:10px}
.ghs-grow{flex:1 1 220px;min-width:0}
.ghs-btn{appearance:none;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.4));background:var(--dsw-alias-bg-l2,rgba(128,128,128,.14));color:inherit;border-radius:7px;padding:6px 12px;font-size:13px;cursor:pointer;white-space:nowrap}
.ghs-btn:hover:not(:disabled){border-color:var(--dsw-alias-brand-primary,#4c8dff)}
.ghs-btn:disabled{opacity:.45;cursor:default}
.ghs-btn[data-kind=primary]{background:var(--dsw-alias-brand-primary,#4c8dff);border-color:transparent;color:#fff;font-weight:600}
.ghs-btn[data-kind=danger]{border-color:#c0463b;color:#e06a5f}
.ghs-input,.ghs-textarea,.ghs-select{box-sizing:border-box;width:100%;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.4));border-radius:7px;background:var(--dsw-alias-bg-l1,rgba(0,0,0,.16));color:inherit;padding:6px 9px;font-size:13px;font-family:inherit}
.ghs-textarea{min-height:70px;resize:vertical}
.ghs-mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;white-space:pre-wrap;word-break:break-word;margin:0}
.ghs-scroll{max-height:420px;overflow:auto;border-radius:8px;background:var(--dsw-alias-bg-l1,rgba(0,0,0,.16));padding:10px}
.ghs-list{border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.24));border-radius:9px;overflow:hidden}
.ghs-item{display:flex;gap:10px;align-items:flex-start;padding:10px 12px;border-bottom:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.18));cursor:pointer}
.ghs-item:last-child{border-bottom:none}
.ghs-item:hover{background:var(--dsw-alias-bg-l2,rgba(128,128,128,.1))}
.ghs-item[data-active=true]{background:var(--dsw-alias-bg-l2,rgba(76,141,255,.14))}
.ghs-name{font-weight:600;word-break:break-all}
.ghs-muted{opacity:.66;font-size:12.5px}
.ghs-badge{display:inline-block;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.4));border-radius:999px;padding:1px 8px;font-size:11.5px;opacity:.85;white-space:nowrap}
.ghs-badge[data-tone=warn]{border-color:#c99a2e;color:#e0b64c}
.ghs-badge[data-tone=ok]{border-color:#3f9e63;color:#66c489}
.ghs-badge[data-tone=err]{border-color:#c0463b;color:#e06a5f}
.ghs-avatar{border-radius:50%;width:34px;height:34px;flex:0 0 auto}
.ghs-banner{border-radius:8px;padding:9px 12px;margin-bottom:12px;font-size:13px;border:1px solid}
.ghs-banner[data-tone=err]{border-color:#c0463b;background:rgba(192,70,59,.14)}
.ghs-banner[data-tone=ok]{border-color:#3f9e63;background:rgba(63,158,99,.14)}
.ghs-banner[data-tone=info]{border-color:var(--dsw-alias-border-l2,rgba(128,128,128,.4));background:rgba(128,128,128,.1)}
.ghs-add{color:#66c489}.ghs-del{color:#e06a5f}.ghs-hunk{color:#58a6ff;opacity:.9}
.ghs-patch{background:var(--dsw-alias-bg-l1,rgba(0,0,0,.2));border-radius:8px;padding:8px;overflow:auto;max-height:360px;margin:6px 0 0}
.ghs-kv{display:grid;grid-template-columns:auto 1fr;gap:4px 14px;font-size:13px}
.ghs-kv dt{opacity:.66}
.ghs-kv dd{margin:0;word-break:break-all}
.ghs-empty{opacity:.6;padding:16px;text-align:center;font-size:13px}
.ghs-chip{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.32));border-radius:999px;padding:3px 10px;font-size:12.5px}
.ghs-browse{max-height:230px;overflow:auto;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.24));border-radius:8px;margin-top:6px}
.ghs-dir{display:flex;gap:8px;align-items:center;padding:6px 10px;cursor:pointer;font-size:13px;border-bottom:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.12))}
.ghs-dir:last-child{border-bottom:none}
.ghs-dir:hover{background:var(--dsw-alias-bg-l2,rgba(128,128,128,.1))}
.ghs-dir-name{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ghs-steps{margin:6px 0 0;padding-left:18px;font-size:13px}
.ghs-steps li{margin:2px 0}
.ghs-stage{display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:13px}
.ghs-dot{width:9px;height:9px;border-radius:50%;background:var(--dsw-alias-border-l2,rgba(128,128,128,.5))}
.ghs-dot[data-on=true]{background:var(--dsw-alias-brand-primary,#4c8dff)}
.ghs-dot[data-done=true]{background:#3f9e63}
.ghs-check{display:flex;align-items:center;gap:8px;font-size:13px;cursor:pointer}
.ghs-root a{color:var(--dsw-alias-brand-primary,#6aa6ff)}
`;

    /** Inject the stylesheet once per document. */
    function ensureStyles() {
      if (typeof document === "undefined") return;
      if (document.getElementById("ghs-styles") !== null) return;
      const style = document.createElement("style");
      style.id = "ghs-styles";
      style.textContent = CSS;
      document.head.appendChild(style);
    }
    //#endregion

    //#region helpers
    /** Join class names, dropping falsy entries. */
    const cx = (...parts) => parts.filter(Boolean).join(" ");

    /** Compact number formatting for star and download counts. */
    function compact(value) {
      const n = Number(value ?? 0);
      if (!Number.isFinite(n)) return "0";
      if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
      if (n >= 1e3) return `${(n / 1e3).toFixed(1)}k`;
      return String(n);
    }

    /** Render a date as a short relative age. */
    function ago(iso) {
      if (typeof iso !== "string" || iso === "") return "";
      const then = Date.parse(iso);
      if (Number.isNaN(then)) return "";
      const seconds = Math.max(0, Math.round((Date.now() - then) / 1000));
      if (seconds < 60) return "刚刚";
      const minutes = Math.round(seconds / 60);
      if (minutes < 60) return `${minutes} 分钟前`;
      const hours = Math.round(minutes / 60);
      if (hours < 24) return `${hours} 小时前`;
      const days = Math.round(hours / 24);
      if (days < 31) return `${days} 天前`;
      const months = Math.round(days / 30);
      if (months < 12) return `${months} 个月前`;
      return `${Math.round(months / 12)} 年前`;
    }

    /** Split one unified diff into renderable lines. */
    function diffLines(text) {
      return String(text ?? "").split("\n");
    }

    /** Colour one diff line by its leading marker. */
    function diffLineClass(line) {
      if (line.startsWith("+++") || line.startsWith("---")) return "ghs-muted";
      if (line.startsWith("@@")) return "ghs-hunk";
      if (line.startsWith("+")) return "ghs-add";
      if (line.startsWith("-")) return "ghs-del";
      if (line.startsWith("diff --git") || line.startsWith("index ")) return "ghs-muted";
      return undefined;
    }
    //#endregion

    //#region folder helpers
    /** Segments of a Windows or POSIX path, used by the breadcrumb. */
    function pathSegments(path) {
      const parts = String(path ?? "").split(/[\\/]/).filter((part) => part !== "");
      if (/^[A-Za-z]:$/u.test(parts[0] ?? "")) {
        const drive = parts.shift();
        return [{ label: `${drive}\\`, path: `${drive}\\` }, ...parts.map((part, index, list) => ({
          label: part,
          path: `${drive}\\${list.slice(0, index + 1).join("\\")}`,
        }))];
      }
      const leading = String(path ?? "").startsWith("/");
      return parts.map((part, index) => ({
        label: part,
        path: `${leading ? "/" : ""}${parts.slice(0, index + 1).join("/")}`,
      }));
    }

    /** Last segment of a path, for compact labels. */
    function folderName(path) {
      const parts = String(path ?? "").split(/[\\/]/).filter((part) => part !== "");
      return parts.length === 0 ? String(path ?? "") : parts[parts.length - 1];
    }

    /** Join a folder and a child name with the separator the folder already uses. */
    function joinPath(dir, name) {
      const base = String(dir ?? "");
      if (base === "") return name;
      const sep = base.includes("\\") || /^[A-Za-z]:$/u.test(base) ? "\\" : "/";
      return base.endsWith("\\") || base.endsWith("/") ? `${base}${name}` : `${base}${sep}${name}`;
    }

    /**
     * Ask the desktop shell for the native folder dialog first (Electron owns
     * it through `window.__DSH_DESKTOP_PICK_DIRECTORY__`), then macOS's preload
     * bridge, and report `null` when neither exists so the caller can fall back
     * to the in-page browser.
     */
    async function pickFolderNative() {
      const native = globalThis.__DSH_DESKTOP_PICK_DIRECTORY__;
      if (typeof native === "function") {
        try {
          const picked = await native();
          if (picked === undefined || picked === null) return null;
          return { path: String(picked), via: "dialog" };
        } catch {
          /* fall through to the preload bridge, then to the browser */
        }
      }
      const preload = globalThis.__DSH_DIRECTORY_PICKER__;
      if (preload !== undefined && typeof preload.pick === "function") {
        try {
          const picked = await preload.pick();
          if (picked === undefined || picked === null) return null;
          return { path: String(picked), via: "dialog" };
        } catch {
          return null;
        }
      }
      return null;
    }

    /** Format a timestamp as a wall-clock time for the edit history. */
    function clockTime(iso) {
      if (typeof iso !== "string" || iso === "") return "";
      const date = new Date(iso);
      if (Number.isNaN(date.getTime())) return "";
      return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
    }
    //#endregion

    //#region api client
    /** Error carrying the HTTP status the panel renders inline. */
    class ApiError extends Error {
      constructor(status, message) {
        super(message);
        this.name = "ApiError";
        this.status = status;
      }
    }

    /** One JSON call against the plugin's own route family. */
    async function request(path, { method = "GET", query, body } = {}) {
      let url = API + path;
      if (query !== undefined) {
        const search = new URLSearchParams();
        for (const [key, value] of Object.entries(query)) {
          if (value === undefined || value === null || value === "") continue;
          search.set(key, String(value));
        }
        const rendered = search.toString();
        if (rendered !== "") url += `?${rendered}`;
      }
      let response;
      try {
        response = await fetch(url, {
          method,
          headers: body === undefined ? undefined : { "content-type": "application/json" },
          body: body === undefined ? undefined : JSON.stringify(body),
        });
      } catch (cause) {
        throw new ApiError(0, `无法连接插件路由：${cause instanceof Error ? cause.message : String(cause)}`);
      }
      const text = await response.text();
      let payload = null;
      try {
        payload = text === "" ? null : JSON.parse(text);
      } catch {
        payload = null;
      }
      if (!response.ok) {
        const message = payload !== null && typeof payload.error === "string" ? payload.error : `HTTP ${response.status}`;
        throw new ApiError(response.status, message);
      }
      return payload;
    }
    //#endregion

    //#region primitives
    const Button = ({ children, kind, ...rest }) =>
      h("button", { type: "button", className: "ghs-btn", "data-kind": kind, ...rest }, children);

    const Input = (props) => h("input", { className: "ghs-input", spellCheck: false, ...props });

    const Textarea = (props) => h("textarea", { className: "ghs-textarea", spellCheck: false, ...props });

    const Select = ({ options, ...rest }) =>
      h(
        "select",
        { className: "ghs-select", ...rest },
        options.map((option) => h("option", { key: option.value, value: option.value }, option.label)),
      );

    const Banner = ({ tone = "info", children }) =>
      children === null || children === undefined || children === "" ? null : h("div", { className: "ghs-banner", "data-tone": tone }, children);

    const Spinner = ({ label = "加载中…" }) => h("div", { className: "ghs-empty" }, label);

    const Empty = ({ children }) => h("div", { className: "ghs-empty" }, children);

    const Badge = ({ tone, children }) => h("span", { className: "ghs-badge", "data-tone": tone }, children);

    /** A label + control pair used by every settings row. */
    const Field = ({ label, hint, children }) =>
      h(
        "label",
        { className: "ghs-col", style: { gap: 4 } },
        h("span", { className: "ghs-muted" }, label),
        children,
        hint === undefined ? null : h("span", { className: "ghs-muted" }, hint),
      );

    /** One repository line, shared by every list in the panel. */
    const RepoRow = ({ repo, active, onClick, right }) =>
      h(
        "div",
        { className: "ghs-item", "data-active": active === true, onClick },
        h("div", { className: "ghs-grow" },
          h("div", { className: "ghs-row", style: { gap: 8 } },
            h("span", { className: "ghs-name" }, repo.fullName ?? repo.name ?? repo.path),
            repo.private === true ? h(Badge, null, "私有") : null,
            repo.archived === true ? h(Badge, { tone: "warn" }, "归档") : null,
          ),
          h("div", { className: "ghs-muted" }, repo.description ?? repo.lastCommitSubject ?? repo.path ?? ""),
          h("div", { className: "ghs-muted", style: { marginTop: 3 } },
            repo.stars !== undefined ? `★ ${compact(repo.stars)}` : null,
            repo.forks !== undefined ? ` · ⑂ ${compact(repo.forks)}` : null,
            repo.openIssues ? ` · issues ${compact(repo.openIssues)}` : null,
            repo.language ? ` · ${repo.language}` : null,
            repo.updatedAt ? ` · 更新于 ${ago(repo.updatedAt)}` : null,
            repo.branch !== undefined ? ` · ${repo.branch}` : null,
            repo.dirty ? ` · ${repo.dirty} 处改动` : null,
            repo.ahead ? ` · ↑${repo.ahead}` : null,
            repo.behind ? ` · ↓${repo.behind}` : null,
          ),
        ),
        right ?? null,
      );
    //#endregion

    //#region diff view
    /** A colourised unified diff. */
    const DiffView = ({ text, empty = "没有差异。" }) => {
      if (typeof text !== "string" || text.trim() === "") return h(Empty, null, empty);
      return h(
        "pre",
        { className: "ghs-mono ghs-scroll" },
        diffLines(text).map((line, index) =>
          h("div", { key: index, className: diffLineClass(line) }, line === "" ? " " : line),
        ),
      );
    };
    //#endregion

    //#region repo detail
    /** Repository detail: metadata, branches, commits, README, clone. */
    function RepoDetail({ full, onClone, onClose }) {
      const [detail, setDetail] = react.useState(null);
      const [readme, setReadme] = react.useState(null);
      const [error, setError] = react.useState(null);
      const [busy, setBusy] = react.useState(false);
      const [showReadme, setShowReadme] = react.useState(false);
      const [cloneDir, setCloneDir] = react.useState("");

      react.useEffect(() => {
        let cancelled = false;
        setError(null);
        setDetail(null);
        setReadme(null);
        setShowReadme(false);
        request("/repo", { query: { full } })
          .then((value) => {
            if (!cancelled) setDetail(value);
          })
          .catch((cause) => {
            if (!cancelled) setError(cause.message);
          });
        return () => {
          cancelled = true;
        };
      }, [full]);

      const loadReadme = () => {
        setShowReadme(true);
        if (readme !== null) return;
        request("/readme", { query: { full } })
          .then((value) => setReadme(value.text))
          .catch((cause) => setReadme(`读取 README 失败：${cause.message}`));
      };

      if (error !== null) return h(Banner, { tone: "err" }, error);
      if (detail === null) return h(Spinner, null);
      const repo = detail.repo;

      return h(
        "div",
        { className: "ghs-col" },
        h("div", { className: "ghs-row" },
          h("strong", { className: "ghs-grow", style: { fontSize: 16 } }, repo.fullName),
          h(Button, { onClick: () => window.open(repo.htmlUrl, "_blank", "noopener") }, "在浏览器打开"),
          h(Button, { onClick: onClose }, "关闭"),
        ),
        repo.description === null ? null : h("div", { className: "ghs-muted" }, repo.description),
        h("div", { className: "ghs-row" },
          h(Badge, null, `★ ${compact(repo.stars)}`),
          h(Badge, null, `⑂ ${compact(repo.forks)}`),
          h(Badge, null, `issues ${compact(repo.openIssues)}`),
          repo.language === null ? null : h(Badge, null, repo.language),
          repo.license === null ? null : h(Badge, null, repo.license),
          repo.defaultBranch === null ? null : h(Badge, null, `默认分支 ${repo.defaultBranch}`),
          h(Badge, { tone: "ok" }, `更新于 ${ago(repo.updatedAt)}`),
        ),
        h("div", { className: "ghs-card" },
          h("div", { className: "ghs-muted", style: { marginBottom: 6 } }, "克隆到本地（需先在「设置」里配置根目录）"),
          h("div", { className: "ghs-row" },
            h("div", { className: "ghs-grow" }, h(Input, { value: cloneDir, placeholder: "目标目录（留空用第一个根目录）", onChange: (event) => setCloneDir(event.target.value) })),
            h(Button, {
              kind: "primary",
              disabled: busy,
              onClick: async () => {
                setBusy(true);
                setError(null);
                try {
                  await onClone(full, cloneDir);
                } catch (cause) {
                  setError(cause.message);
                } finally {
                  setBusy(false);
                }
              },
            }, busy ? "克隆中…" : "克隆"),
          ),
        ),
        h("div", { className: "ghs-row", style: { alignItems: "flex-start" } },
          h("div", { className: "ghs-card ghs-grow" },
            h("div", { className: "ghs-muted" }, `分支 (${detail.branches.length})`),
            h("div", { className: "ghs-scroll", style: { maxHeight: 180 } },
              detail.branches.length === 0 ? h(Empty, null, "无") : detail.branches.map((branch) =>
                h("div", { key: branch.name, className: "ghs-mono" }, `${branch.name}  ${(branch.sha ?? "").slice(0, 7)}`),
              ),
            ),
          ),
          h("div", { className: "ghs-card ghs-grow" },
            h("div", { className: "ghs-muted" }, `最近提交 (${detail.commits.length})`),
            h("div", { className: "ghs-scroll", style: { maxHeight: 180 } },
              detail.commits.length === 0 ? h(Empty, null, "无") : detail.commits.map((commit) =>
                h("div", { key: commit.sha, style: { marginBottom: 6 } },
                  h("div", null, commit.subject),
                  h("div", { className: "ghs-muted" }, `${commit.short} · ${commit.author ?? ""} · ${ago(commit.date)}`),
                ),
              ),
            ),
          ),
        ),
        h("div", { className: "ghs-card" },
          h("div", { className: "ghs-row" },
            h("div", { className: "ghs-grow ghs-muted" }, "README"),
            h(Button, { onClick: loadReadme }, showReadme ? "重新读取" : "显示 README"),
          ),
          showReadme === true ? (readme === null ? h(Spinner, null) : h("pre", { className: "ghs-mono ghs-scroll", style: { maxHeight: 420, marginTop: 8 } }, readme)) : null,
        ),
      );
    }
    //#endregion

    //#region repos tab
    /** Account summary, the user's repositories, and the local repository list. */
    function ReposTab({ status, refresh, onOpenRepo, onUseForCommit }) {
      const [repos, setRepos] = react.useState(null);
      const [error, setError] = react.useState(null);
      const [filter, setFilter] = react.useState("");
      const [page, setPage] = react.useState(1);
      const [busy, setBusy] = react.useState(false);

      const load = react.useCallback((nextPage) => {
        if (status === null || status.authenticated !== true) {
          setRepos([]);
          return;
        }
        setBusy(true);
        setError(null);
        request("/repos", { query: { page: nextPage, perPage: 30 } })
          .then((value) => setRepos(value.repos))
          .catch((cause) => setError(cause.message))
          .finally(() => setBusy(false));
      }, [status]);

      react.useEffect(() => {
        load(page);
      }, [load, page]);

      const shown = (repos ?? []).filter((repo) => filter === "" || repo.fullName.toLowerCase().includes(filter.toLowerCase()));

      return h(
        "div",
        { className: "ghs-col" },
        h(Banner, { tone: "err" }, error),
        status !== null && status.authenticated !== true
          ? h(Banner, { tone: "info" }, "尚未登录 GitHub。到「设置」页填入 Personal Access Token 后即可管理仓库。")
          : null,
        h("div", { className: "ghs-card" },
          h("div", { className: "ghs-row" },
            h("div", { className: "ghs-grow" }, h(Input, { value: filter, placeholder: "过滤仓库名…", onChange: (event) => setFilter(event.target.value) })),
            h(Button, { onClick: () => load(page), disabled: busy }, busy ? "刷新中…" : "刷新"),
            h(Button, { onClick: () => setPage((current) => Math.max(1, current - 1)), disabled: page === 1 }, "上一页"),
            h("span", { className: "ghs-muted" }, `第 ${page} 页`),
            h(Button, { onClick: () => setPage((current) => current + 1), disabled: (repos ?? []).length < 30 }, "下一页"),
          ),
          repos === null ? h(Spinner, null) : shown.length === 0 ? h(Empty, null, status?.authenticated === true ? "没有匹配的仓库。" : "登录后这里会列出你的仓库。") : h("div", { className: "ghs-list", style: { marginTop: 10 } },
            shown.map((repo) => h(RepoRow, { key: repo.fullName, repo, onClick: () => onOpenRepo(repo.fullName) })),
          ),
        ),
        h("div", { className: "ghs-card" },
          h("div", { className: "ghs-row" },
            h("div", { className: "ghs-grow" }, h("strong", null, "本地仓库")),
            h(Button, { onClick: () => refresh() }, "重新扫描"),
          ),
          h("div", { className: "ghs-muted", style: { margin: "6px 0" } },
            status === null || (status.roots ?? []).length === 0
              ? "尚未配置根目录，正在扫描默认位置。到「设置」页添加你的代码目录。"
              : `根目录：${status.roots.join("  ·  ")}`,
          ),
          h(LocalRepoList, { onUseForCommit }),
        ),
      );
    }

    /** The scanned local working trees, each with a shortcut into the commit tab. */
    function LocalRepoList({ onUseForCommit }) {
      const [repos, setRepos] = react.useState(null);
      const [error, setError] = react.useState(null);
      const [busy, setBusy] = react.useState(false);

      const scan = react.useCallback(() => {
        setBusy(true);
        setError(null);
        request("/local")
          .then((value) => setRepos(value.repos))
          .catch((cause) => setError(cause.message))
          .finally(() => setBusy(false));
      }, []);

      react.useEffect(() => {
        scan();
      }, [scan]);

      if (busy && repos === null) return h(Spinner, { label: "扫描本地仓库…" });
      if (error !== null) return h(Banner, { tone: "err" }, error);
      if ((repos ?? []).length === 0) return h(Empty, null, "没有找到 git 仓库。请在「设置」里添加根目录后重新扫描。");

      return h("div", { className: "ghs-list" },
        repos.map((repo) =>
          h(RepoRow, {
            key: repo.path,
            repo,
            right: h(Button, { onClick: (event) => { event.stopPropagation(); onUseForCommit(repo.path); } }, "提交"),
          }),
        ),
      );
    }
    //#endregion

    //#region commit tab
    /** Working tree, diff, commit, push. */
    function CommitTab({ status, initialRepo }) {
      const [repo, setRepo] = react.useState(initialRepo ?? "");
      const [state, setState] = react.useState(null);
      const [diff, setDiff] = react.useState("");
      const [message, setMessage] = react.useState("");
      const [output, setOutput] = react.useState(null);
      const [error, setError] = react.useState(null);
      const [busy, setBusy] = react.useState(false);
      const [remote, setRemote] = react.useState("origin");
      const [setUpstream, setSetUpstream] = react.useState(false);

      react.useEffect(() => {
        if (initialRepo !== undefined && initialRepo !== "") setRepo(initialRepo);
      }, [initialRepo]);

      const refresh = react.useCallback(async (target) => {
        const path = target ?? repo;
        if (path === "") return;
        setBusy(true);
        setError(null);
        try {
          const value = await request("/git/status", { query: { repo: path } });
          setState(value);
          setRepo(value.repo);
          const diffValue = await request("/git/diff", { query: { repo: value.repo } });
          setDiff(diffValue.text);
        } catch (cause) {
          setState(null);
          setError(cause.message);
        } finally {
          setBusy(false);
        }
      }, [repo]);

      const run = async (label, fn) => {
        setBusy(true);
        setError(null);
        setOutput(null);
        try {
          const value = await fn();
          setOutput(`${label}\n${value.output ?? "完成"}`);
          await refresh();
        } catch (cause) {
          setError(`${label} 失败：${cause.message}`);
        } finally {
          setBusy(false);
        }
      };

      const changes = state === null ? [] : [
        ...state.status.staged.map((entry) => ({ ...entry, group: "已暂存" })),
        ...state.status.unstaged.map((entry) => ({ ...entry, group: "未暂存" })),
        ...state.status.untracked.map((entry) => ({ ...entry, group: "新文件" })),
        ...state.status.conflicted.map((entry) => ({ ...entry, group: "冲突" })),
      ];

      return h(
        "div",
        { className: "ghs-col" },
        h(Banner, { tone: "err" }, error),
        h("div", { className: "ghs-card" },
          h("div", { className: "ghs-row" },
            h("div", { className: "ghs-grow" }, h(Input, { value: repo, placeholder: "本地仓库绝对路径，例如 D:\\code\\my-project", onChange: (event) => setRepo(event.target.value) })),
            h(Button, { kind: "primary", disabled: busy, onClick: () => refresh() }, busy ? "处理中…" : "读取状态"),
            h(Button, { disabled: busy, onClick: () => run("已拉取", () => request("/git/pull", { method: "POST", body: { repo, remote } })) }, "Pull"),
            h(Button, { disabled: busy, onClick: () => run("已获取", () => request("/git/fetch", { method: "POST", body: { repo, remote } })) }, "Fetch"),
          ),
          status !== null && (status.recentRepos ?? []).length > 0
            ? h("div", { className: "ghs-row", style: { marginTop: 8 } },
              h("span", { className: "ghs-muted" }, "最近："),
              status.recentRepos.slice(0, 6).map((entry) =>
                h(Button, { key: entry, onClick: () => { setRepo(entry); refresh(entry); } }, entry.split(/[\\/]/).filter(Boolean).pop()),
              ),
            )
            : null,
        ),
        state === null
          ? h(Empty, null, "填入或选择仓库路径后点击「读取状态」。")
          : h(
            "div",
            { className: "ghs-col" },
            h("div", { className: "ghs-card" },
              h("div", { className: "ghs-row" },
                h(Badge, null, `分支 ${state.status.branch ?? "(detached)"}`),
                state.status.upstream === null ? h(Badge, { tone: "warn" }, "未设置上游") : h(Badge, null, `上游 ${state.status.upstream}`),
                h(Badge, null, `领先 ${state.status.ahead}`),
                h(Badge, null, `落后 ${state.status.behind}`),
                h(Badge, { tone: changes.length > 0 ? "warn" : "ok" }, changes.length > 0 ? `${changes.length} 处改动` : "工作区干净"),
              ),
              state.remotes.length === 0
                ? h(Banner, { tone: "info" }, "该仓库没有配置 remote，推送前需要先添加（下方「remote」）。")
                : h("div", { className: "ghs-muted", style: { marginTop: 6 } }, state.remotes.map((entry) => `${entry.name} → ${entry.push ?? entry.fetch ?? ""}`).join("   ")),
            ),
            h("div", { className: "ghs-card" },
              h("div", { className: "ghs-muted" }, "改动文件"),
              changes.length === 0
                ? h(Empty, null, "没有改动。")
                : h("div", { className: "ghs-list", style: { marginTop: 6 } },
                  changes.map((entry, index) =>
                    h("div", { key: `${entry.group}-${entry.path}-${index}`, className: "ghs-item", style: { cursor: "default" } },
                      h("div", { className: "ghs-grow ghs-mono" }, entry.path),
                      h(Badge, { tone: entry.group === "冲突" ? "err" : entry.group === "新文件" ? "warn" : undefined }, entry.group),
                    ),
                  ),
                ),
            ),
            h("div", { className: "ghs-card" },
              h("div", { className: "ghs-row" },
                h("div", { className: "ghs-grow" }, h("strong", null, "差异")),
                h(Button, { onClick: () => refresh() }, "刷新差异"),
              ),
              h(DiffView, { text: diff }),
            ),
            h("div", { className: "ghs-card" },
              h("div", { className: "ghs-col" },
                h(Field, { label: "提交信息" }, h(Textarea, { value: message, placeholder: "描述这次改动…", onChange: (event) => setMessage(event.target.value) })),
                h("div", { className: "ghs-row" },
                  h(Button, {
                    kind: "primary",
                    disabled: busy || message.trim() === "",
                    onClick: async () => {
                      setBusy(true);
                      setError(null);
                      setOutput(null);
                      try {
                        const value = await request("/git/commit", { method: "POST", body: { repo, message } });
                        setOutput(`已提交 ${value.stagedFiles.length} 个文件\n${value.output}`);
                        setMessage("");
                        await refresh();
                      } catch (cause) {
                        setError(`提交失败：${cause.message}`);
                      } finally {
                        setBusy(false);
                      }
                    },
                  }, "提交"),
                  h("span", { className: "ghs-muted" }, "提交会先暂存全部改动（git add -A）"),
                ),
              ),
            ),
            h("div", { className: "ghs-card" },
              h("div", { className: "ghs-muted", style: { marginBottom: 6 } }, "推送到 GitHub"),
              h("div", { className: "ghs-row" },
                h("div", { style: { width: 150 } }, h(Input, { value: remote, placeholder: "remote", onChange: (event) => setRemote(event.target.value) })),
                h("label", { className: "ghs-row", style: { gap: 6 } },
                  h("input", { type: "checkbox", checked: setUpstream, onChange: (event) => setSetUpstream(event.target.checked) }),
                  h("span", { className: "ghs-muted" }, "设置上游 (--set-upstream)"),
                ),
                h(Button, {
                  kind: "primary",
                  disabled: busy,
                  onClick: () => run("已推送", () => request("/git/push", { method: "POST", body: { repo, remote, setUpstream } })),
                }, "推送"),
              ),
            ),
            h("div", { className: "ghs-card" },
              h("div", { className: "ghs-muted" }, "设置 remote（remote 名称 + git URL）"),
              h(RemoteRow, { repo, onDone: (text) => { setOutput(text); refresh(); } }),
            ),
            output === null ? null : h("div", { className: "ghs-card" }, h("pre", { className: "ghs-mono ghs-scroll" }, output)),
          ),
      );
    }

    /** Set or create a git remote in one line. */
    function RemoteRow({ repo, onDone }) {
      const [name, setName] = react.useState("origin");
      const [url, setUrl] = react.useState("");
      const [error, setError] = react.useState(null);
      return h("div", { className: "ghs-col", style: { marginTop: 6 } },
        h(Banner, { tone: "err" }, error),
        h("div", { className: "ghs-row" },
          h("div", { style: { width: 130 } }, h(Input, { value: name, onChange: (event) => setName(event.target.value) })),
          h("div", { className: "ghs-grow" }, h(Input, { value: url, placeholder: "git@github.com:owner/repo.git", onChange: (event) => setUrl(event.target.value) })),
          h(Button, {
            disabled: url.trim() === "",
            onClick: async () => {
              setError(null);
              try {
                const value = await request("/git/remote", { method: "POST", body: { repo, name, url } });
                setUrl("");
                onDone(`remote ${value.remote} → ${value.url}`);
              } catch (cause) {
                setError(cause.message);
              }
            },
          }, "保存 remote"),
        ),
      );
    }
    //#endregion

    //#region publish tab
    /** The stages the host reports while a publish runs, in order. */
    const PUBLISH_STAGES = [
      { id: "preparing", label: "准备本地仓库" },
      { id: "committing", label: "创建初始提交" },
      { id: "creating", label: "在 GitHub 创建仓库" },
      { id: "pushing", label: "推送代码" },
      { id: "done", label: "完成" },
    ];

    /** Human label for one publish stage id. */
    function stageLabel(id) {
      const found = PUBLISH_STAGES.find((entry) => entry.id === id);
      return found === undefined ? id : found.label;
    }

    /** The ordered stage strip shown while a publish runs. */
    function StageStrip({ stage }) {
      const order = (id) => PUBLISH_STAGES.findIndex((entry) => entry.id === id);
      const current = order(stage);
      return h(
        "div",
        { className: "ghs-stage" },
        PUBLISH_STAGES.filter((entry) => entry.id !== "done").map((entry) => {
          const index = order(entry.id);
          return h(
            "span",
            { key: entry.id, className: "ghs-row", style: { gap: 6 } },
            h("span", { className: "ghs-dot", "data-on": index === current, "data-done": current > index }),
            h("span", { className: index === current ? undefined : "ghs-muted" }, entry.label),
          );
        }),
      );
    }

    /**
     * The in-page folder chooser, used when the desktop shell offers no native
     * dialog (plain Web session). Reads directories from the host route.
     */
    function FolderBrowser({ startDir, onPick, onClose }) {
      const [listing, setListing] = react.useState(null);
      const [error, setError] = react.useState(null);
      const [busy, setBusy] = react.useState(false);
      const [typed, setTyped] = react.useState(startDir ?? "");

      const load = react.useCallback(async (dir) => {
        setBusy(true);
        setError(null);
        try {
          const value = await request("/fs/list", { query: { dir } });
          setListing(value);
          setTyped(value.current);
        } catch (cause) {
          setError(cause.message);
        } finally {
          setBusy(false);
        }
      }, []);

      react.useEffect(() => {
        load(startDir ?? "");
      }, [load, startDir]);

      const segments = listing === null ? [] : pathSegments(listing.current);
      return h(
        "div",
        { className: "ghs-col", style: { gap: 8 } },
        h(Banner, { tone: "err" }, error),
        h("div", { className: "ghs-row" },
          h("div", { className: "ghs-grow ghs-mono", style: { overflow: "hidden", textOverflow: "ellipsis" } },
            segments.length === 0 ? (listing?.current ?? "") : segments.map((segment, index) =>
              h("span", { key: segment.path },
                index > 0 ? h("span", { className: "ghs-muted" }, " › ") : null,
                h("a", { href: "#", onClick: (event) => { event.preventDefault(); load(segment.path); } }, segment.label),
              ),
            ),
          ),
          h(Button, { disabled: busy || listing === null || listing.parent === null, onClick: () => load(listing.parent) }, "上一级"),
          h(Button, { disabled: busy, onClick: () => load(listing?.home ?? "") }, "主目录"),
          h(Button, { onClick: onClose }, "收起"),
        ),
        h("div", { className: "ghs-browse" },
          listing === null
            ? h(Empty, null, busy ? "读取中…" : "选择目录")
            : listing.entries.length === 0
              ? h(Empty, null, "这个目录下没有子文件夹。")
              : listing.entries.map((entry) =>
                h("div", { key: entry.path, className: "ghs-dir", onClick: () => load(entry.path) },
                  h("span", null, "📁"),
                  h("span", { className: "ghs-dir-name" }, entry.name),
                  h("span", { className: "ghs-muted" }, "›"),
                ),
              ),
        ),
        listing === null
          ? null
          : h("div", { className: "ghs-row" },
            h("span", { className: "ghs-muted" }, "当前目录："),
            h("span", { className: "ghs-mono ghs-grow" }, listing.current),
            h(Button, { kind: "primary", disabled: busy, onClick: () => onPick(listing.current) }, "选择这个文件夹"),
          ),
      );
    }

    /**
     * 发布: pick a local folder and turn it into a new GitHub repository.
     *
     * The flow is one form. "检查" reads the folder and the destination without
     * writing anything; "发布" runs git init / first commit / repo create / push
     * on the host as a job, and the panel polls that job for its stage.
     */
    function PublishTab({ status, onOpenRepo }) {
      const [dir, setDir] = react.useState("");
      const [browse, setBrowse] = react.useState(false);
      const [name, setName] = react.useState("");
      const [owner, setOwner] = react.useState("");
      const [description, setDescription] = react.useState("");
      const [isPrivate, setIsPrivate] = react.useState(false);
      const [branch, setBranch] = react.useState("main");
      const [protocol, setProtocol] = react.useState("https");
      const [commitMessage, setCommitMessage] = react.useState("");
      const [preview, setPreview] = react.useState(null);
      const [error, setError] = react.useState(null);
      const [notice, setNotice] = react.useState(null);
      const [busy, setBusy] = react.useState(false);
      const [job, setJob] = react.useState(null);
      const [localInit, setLocalInit] = react.useState(null);

      /** Fill the form defaults a fresh inspection reports. */
      const applyPreview = (value) => {
        setPreview(value);
        if (name === "" && value.detectedName !== undefined) setName(value.detectedName);
        if (value.branch !== null && value.branch !== undefined && value.branch !== "HEAD") setBranch(value.branch);
      };

      /** Reset the form when a different folder is chosen. */
      const chooseFolder = (path) => {
        setDir(path);
        setName("");
        setPreview(null);
        setError(null);
        setNotice(null);
        setLocalInit(null);
      };

      const inspect = async (overrides = {}) => {
        const target = overrides.dir ?? dir;
        if (target.trim() === "") {
          setError("请先选择要发布的文件夹");
          return null;
        }
        setBusy(true);
        setError(null);
        setNotice(null);
        try {
          const value = await request("/publish/preview", {
            method: "POST",
            body: {
              dir: target,
              name: overrides.name ?? name,
              owner,
              branch,
            },
          });
          applyPreview({ ...value, ...overrides });
          // The host answers with the name it actually validated, so the field
          // always shows what the next request will send.
          if (value.name !== undefined && value.name !== "") setName(value.name);
          return value;
        } catch (cause) {
          setPreview(null);
          setError(cause.message);
          return null;
        } finally {
          setBusy(false);
        }
      };

      const pickFolder = async () => {
        setError(null);
        const picked = await pickFolderNative();
        if (picked === null) {
          setBrowse(true);
          return;
        }
        chooseFolder(picked.path);
      };

      /** Poll one publish job until it settles. */
      const pollJob = async (id) => {
        for (let attempt = 0; attempt < 240; attempt += 1) {
          let value;
          try {
            value = await request("/publish/job", { query: { id } });
          } catch (cause) {
            setError(cause.message);
            return null;
          }
          setJob(value);
          if (value.running !== true) return value;
          await new Promise((resolve) => setTimeout(resolve, 1200));
        }
        return null;
      };

      const runPublish = async () => {
        if (preview !== null && preview.warnOverwrite === true && globalThis.confirm !== undefined) {
          const ok = globalThis.confirm(preview.overwriteDetail ?? "GitHub 上已有同名分支，继续会覆盖它。");
          if (!ok) return;
        }
        setBusy(true);
        setError(null);
        setNotice(null);
        setJob(null);
        try {
          const started = await request("/publish/commit", {
            method: "POST",
            body: { dir, name, owner, description, private: isPrivate, branch, protocol, commitMessage },
          });
          setJob(started);
          const settled = await pollJob(started.id);
          if (settled === null) return;
          if (settled.error !== null) {
            setError(`发布失败（${stageLabel(settled.stage)}）：${settled.error}`);
            return;
          }
          setNotice(`已发布到 ${settled.result.full}（${settled.result.branch} 分支）`);
        } catch (cause) {
          setError(`发布失败：${cause.message}`);
        } finally {
          setBusy(false);
        }
      };

      const runLocalInit = async () => {
        setBusy(true);
        setError(null);
        setNotice(null);
        try {
          const value = await request("/publish/init", {
            method: "POST",
            body: { dir, name, owner, branch, protocol, commitMessage },
          });
          setLocalInit(value);
          setNotice("本地仓库已建好，可以继续「发布」，或到「提交」页推送。");
          await inspect();
        } catch (cause) {
          setError(`新建本地仓库失败：${cause.message}`);
        } finally {
          setBusy(false);
        }
      };

      const signedIn = status !== null && status.authenticated === true;
      const running = job !== null && job.running === true;
      const canPublish = signedIn && dir.trim() !== "" && name.trim() !== "" && !busy && !running;
      const result = job !== null && job.result !== null ? job.result : null;

      return h(
        "div",
        { className: "ghs-col" },
        h(Banner, { tone: "err" }, error),
        h(Banner, { tone: "ok" }, notice),
        signedIn
          ? null
          : h(Banner, { tone: "warn" }, "发布需要先登录：到「设置」里填写 GitHub Personal Access Token（需要 repo 权限）。"),

        h("div", { className: "ghs-card" },
          h("strong", null, "1 · 选择文件夹"),
          h("div", { className: "ghs-muted", style: { margin: "6px 0" } }, "选中你电脑上的一个项目文件夹，插件会把它变成一个新的 GitHub 仓库。文件夹里没有 git 时会自动初始化。"),
          h("div", { className: "ghs-row" },
            h("div", { className: "ghs-grow" }, h(Input, { value: dir, placeholder: "D:\\code\\my-new-project", onChange: (event) => chooseFolder(event.target.value) })),
            h(Button, { onClick: pickFolder }, "选择文件夹…"),
            h(Button, { onClick: () => setBrowse((value) => !value) }, browse ? "收起浏览" : "浏览目录"),
          ),
          (status?.recentFolders ?? []).length > 0
            ? h("div", { className: "ghs-row", style: { marginTop: 8 } },
              h("span", { className: "ghs-muted" }, "最近："),
              status.recentFolders.slice(0, 6).map((entry) =>
                h(Button, { key: entry, onClick: () => chooseFolder(entry) }, folderName(entry)),
              ),
            )
            : null,
          browse
            ? h(FolderBrowser, {
              startDir: dir.trim() === "" ? undefined : dir.trim(),
              onPick: (path) => {
                chooseFolder(path);
                setBrowse(false);
              },
              onClose: () => setBrowse(false),
            })
            : null,
        ),

        h("div", { className: "ghs-card" },
          h("strong", null, "2 · 仓库信息"),
          h("div", { className: "ghs-row", style: { marginTop: 8, alignItems: "flex-start" } },
            h("div", { className: "ghs-grow" },
              h(Field, { label: "仓库名" }, h(Input, { value: name, placeholder: "my-new-project", onChange: (event) => setName(event.target.value) })),
            ),
            h("div", { style: { width: 190 } },
              h(Field, { label: "所属账号（留空 = 自己）", hint: "可填你的组织名" }, h(Input, { value: owner, placeholder: "my-org", onChange: (event) => setOwner(event.target.value) })),
            ),
          ),
          h("div", { className: "ghs-row", style: { marginTop: 8 } },
            h("div", { className: "ghs-grow" },
              h(Field, { label: "描述（可选）" }, h(Input, { value: description, placeholder: "一句话介绍这个项目", onChange: (event) => setDescription(event.target.value) })),
            ),
            h("div", { style: { width: 150 } },
              h(Field, { label: "分支名" }, h(Input, { value: branch, onChange: (event) => setBranch(event.target.value) })),
            ),
          ),
          h("div", { className: "ghs-row", style: { marginTop: 10 } },
            h("label", { className: "ghs-check" },
              h("input", { type: "checkbox", checked: isPrivate, onChange: (event) => setIsPrivate(event.target.checked) }),
              h("span", null, "私有仓库"),
            ),
            h("span", { className: "ghs-muted" }, "·"),
            h("div", { style: { width: 150 } },
              h(Select, {
                value: protocol,
                onChange: (event) => setProtocol(event.target.value),
                options: [{ value: "https", label: "HTTPS（用 token）" }, { value: "ssh", label: "SSH" }],
              }),
            ),
            h("div", { className: "ghs-grow" },
              h(Input, { value: commitMessage, placeholder: "首个提交的说明（留空 = Initial commit）", onChange: (event) => setCommitMessage(event.target.value) }),
            ),
          ),
          h("div", { className: "ghs-row", style: { marginTop: 10 } },
            h(Button, { kind: "primary", disabled: busy || running || dir.trim() === "", onClick: () => inspect() }, busy ? "检查中…" : "检查文件夹"),
            h(Button, { disabled: busy || running || dir.trim() === "", onClick: runLocalInit }, "只新建本地仓库"),
            h("span", { className: "ghs-muted" }, "发布前先检查：不会写入任何东西"),
          ),
        ),

        preview === null
          ? h(Empty, null, "选好文件夹后点击「检查文件夹」，这里会显示状态与将要执行的操作。")
          : h(
            "div",
            { className: "ghs-card" },
            h("div", { className: "ghs-row" },
              h(Badge, { tone: preview.isGitRepo ? "ok" : "warn" }, preview.isGitRepo ? "已是 git 仓库" : "还不是 git 仓库"),
              preview.isGitRepo ? h(Badge, null, `分支 ${preview.branch ?? "(未命名)"}`) : null,
              preview.isGitRepo && preview.hasCommit === false ? h(Badge, { tone: "warn" }, "还没有提交") : null,
              preview.counts !== null && preview.counts.known === true
                ? h(Badge, null, `已跟踪 ${preview.counts.tracked} · 新文件 ${preview.counts.untracked}${preview.counts.ignored > 0 ? ` · 已忽略 ${preview.counts.ignored}` : ""}`)
                : null,
              preview.folder !== null && preview.folder !== undefined
                ? h(Badge, null, `${preview.folder.files} 个文件 · ${preview.folder.dirs} 个子目录${preview.folder.truncated ? "（已截断）" : ""}`)
                : null,
            ),
            h("div", { className: "ghs-muted ghs-mono", style: { marginTop: 6 } }, preview.dir),
            preview.origin !== "" ? h("div", { className: "ghs-muted", style: { marginTop: 4 } }, `现有 origin：${preview.origin}`) : null,
            preview.gitError !== null && preview.gitError !== undefined ? h(Banner, { tone: "info" }, `git 提示：${preview.gitError}`) : null,
            preview.settings.name === "" || preview.settings.email === ""
              ? h(Banner, { tone: "info" }, "本机还没有设置 git 提交身份（user.name / user.email）：首个提交会用「github-studio」这个占位身份。想用你自己的身份，可运行 git config --global user.name \"你的名字\" 和 git config --global user.email \"你的邮箱\"。")
              : null,
            h("div", { className: "ghs-muted", style: { marginTop: 8 } }, "发布时会依次执行："),
            h("ul", { className: "ghs-steps" },
              preview.isGitRepo ? h("li", null, `使用现有仓库（分支 ${preview.branch ?? branch}）`) : h("li", null, `git init（分支 ${branch}）`),
              preview.hasCommit ? h("li", null, "已有提交，跳过首个提交") : h("li", null, `git add -A 并创建首个提交：${commitMessage.trim() === "" ? "Initial commit" : commitMessage.trim()}`),
              h("li", null, `在 GitHub 上创建 ${preview.full ?? `${owner === "" ? "你的账号" : owner}/${name || "（仓库名）"}`}${isPrivate ? "（私有）" : "（公开）"}`),
              h("li", null, `git push 到 ${branch} 分支（${protocol === "ssh" ? "SSH" : "HTTPS + token"}）`),
            ),
            preview.remoteError !== undefined && preview.remoteError !== null ? h(Banner, { tone: "warn" }, `无法查询 GitHub 上是否已有同名仓库：${preview.remoteError}`) : null,
            preview.warnOverwrite === true ? h(Banner, { tone: "err" }, preview.overwriteDetail) : null,
            preview.emptyRemote === true ? h(Banner, { tone: "ok" }, "GitHub 上已有这个仓库且为空：将直接推送进去。") : null,
            preview.repoExists === true && preview.warnOverwrite !== true && preview.emptyRemote !== true
              ? h(Banner, { tone: "warn" }, `GitHub 上已经有 ${preview.full} 这个仓库（非空）。发布会被拒绝，请换个仓库名，或者用「提交」页推送。`)
              : null,
            preview.blocked !== null ? h(Banner, { tone: "err" }, preview.blocked) : null,
            h("div", { className: "ghs-row", style: { marginTop: 10 } },
              h(Button, { kind: "primary", disabled: !canPublish || preview.blocked !== null, onClick: runPublish }, running ? "发布中…" : "创建并发布到 GitHub"),
              h(Button, { disabled: busy || running, onClick: () => inspect() }, "重新检查"),
              h("span", { className: "ghs-muted" }, "会在你的 GitHub 账号下新建仓库，并 push 当前分支"),
            ),
          ),

        localInit === null
          ? null
          : h("div", { className: "ghs-card" },
            h("strong", null, "本地仓库已建好"),
            h("ul", { className: "ghs-steps" }, localInit.steps.map((step, index) => h("li", { key: index }, step))),
            h("div", { className: "ghs-muted", style: { marginTop: 6 } }, localInit.dir),
          ),

        job === null
          ? null
          : h("div", { className: "ghs-card" },
            h("div", { className: "ghs-row" },
              h("strong", null, running ? `发布中：${stageLabel(job.stage)}` : job.error !== null ? "发布失败" : "发布完成"),
              job.full !== null ? h(Badge, null, job.full) : null,
              job.startedAt !== undefined ? h("span", { className: "ghs-muted" }, `开始于 ${clockTime(job.startedAt)}${job.finishedAt === null ? "" : ` · 结束于 ${clockTime(job.finishedAt)}`}`) : null,
            ),
            h("div", { style: { marginTop: 8 } }, h(StageStrip, { stage: job.stage })),
            result === null
              ? null
              : h(
                "div",
                { className: "ghs-col", style: { marginTop: 10 } },
                h("ul", { className: "ghs-steps" }, result.steps.map((step, index) => h("li", { key: index }, step))),
                h("div", { className: "ghs-row" },
                  h(Button, {
                    kind: "primary",
                    onClick: () => onOpenRepo?.(result.full, "publish"),
                  }, "查看仓库详情"),
                  h("span", { className: "ghs-mono ghs-grow" }, result.url),
                ),
                result.output === "" ? null : h("pre", { className: "ghs-mono ghs-scroll" }, result.output),
              ),
            job.error !== null ? h("pre", { className: "ghs-mono ghs-scroll", style: { marginTop: 8 } }, job.error) : null,
          ),
      );
    }
    //#endregion

    //#region explore tab
    /** Search and trending over public repositories. */
    function ExploreTab({ onOpenRepo }) {
      const [query, setQuery] = react.useState("");
      const [language, setLanguage] = react.useState("");
      const [sort, setSort] = react.useState("stars");
      const [repos, setRepos] = react.useState(null);
      const [meta, setMeta] = react.useState(null);
      const [error, setError] = react.useState(null);
      const [busy, setBusy] = react.useState(false);

      const runSearch = async (overrides = {}) => {
        const q = overrides.q ?? query;
        if (q.trim() === "") {
          setError("请输入搜索关键词。");
          return;
        }
        setBusy(true);
        setError(null);
        try {
          const value = await request("/search", { query: { q, language, sort } });
          setRepos(value.repos);
          setMeta(`共 ${compact(value.total)} 个结果`);
        } catch (cause) {
          setError(cause.message);
        } finally {
          setBusy(false);
        }
      };

      const runTrending = async (since) => {
        setBusy(true);
        setError(null);
        try {
          const value = await request("/trending", { query: { since, language } });
          setRepos(value.repos);
          setMeta(`${since === "daily" ? "今日" : since === "weekly" ? "本周" : "本月"}热门 · 共 ${compact(value.total)} 个新建仓库`);
        } catch (cause) {
          setError(cause.message);
        } finally {
          setBusy(false);
        }
      };

      return h(
        "div",
        { className: "ghs-col" },
        h(Banner, { tone: "err" }, error),
        h("div", { className: "ghs-card" },
          h("div", { className: "ghs-row" },
            h("div", { className: "ghs-grow" }, h(Input, { value: query, placeholder: "搜索开源项目，例如 deepseek / rust web framework", onChange: (event) => setQuery(event.target.value), onKeyDown: (event) => { if (event.key === "Enter") runSearch(); } })),
            h("div", { style: { width: 150 } }, h(Input, { value: language, placeholder: "语言 (可选)", onChange: (event) => setLanguage(event.target.value) })),
            h("div", { style: { width: 130 } }, h(Select, {
              value: sort,
              onChange: (event) => setSort(event.target.value),
              options: [
                { value: "stars", label: "按星标" },
                { value: "forks", label: "按 fork" },
                { value: "updated", label: "按更新" },
                { value: "best-match", label: "最佳匹配" },
              ],
            })),
            h(Button, { kind: "primary", disabled: busy, onClick: () => runSearch() }, busy ? "查询中…" : "搜索"),
          ),
          h("div", { className: "ghs-row", style: { marginTop: 8 } },
            h("span", { className: "ghs-muted" }, "热门："),
            h(Button, { onClick: () => runTrending("daily") }, "今日"),
            h(Button, { onClick: () => runTrending("weekly") }, "本周"),
            h(Button, { onClick: () => runTrending("monthly") }, "本月"),
            meta === null ? null : h("span", { className: "ghs-muted" }, meta),
          ),
        ),
        repos === null
          ? h(Empty, null, "搜索一个项目，或者看看今天的热门仓库。")
          : repos.length === 0
            ? h(Empty, null, "没有结果。")
            : h("div", { className: "ghs-list" },
              repos.map((repo) =>
                h(RepoRow, { key: repo.fullName, repo, onClick: () => onOpenRepo(repo.fullName, "explore") }),
              ),
            ),
      );
    }
    //#endregion

    //#region review tab
    /** Pull request list -> files and patches -> submit a review. */
    function ReviewTab() {
      const [full, setFull] = react.useState("");
      const [pulls, setPulls] = react.useState(null);
      const [selected, setSelected] = react.useState(null);
      const [error, setError] = react.useState(null);
      const [busy, setBusy] = react.useState(false);
      const [body, setBody] = react.useState("");
      const [notice, setNotice] = react.useState(null);

      const load = async () => {
        if (!/^[^/\s]+\/[^/\s]+$/u.test(full.trim())) {
          setError("请填写 owner/name，例如 microsoft/vscode。");
          return;
        }
        setBusy(true);
        setError(null);
        setSelected(null);
        setNotice(null);
        try {
          const value = await request("/pulls", { query: { full: full.trim() } });
          setPulls(value.pulls);
        } catch (cause) {
          setError(cause.message);
        } finally {
          setBusy(false);
        }
      };

      const open = async (number) => {
        setBusy(true);
        setError(null);
        setNotice(null);
        try {
          const value = await request("/pull", { query: { full: full.trim(), number } });
          setSelected(value);
        } catch (cause) {
          setError(cause.message);
        } finally {
          setBusy(false);
        }
      };

      const submit = async (event) => {
        setBusy(true);
        setError(null);
        try {
          const value = await request("/review", { method: "POST", body: { full: full.trim(), number: selected.pull.number, event, body } });
          setNotice(`已提交审查：${value.state}（${value.user}）`);
          setBody("");
        } catch (cause) {
          setError(cause.message);
        } finally {
          setBusy(false);
        }
      };

      return h(
        "div",
        { className: "ghs-col" },
        h(Banner, { tone: "err" }, error),
        h(Banner, { tone: "ok" }, notice),
        h("div", { className: "ghs-card" },
          h("div", { className: "ghs-row" },
            h("div", { className: "ghs-grow" }, h(Input, { value: full, placeholder: "owner/name，例如 facebook/react", onChange: (event) => setFull(event.target.value), onKeyDown: (event) => { if (event.key === "Enter") load(); } })),
            h(Button, { kind: "primary", disabled: busy, onClick: load }, busy ? "加载中…" : "加载 Pull Request"),
          ),
        ),
        selected !== null ? h(PullDetail, { data: selected, body, setBody, busy, onSubmit: submit, onClose: () => setSelected(null) })
          : pulls === null ? h(Empty, null, "填写仓库后加载待审查的 Pull Request。")
            : pulls.length === 0 ? h(Empty, null, "该仓库没有打开的 Pull Request。")
              : h("div", { className: "ghs-list" },
                pulls.map((pr) =>
                  h("div", { key: pr.number, className: "ghs-item", onClick: () => open(pr.number) },
                    h("div", { className: "ghs-grow" },
                      h("div", { className: "ghs-row", style: { gap: 8 } },
                        h("span", { className: "ghs-name" }, `#${pr.number} ${pr.title}`),
                        pr.draft === true ? h(Badge, { tone: "warn" }, "草稿") : null,
                      ),
                      h("div", { className: "ghs-muted" }, `${pr.user ?? "?"} · ${pr.head} → ${pr.base} · ${ago(pr.updatedAt)}${pr.comments ? ` · ${pr.comments} 条评论` : ""}`),
                    ),
                  ),
                ),
              ),
      );
    }

    /** One pull request: body, changed files with patches, review composer. */
    function PullDetail({ data, body, setBody, busy, onSubmit, onClose }) {
      const [openFile, setOpenFile] = react.useState(null);
      const pull = data.pull;
      return h(
        "div",
        { className: "ghs-col" },
        h("div", { className: "ghs-card" },
          h("div", { className: "ghs-row" },
            h("strong", { className: "ghs-grow" }, `#${pull.number} ${pull.title}`),
            h(Button, { onClick: () => window.open(pull.htmlUrl, "_blank", "noopener") }, "在浏览器打开"),
            h(Button, { onClick: onClose }, "返回列表"),
          ),
          h("div", { className: "ghs-row", style: { marginTop: 6 } },
            h(Badge, null, pull.state),
            h(Badge, null, `${pull.user ?? "?"} · ${pull.head} → ${pull.base}`),
            h(Badge, { tone: "ok" }, `+${pull.additions ?? 0}`),
            h(Badge, { tone: "err" }, `-${pull.deletions ?? 0}`),
            h(Badge, null, `${pull.changedFiles ?? data.files.length} 个文件`),
            h(Badge, { tone: pull.mergeable === false ? "err" : "ok" }, pull.mergeable === false ? "有冲突" : "可合并"),
          ),
          pull.body === "" ? null : h("pre", { className: "ghs-mono ghs-scroll", style: { maxHeight: 200, marginTop: 8 } }, pull.body),
        ),
        h("div", { className: "ghs-card" },
          h("strong", null, "改动文件"),
          data.files.length === 0 ? h(Empty, null, "没有文件改动。") : data.files.map((file) =>
            h("div", { key: file.filename, style: { marginTop: 8 } },
              h("div", { className: "ghs-row" },
                h("div", { className: "ghs-grow ghs-mono" }, `${file.status}  ${file.filename}`),
                h(Badge, { tone: "ok" }, `+${file.additions}`),
                h(Badge, { tone: "err" }, `-${file.deletions}`),
                h(Button, { onClick: () => setOpenFile(openFile === file.filename ? null : file.filename) }, openFile === file.filename ? "收起" : "展开补丁"),
              ),
              openFile === file.filename
                ? (file.patch === "" ? h(Empty, null, "GitHub 未返回该文件的补丁（通常是二进制或过大）。") : h(DiffView, { text: file.patch }))
                : null,
            ),
          ),
        ),
        data.reviews.length === 0 ? null : h("div", { className: "ghs-card" },
          h("strong", null, `已有审查 (${data.reviews.length})`),
          data.reviews.map((review) =>
            h("div", { key: review.id, style: { marginTop: 8 } },
              h("div", { className: "ghs-muted" }, `${review.user ?? "?"} · ${review.state} · ${ago(review.submittedAt)}`),
              review.body === "" ? null : h("pre", { className: "ghs-mono" }, review.body),
            ),
          ),
        ),
        h("div", { className: "ghs-card" },
          h("strong", null, "提交审查"),
          h("div", { style: { marginTop: 8 } }, h(Textarea, { value: body, placeholder: "审查意见…", onChange: (event) => setBody(event.target.value) })),
          h("div", { className: "ghs-row", style: { marginTop: 8 } },
            h(Button, { disabled: busy || body.trim() === "", onClick: () => onSubmit("COMMENT") }, "评论"),
            h(Button, { kind: "primary", disabled: busy, onClick: () => onSubmit("APPROVE") }, "批准"),
            h(Button, { kind: "danger", disabled: busy || body.trim() === "", onClick: () => onSubmit("REQUEST_CHANGES") }, "请求修改"),
          ),
        ),
      );
    }
    //#endregion

    //#region settings tab
    /** Login, endpoints, and the repository roots the scan walks. */
    function SettingsTab({ status, refresh }) {
      const [token, setToken] = react.useState("");
      const [apiBase, setApiBase] = react.useState("");
      const [proxy, setProxy] = react.useState("");
      const [roots, setRoots] = react.useState([]);
      const [newRoot, setNewRoot] = react.useState("");
      const [scanDepth, setScanDepth] = react.useState(3);
      const [error, setError] = react.useState(null);
      const [notice, setNotice] = react.useState(null);
      const [busy, setBusy] = react.useState(false);

      react.useEffect(() => {
        if (status === null) return;
        setApiBase(status.apiBase ?? "");
        setProxy(status.proxy ?? "");
        setRoots(status.roots ?? []);
        setScanDepth(status.scanDepth ?? 3);
      }, [status]);

      const saveConfig = async (patch, label) => {
        setBusy(true);
        setError(null);
        setNotice(null);
        try {
          await request("/config", { method: "POST", body: patch });
          setNotice(`${label}已保存`);
          await refresh();
        } catch (cause) {
          setError(cause.message);
        } finally {
          setBusy(false);
        }
      };

      return h(
        "div",
        { className: "ghs-col" },
        h(Banner, { tone: "err" }, error),
        h(Banner, { tone: "ok" }, notice),
        h("div", { className: "ghs-card" },
          h("strong", null, "GitHub 账号"),
          status !== null && status.authenticated === true
            ? h("div", { className: "ghs-row", style: { marginTop: 8 } },
              status.account.avatarUrl === null ? null : h("img", { className: "ghs-avatar", src: status.account.avatarUrl, alt: "" }),
              h("div", { className: "ghs-col", style: { gap: 2 } },
                h("strong", null, status.account.login),
                h("span", { className: "ghs-muted" }, `${status.account.name ?? ""} · ${status.account.publicRepos} 个公开仓库${status.account.scopes ? ` · 权限 ${status.account.scopes}` : ""}`),
              ),
              h("div", { className: "ghs-grow" }),
              h(Button, {
                kind: "danger",
                disabled: busy || status.tokenFromEnv === true,
                onClick: async () => {
                  setBusy(true);
                  try {
                    await request("/logout", { method: "POST", body: {} });
                    setNotice("已退出登录");
                    await refresh();
                  } catch (cause) {
                    setError(cause.message);
                  } finally {
                    setBusy(false);
                  }
                },
              }, status.tokenFromEnv === true ? "使用环境变量 token" : "退出登录"),
            )
            : h("div", { className: "ghs-col", style: { marginTop: 8 } },
              status !== null && status.authError !== null && status.authError !== undefined ? h(Banner, { tone: "err" }, `已保存的 token 无法使用：${status.authError}`) : null,
              h(Field, { label: "Personal Access Token", hint: "需要 repo 权限（私有仓库还要 workflow）。在 GitHub → Settings → Developer settings → Tokens 生成。" },
                h(Input, { type: "password", value: token, placeholder: "ghp_… 或 github_pat_…", onChange: (event) => setToken(event.target.value) })),
              h("div", { className: "ghs-row" },
                h(Button, {
                  kind: "primary",
                  disabled: busy || token.trim() === "",
                  onClick: async () => {
                    setBusy(true);
                    setError(null);
                    setNotice(null);
                    try {
                      const value = await request("/login", { method: "POST", body: { token } });
                      setNotice(`已登录为 ${value.account.login}`);
                      setToken("");
                      await refresh();
                    } catch (cause) {
                      setError(`登录失败：${cause.message}`);
                    } finally {
                      setBusy(false);
                    }
                  },
                }, busy ? "验证中…" : "验证并登录"),
              ),
            ),
        ),
        h("div", { className: "ghs-card" },
          h("strong", null, "接口"),
          h("div", { className: "ghs-col", style: { marginTop: 8 } },
            h(Field, { label: "GitHub API 地址" }, h(Input, { value: apiBase, onChange: (event) => setApiBase(event.target.value) })),
            h(Field, { label: "HTTP 代理（可选）", hint: "留空直连。例如 http://127.0.0.1:7890" }, h(Input, { value: proxy, placeholder: "http://127.0.0.1:7890", onChange: (event) => setProxy(event.target.value) })),
            h("div", { className: "ghs-row" },
              h(Button, { kind: "primary", disabled: busy, onClick: () => saveConfig({ apiBase, proxy }, "接口设置") }, "保存"),
            ),
          ),
        ),
        h("div", { className: "ghs-card" },
          h("strong", null, "本地仓库根目录"),
          h("div", { className: "ghs-muted", style: { margin: "6px 0" } }, "扫描会递归查找这些目录下的 git 仓库（用于「提交」页和克隆落点）。"),
          roots.length === 0 ? h(Empty, null, "还没有根目录。") : h("div", { className: "ghs-col" },
            roots.map((root) =>
              h("div", { key: root, className: "ghs-row" },
                h("div", { className: "ghs-grow ghs-mono" }, root),
                h(Button, { kind: "danger", onClick: () => { const next = roots.filter((entry) => entry !== root); setRoots(next); saveConfig({ roots: next }, "根目录"); } }, "移除"),
              ),
            ),
          ),
          h("div", { className: "ghs-row", style: { marginTop: 8 } },
            h("div", { className: "ghs-grow" }, h(Input, { value: newRoot, placeholder: "D:\\code", onChange: (event) => setNewRoot(event.target.value) })),
            h(Button, {
              disabled: newRoot.trim() === "",
              onClick: () => {
                const next = [...roots, newRoot.trim()];
                setRoots(next);
                setNewRoot("");
                saveConfig({ roots: next }, "根目录");
              },
            }, "添加"),
          ),
          h("div", { className: "ghs-row", style: { marginTop: 8 } },
            h("div", { style: { width: 200 } }, h(Field, { label: "扫描深度" }, h(Input, { type: "number", min: 1, max: 8, value: scanDepth, onChange: (event) => setScanDepth(Number(event.target.value)) }))),
            h(Button, { disabled: busy, onClick: () => saveConfig({ scanDepth }, "扫描深度") }, "保存扫描深度"),
          ),
        ),
        h("div", { className: "ghs-card" },
          h("strong", null, "说明"),
          h("ul", { className: "ghs-muted", style: { margin: "6px 0 0", paddingLeft: 18 } },
            h("li", null, "token 只保存在本机 ~/.dsh/github-studio.json（0600），不会返回给前端，也不会写进日志。"),
            h("li", null, "所有路由仅回环可访问；插件不会把凭据发往除 GitHub 之外的主机。"),
            h("li", null, "git 操作走本机 git 命令，推送通道由本机 git 凭据/SSH 决定。"),
          ),
        ),
      );
    }
    //#endregion

    //#region panel
    /** The panel the sidebar row opens. */
    function StudioPanel() {
      ensureStyles();
      const [tab, setTab] = react.useState("repos");
      const [status, setStatus] = react.useState(null);
      const [statusError, setStatusError] = react.useState(null);
      const [openRepo, setOpenRepo] = react.useState(null);
      const [openFrom, setOpenFrom] = react.useState("repos");
      const [commitRepo, setCommitRepo] = react.useState("");

      const refresh = react.useCallback(async () => {
        try {
          const value = await request("/status");
          setStatus(value);
          setStatusError(null);
        } catch (cause) {
          setStatusError(cause.message);
        }
      }, []);

      react.useEffect(() => {
        refresh();
      }, [refresh]);

      const openRepository = (full, from) => {
        setOpenRepo(full);
        setOpenFrom(from ?? "repos");
        setTab("detail");
      };

      const tabs = [
        { id: "repos", label: "仓库" },
        { id: "publish", label: "发布" },
        { id: "commit", label: "提交" },
        { id: "explore", label: "开源" },
        { id: "review", label: "审查" },
        { id: "settings", label: "设置" },
      ];

      return h(
        "div",
        { className: "ghs-root" },
        h("div", { className: "ghs-head" },
          h("h1", { className: "ghs-title" }, "GitHub"),
          status !== null && status.authenticated === true
            ? h("span", { className: "ghs-chip" },
              status.account.avatarUrl === null ? null : h("img", { className: "ghs-avatar", style: { width: 20, height: 20 }, src: status.account.avatarUrl, alt: "" }),
              status.account.login,
            )
            : h(Badge, { tone: "warn" }, "未登录"),
          h("div", { className: "ghs-grow" }),
          h(Button, { onClick: refresh }, "刷新状态"),
        ),
        h(Banner, { tone: "err" }, statusError),
        h("div", { className: "ghs-tabs" },
          tabs.map((entry) =>
            h("button", {
              key: entry.id,
              type: "button",
              className: "ghs-tab",
              "data-active": tab === entry.id || (tab === "detail" && entry.id === openFrom),
              onClick: () => setTab(entry.id),
            }, entry.label),
          ),
        ),
        tab === "detail" && openRepo !== null
          ? h(RepoDetail, {
            full: openRepo,
            onClose: () => setTab(openFrom),
            onClone: async (full, dir) => {
              const value = await request("/clone", { method: "POST", body: { full, dir } });
              setCommitRepo(value.repo);
              setTab("commit");
            },
          })
          : tab === "repos"
            ? h(ReposTab, { status, refresh, onOpenRepo: (full) => openRepository(full, "repos"), onUseForCommit: (path) => { setCommitRepo(path); setTab("commit"); } })
            : tab === "publish"
              ? h(PublishTab, { status, onOpenRepo: (full, from) => openRepository(full, from ?? "publish") })
              : tab === "commit"
              ? h(CommitTab, { status, initialRepo: commitRepo })
              : tab === "explore"
                ? h(ExploreTab, { onOpenRepo: (full) => openRepository(full, "explore") })
                : tab === "review"
                  ? h(ReviewTab, null)
                  : h(SettingsTab, { status, refresh }),
      );
    }
    //#endregion

    //#region sidebar icon
    /** The sidebar glyph: the GitHub mark at the size the sidebar asks for. */
    function GitHubIcon({ size }) {
      return h(
        "svg",
        { width: size ?? 16, height: size ?? 16, viewBox: "0 0 16 16", fill: "currentColor", "aria-hidden": "true" },
        h("path", {
          d: "M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8Z",
        }),
      );
    }
    //#endregion

    //#region plugin
    /** Services required by the two registrations below. */
    const inject = ["slots"];

    /**
     * Contribute the sidebar row and the panel it opens.
     * @param ctx - the browser plugin context.
     */
    function apply(ctx) {
      ctx.slots.inject("main", () =>
        ctx.slots.register({ name: "main", key: PANEL_ID }, StudioPanel),
      );
      ctx.slots.inject("sidebar.panellist", () =>
        ctx.slots.register({ name: "sidebar.panellist", id: PANEL_ID, order: 20, label: "GitHub" }, GitHubIcon),
      );
    }
    //#endregion

    exports.apply = apply;
    exports.inject = inject;
    exports.PANEL_ID = PANEL_ID;
    return module.exports;
  },
});
