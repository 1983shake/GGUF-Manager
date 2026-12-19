# 更新记录

本文件记录 GGUF-Manager 的版本变更。格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，
版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)。

使用说明与部署方式见 [README.md](./README.md)。

---

## [1.5.0] - 2026-12-18

> 正式版 V1.5.0：新增 HF-Mirror 独立下载源，版本信息收敛到唯一来源，部署入口重构为三个 compose 文件。

### 修正优化

- **`app/__init__.py` 四字段版本源**：`__version__` / `__release_status__` / `__test_sequence__` / `__docker_tag__` 统一作为版本唯一来源，所有显示层（OpenAPI title、Web 页脚、User-Agent、`/api/version`、`/api/config` 的 `version_display` 字段）均从此文件派生。测试版保持最后一个正式版号不变，仅递增 `__test_sequence__`；正式版更新 `__version__` 并清零测试序号。
- **`version_display()` 函数**：统一派生版本显示串（测试版 `Vx.x.x-Tx`，正式版纯版本号），Web 页脚优先使用该字段，后端无此字段时自动回退到 `version`。
- **Docker 交付**：镜像 tag 默认为 `:latest`；本地构建补丁 `docker-compose.build.yml` 与独立文件 `docker-compose.local.yml` 的 `image:` 均用 `${GGUF_LOCAL_TAG:-latest}`，传 `GGUF_LOCAL_TAG`（值取自 `__docker_tag__`）即可获得版本化 tag。
- **环境变量派生**：`HF_ENDPOINT` / `HF_TOKEN` / `HF_OFFICIAL_ENDPOINT` / `HF_MIRROR_ENDPOINT` / `HF_SEARCH_BUDGET` / `HF_SEARCH_RETRY` 等所有 HuggingFace 相关环境变量均由 `app/config.py` 的 `env_to_config()` 从 `.env` / `.env.example` 自动注入，构建期不再依赖外部版本参数。

---

## [1.5.0-T001] - 2026-12-19

> 测试版 #1：基于正式版 V1.5.0 的修正优化。

### 修正优化

- **版本唯一来源强化**：`app/__init__.py` 四字段（`__version__` / `__release_status__` / `__test_sequence__` / `__docker_tag__`）为唯一版本源，严禁其他文件直接写版本。
- **`version_display()` 统一派生**：测试版显示为 `V1.5.0-T001`，正式版显示为 `1.5.0`。
- **Docker 镜像 tag 版本化**：本地构建时传 `GGUF_LOCAL_TAG=1.5.0-T001` 即可获得对应 tag。

### 修正优化

- **`app/__init__.py` 四字段版本源**：`__version__` / `__release_status__` / `__test_sequence__` / `__docker_tag__` 统一作为版本唯一来源，所有显示层（OpenAPI title、Web 页脚、User-Agent、`/api/version`、`/api/config` 的 `version_display` 字段）均从此文件派生。测试版保持最后一个正式版号不变，仅递增 `__test_sequence__`；正式版更新 `__version__` 并清零测试序号。
- **`version_display()` 函数**：统一派生版本显示串（测试版 `Vx.x.x-Tx`，正式版纯版本号），Web 页脚优先使用该字段，后端无此字段时自动回退到 `version`。
- **Docker 交付**：镜像 tag 默认为 `:latest`；本地构建补丁 `docker-compose.build.yml` 与独立文件 `docker-compose.local.yml` 的 `image:` 均用 `${GGUF_LOCAL_TAG:-latest}`，传 `GGUF_LOCAL_TAG`（值取自 `__docker_tag__`）即可获得版本化 tag。
- **环境变量派生**：`HF_ENDPOINT` / `HF_TOKEN` / `HF_OFFICIAL_ENDPOINT` / `HF_MIRROR_ENDPOINT` / `HF_SEARCH_BUDGET` / `HF_SEARCH_RETRY` 等所有 HuggingFace 相关环境变量均由 `app/config.py` 的 `env_to_config()` 从 `.env` / `.env.example` 自动注入，构建期不再依赖外部版本参数。

### 新增

- **HF-Mirror 独立下载源**：`https://hf-mirror.com` 与 ModelScope 并列成为独立源，
  取消原「HuggingFace 镜像」代理设置（移除 `hf_endpoint` 配置项、Web 设置面板的
  「HuggingFace 镜像」输入框、后端 `apply_endpoint()` 运行时切端点逻辑）。
  来源下拉变为三项：HuggingFace（官方）/ HF-Mirror / ModelScope。HF-Mirror 源通过
  `HfApi(endpoint=...)` 直接指向镜像，搜索、文件列表、体积查询、下载全部走镜像，
  两个源各自持有独立的 `HfApi` 实例与文件列表缓存，互不污染。
- **更新检测源新增 `hf-mirror` 选项**（与 HuggingFace / ModelScope 并列），强制走镜像
  检测更新；该源上没有该文件时自动回退到记录来源。
- **HF_TOKEN 对 HF-Mirror 生效**：gated 模型经镜像下载时同样携带 Token。

### 变更

- **版本信息收敛到唯一来源 `app/__init__.py`**：移除 `.env` / `.env.example` 版本派生文件、
  `Dockerfile` 的 `ARG APP_VERSION` 外部版本参数与构建期比对、`docker-compose.yml` 的
  `${GGUF_DOCKER_TAG}` 插值。构建不再接收任何外部版本参数，从根上杜绝
  「传入版本 ≠ 源码版本」的构建失败。新增 `version_display()` 统一派生版本显示串。
- **部署入口重构为三个 compose 文件**：
  · `docker-compose.yml` 改为**默认拉取远端镜像** `docker.cnb.cool/1983shake/gguf-manager:latest`，不含 `build`；
  · 新增 `docker-compose.build.yml` 作为 **override 补丁文件**（只覆盖 `build` 与 `image`），
    通过 `docker compose -f docker-compose.yml -f docker-compose.build.yml up -d --build`
    一条命令在不修改默认文件的前提下实现本地构建部署；
  · 新增 `docker-compose.local.yml` 为**独立完整配置**（自带 ports/volumes/environment），
    可单独 `docker compose -f docker-compose.local.yml up -d --build` 使用。
- **本地部署镜像 tag 随版本文件**：补丁与独立文件的 `image:` 均用 `${GGUF_LOCAL_TAG:-latest}`，
  传 `GGUF_LOCAL_TAG`（值取自 `app/__init__.py` 的 `__docker_tag__`）即得版本化镜像 tag；
  镜像真实版本由 `app/__init__.py` 决定，构建时写入容器内 `/app/.release`，运行期可查。
- **Web 页脚版本号显示测试序号**：`/api/version` 的 `display` 与 `/api/config` 新增的
  `version_display` 字段统一由 `version_display()` 派生（测试版 `Vx.x.x-Tx`，正式版纯版本号）；
  前端页脚优先显示该字段，旧后端无此字段时自动回退到 `version`。
- **代码优化**：`huggingface.py` 的 `_collect()` / `_call_with_retry()` 增加 `log_tag` 参数
  （镜像源日志显示 `[HF-Mirror]`）；`downloader.py` 的 `build_url()` 复用
  `HF_OFFICIAL_ENDPOINT` / `HF_MIRROR_ENDPOINT` 常量（端点地址单一来源）；
  `import os` 移到文件顶部；前端新增 `SOURCE_LABELS` / `sourceLabel()`，
  搜索卡片与本地列表的来源徽标显示友好名称（`data-source` 保持原始值，API 契约不变）。

### 移除

- **`scripts/verify_release.py`**：纯手动校验工具，CI / Dockerfile / compose / README 均不引用；
  其校验价值已被架构设计取代（版本只在 `app/__init__.py`、构建期派生、compose 固定 `:latest`，
  不存在第二个能写错版本的位置）。

---

## [1.4.6] - 2026-11-10

> 合并 1.4.5 之后的 4 次测试迭代并正式发布；
> 测试期条目已按问题归类整理，不再逐条保留。

### 修复

- **删除本地模型偶发 `[WinError 5] 拒绝访问`，且界面无提示甚至误报「已删除」**：
  Windows 下 GGUF 文件被 llama.cpp 的 mmap、下载任务或只读属性占用时 `unlink()` 直接抛
  `PermissionError`，而后端原样返回英文异常、前端只判 `error` 字段，把 `{success:false}`
  当成了成功。现在删除前清只读位，并 best-effort 卸载「命中待删文件且已加载」的 llama.cpp
  模型（批量整批只拉一次列表）；卸载后按 15 秒截止时间轮询直到文件真正可删——
  `POST /models/unload` 返回 200 只代表请求被接受，mmap 释放是异步的，且响应体可能带
  `error` / `success:false`，必须校验；仍失败则抛 `DeleteBlockedError` 给出中文主因与可操作建议。
  删除成功后只让 llama.cpp 重扫磁盘清掉记录，**不再** `POST /models/load` 把模型重新拉起占用句柄。
  接口统一 `{success, code, error, hint, detail}` 并在删前检查是否有下载任务正写该文件，
  前端做四态失败判定（非 2xx / 非 JSON / `success===false` / `error`），错误停留 10 秒并展示
  hint，批量删除与缓存清理逐条带原因；占用提示按卸载结果区分，并点明「另有 llama-server
  占用 / 卸载后被自动重新加载 / Docker 文件共享层持有句柄」等真实原因与对应动作。

### 变更

- **版本与 Docker 交付统一到单一来源**：`app/__init__.py` 的 `__version__` /
  `__release_status__` / `__test_sequence__` / `__docker_tag__` 是唯一版本源，Docker 构建参数、
  Compose 镜像名、`.env` / `.env.example`、页脚与 `/api/version` 全部由它派生；新增
  `scripts/verify_release.py` 做交付前一致性校验（只认非注释的 `image:` 行），Dockerfile
  构建期比对 `APP_VERSION` 并把四字段写入 `/app/.release`。`APP_VERSION` 改为可选：
  CI 或直接 `docker build` 未传 `--build-arg` 时以源码为准，不再因空值比对退出 1。

---

## [1.4.5] - 2026-11-08

### 新增

- **GGUF 文件列表多选下载**：点搜索结果「查看」打开的文件列表弹窗中，每个文件行左侧新增复选框，
  汇总行新增「全选」（仅作用于当前过滤可见的文件，支持三态半选）与「已选 N 个 · 合计 X」实时计数，
  弹窗底部新增「下载所选（N）」按钮——一次勾选多个量化版本即可批量下载。
  后端新增 `POST /api/download/batch`，逐个文件复用 `manager.start()`，天然继承「同文件去重」
  与「并发闸门」（超出并发上限的自动排队），单个文件失败不影响其他文件。
  勾选状态用事件委托绑定，文件行整表重绘（打开新模型 / 过滤）不会丢失事件。

---

## [1.4.4] - 2026-11-07

### 新增

- **同时下载任务数量可配置**（设置 → 下载 → 同时下载数量，1–16，默认 2）：
  超过上限的任务保持「排队中」，有任务结束后自动补位；保存设置即时生效，
  正在下载的任务不受影响（跑完后回落到新上限）。新配置项 `max_concurrent_downloads`
  （环境变量 `MAX_CONCURRENT_DOWNLOADS` 或设置面板修改，非法值自动钳制到 1–16）。
- **文件列表弹窗内文件名过滤**：点搜索结果「查看」打开的 GGUF 文件列表弹窗中，
  标题下方新增过滤框，按文件名关键词（如 `Q4_K_M`、`14B`）实时筛选并显示匹配计数，
  纯浏览器端过滤，不重新请求；打开新模型时自动重置。

---

## [1.4.3] - 2026-10-19

### 修复

| 问题 | 影响 / 修复 |
| ---- | ---- |
| 更新检测误判有更新（合并「假更新」与「转新版后仍恒报」两类表象） | 两类表象同属“本地其实是最新版/旧版，却被检测误判”：① `mark_checked()` 每次检测结束把远端当前值回写基线，第一次报更新后基线被刷成最新 → 再检测误判已最新（`app/sources/local.py`）；② 下载落库的版本基线取自 HTTP 响应头，而检测比较的是来源 API 元数据，命名空间不同、etag 永远对不上 → 刚下载完即误报（`app/sources/downloader.py`、`local.py`）。修复：基线只在 `put()`（下载/更新）时写入，`mark_checked` 永不回写；落库改取**同源 API 元数据**为基线并加 `remote_ns` 标记，检测仅在同命名空间比 etag/mtime，旧数据降级只比 size，避免历史记录恒定误报 |
| 任务面板「下载完成」通知重复（合并双通知与死代码清理） | 一条任务结束同时被 SSE 与 800ms 轮询两条通道检出，原去重漏了轮询路径 → toast 弹两次；另 `applyTaskUpdated` 非结束分支内有一处永远不可达的 toast 死代码块。修复：抽 `toastIfJustFinished()` + 模块级 `finishedToastSent` 集合做两条通道**共用**去重（同 id 只弹一次），保留 `wasRunning` 判定确保历史/重连回放事件不弹，并删除死代码块（`app/static/app.js`） |
| 下载中点「取消」无反应，无法取消下载 | 任务面板下载中每次进度变化整表重绘 `innerHTML`，「取消 / 移除」按钮是**每次重绘后逐节点绑定** click——节点在 mousedown 与 mouseup 之间被替换，click 事件丢失。修复：改为**事件委托**，在 `#task-list` 容器上只绑一次（覆盖整表重绘与精准更新 `replaceWith` 两条替换路径），节点替换不再影响事件响应（`app/static/app.js`） |

---

## [1.4.2] - 2026-10-19

### 修复

| 问题 | 影响 |
| ---- | ---- |
| 更新/下载完成后刷新页面弹出任务面板 | 三条路径叠加：① **页面加载路径**——`boot()` 时 `refreshTasks()` 会把服务端残留的已结束任务拉回任务列表（如完成后几秒内就刷新/关掉页面，3 秒自动收起还没轮到清理，或清理请求失败），而 `updatePanelVisibility()` 对非空任务列表一律 `showTaskPanel()`；② **SSE 回放已完成事件**——事件总线保留最近 200 条历史事件，新页面连接 `/api/events` 时从头回放，其中包含以往任务结束时发出的 `task_updated`，前端对已结束的任务也无条件弹面板；③ **SSE 回放下载中进度事件（本次主因）**——下载中以 0.4s 节流广播进度，一次下载能在 backlog 里留下几十上百条 `task_updated(downloading)`，回放时走“进行中”分支弹出面板并插入幽灵下载中卡片，回放的 `completed` 事件还会误弹一条“下载完成”通知，使面板因消息常驻约 3 秒。修复：**SSE 首次连接（无 `Last-Event-ID`）不再回放历史 backlog**，页面的现状由前端启动时的全量拉取覆盖，断线重连才按 `Last-Event-ID` 补回放；同时修复 `Last-Event-ID` 只读 query 参数不读 HTTP 头的问题（浏览器重连时带头，导致永远全量回放）；前端增加武装门控与幽灵过滤兜底（轮询真相里不存在的“进行中”任务是历史幽灵，不弹面板、不插卡片）。面板收起时服务端残留的已结束任务直接清理（本地 + 服务端）；进行中的任务仍会正常弹出 |
| 手动关闭面板时残留本地任务缓存 | 点 × 关闭只隐藏面板、不清 `__lastTasks`，残留缓存会在通知消息到期回调 `updatePanelVisibility()` 时被误判成“服务端僵尸任务”，触发一次多余的服务端清理。现在关闭统一走 `hideTaskPanel({ clearTasks: true })`，本地缓存、服务端已结束任务、面板通知一次清完（`clear_finished` 不动进行中的任务，下载中关闭是安全的） |

---

## [1.4.1] - 2026-10-13

### 新增

- **更新检测支持选择检测源**（设置 → 更新检测 → 检测源）：默认「按模型记录的下载来源」，
  可强制 `huggingface` / `modelscope`。此前检测源固定为下载来源，国内访问 HuggingFace
  不稳定时无法改走 ModelScope。强制源上没有该文件（或网络异常）时自动回退到记录来源，
  不会误报「远端已无此文件」；检测到更新后重新下载也走同一套源解析。
- 新配置项 `update_check_source`（环境变量 `UPDATE_CHECK_SOURCE` 或设置面板修改，
  非法值回退 `record`）；定期检测徽标显示当前生效的检测源。

---

## [1.4.0] - 2026-10-12

### 新增

- 增加logo文件

---

## [1.3.0] - 2026-10-12

### 新增

- **本地管理新增排序与过滤**：表头 6 列（文件名 / 大小 / 有效性 / 来源 / 更新状态 / 修改时间）点击即排序，
  配合关键字过滤、状态过滤（7 种）与排序下拉框（10 种）。全部在浏览器端完成，不重新扫盘、不发新请求。
- 本地列表新增「修改时间」列。
- 新增批量体积查询端点 `GET /api/search/sizes`，一次补齐整页模型的体积。

### 修复

| 问题                                                  | 影响                                                                              |
| ----------------------------------------------------- | --------------------------------------------------------------------------------- |
| `config_changed` 事件回调引用了作用域外的变量         | 抛 `ReferenceError`，设置保存后页面徽标与扫描路径不刷新                           |
| `format_timestamp()` 引用未导入的 `datetime`          | 异常被 `except` 吞掉后**永远返回空串**，「远端更新时间」从未显示过                |
| `utils` 中时间解析的模块级依赖缺失                    | 同上，属静默失效：不报错，但功能完全没生效                                        |
| `/api/llamacpp/proxy` 的 `except` 用到未导入的 `json` | 上游返回非 JSON 时抛 `NameError`，把 500 变成 500 + 堆栈                          |
| 扫描「外部挂载目录」时按“相对扫描根”查来源注册表      | 外部目录里的同名文件会**错配**到模型目录中同名文件的来源与更新状态                |
| 相对路径口径混用（Windows 反斜杠 vs 正斜杠）          | 可能出现“明确有来源记录却显示未知来源”“点检测报无记录”                            |
| `search_limit` 未列入整数键                           | 环境变量注入时以字符串进入配置                                                    |
| `hf_search_budget` 被写成 0 / 负数                    | 搜索第 1 档直接跳过，最后 `raise None` 变成 `TypeError`                           |
| 前端未使用已实现的批量体积接口，仍逐个模型请求        | 50 条搜索结果产生 50 次 HTTP + 50 次上游文件列表拉取，实测耗时约 5 秒、日志被刷满 |
| 上游文件列表没有缓存                                  | 同一次交互里（补体积、打开「查看」）对同一模型重复拉取完整文件列表                |
| llama.cpp 重载盲试候选 id                             | 每次重载都白扔 2 个必然失败的 `POST /models/load`，每个都要等一次 HTTP 往返       |
| 重载时重复拉取 `/models`                              | pre-refresh 已带回模型列表，选 id 时又请求一次                                    |

### 优化

- 体积补全改走批量接口，并按 20 个一批分片、片间并发 3 —— `model_id` 里的 `/` 编码后膨胀，
  50 个拼进 query string 会超过 2000 字符，容易触发 414 或被中间代理截断。
- 新增通用 `TTLCache`（60 秒 TTL + LRU，存取走副本，避免调用方就地修改污染缓存），
  ModelScope / HuggingFace 的文件列表与体积查询共用；切换 HF 镜像时自动清空。
- llama.cpp 候选 id 排序把「服务端 `/models` 实际报出的 id」提到最前，本地路径写法降级为兜底。
- 上游查询日志由 INFO 降到 DEBUG，一次搜索不再刷出上百行日志。
- 下载进度事件按 0.4s 节流（原先每个 256KB 分片都推送一次，5GB 模型会产生约 2 万条事件与 2 万次 DOM 重绘）。
- SSE 连接不再每条起一个搬运线程，改为事件回调 + `call_soon_threadsafe`，断开时回收订阅。
- llama.cpp 服务端类型探测加 30 秒缓存，配置变更时失效。
- 删除模型时不再为了判断布尔值先白跑一次 `list_models()`。
- `@app.on_event("startup")` 迁移到 lifespan，消除 DeprecationWarning，并补上关机时停掉定期检测线程。
- 代码整理：模块由 27 个文件精简到 23 个。
  - `sources/scanner.py` + `sources/registry.py` + `sources/updater.py` 合并为 `sources/local.py`
  - `sources/base.py` 并入 `sources/__init__.py`
  - `routers/sources.py` 并入 `routers/downloads.py`
  - `app/models.py` 更名为语义更准确的 `app/utils.py`
- 删除死代码：未被引用的 Pydantic 模型（`SearchResult` / `LocalModel` / `GGUFFile` / `ModelSize` / `DownloadPatch`）、
  `delete_models`、`_get_source_backend`、前端 `formatSpeed` / `clearFinishedTasks`、日志路由里重复的过滤实现。

### 安全 / 健壮性

- 下载的 `target_subdir` 限制在模型目录内，拒绝 `../` 越界写入。
- 更新检测、删除等接口的异常路径统一收口，失败信息不再吞成 `undefined`。

### 实测效果

- 搜索 50 条结果的体积补全：**50 次请求 → 1~3 次**，相关日志 **约 250 行 → 2 行**。
- 上游文件列表重复查询：60 秒缓存命中，**0.58s → 0.01s**。
- llama.cpp 重载：**5 次 HTTP → 3 次**，且不再有必然失败的请求。

---

## [1.2.0]

### 新增

- llama.cpp 路由模式热切换自动化：下载完成后自动 `GET /models?reload=1` 让服务端重新扫描磁盘，
  再 `POST /models/load` 加载新模型，无需重启容器。
- 识别 `400 model is already running` 为幂等成功。
- `500 model limit reached` 时自动尝试「先 unload 再 load」兜底。
- 基于 SSE 的事件驱动架构：下载完成 / 检测结束 / 配置变更主动推送到前端。
