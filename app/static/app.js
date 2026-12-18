// app/static/app.js
const API = '';

// ============================================================
// 运行时配置（弹窗时长等，后端下发）
// ============================================================
let APP_CONFIG = {
    toast_duration: 3.0,   // 弹窗展示时长（秒），默认 3 秒
    version: '-',
    version_display: '-',  // 带测试序号的显示串（测试版 Vx.x.x-Tx）
};

async function loadConfig() {
    try {
        const res = await fetch(`${API}/api/config`);
        const data = await res.json();
        if (data && data.values) {
            if (typeof data.values.toast_duration === 'number') {
                APP_CONFIG.toast_duration = data.values.toast_duration;
            }
            APP_CONFIG.values = data.values;
        }
        if (data && data.version) APP_CONFIG.version = data.version;
        // 带测试序号的显示串优先（测试版会显示 Vx.x.x-Tx）；旧后端没有该字段时回退 version
        if (data && data.version_display) APP_CONFIG.version_display = data.version_display;
        else if (data && data.version) APP_CONFIG.version_display = data.version;
        renderFooter();
        renderLogLevelBadge();
        renderScanPathBadge();
        renderScheduleBadge(data && data.update_scheduler);
    } catch (e) {
        // 拿不到配置就用默认值，不阻塞页面
    }
}

// ============================================================
// 通知消息（统一渲染在右下角任务面板内）
// ============================================================
/**
 * ⭐ 消息不再单独浮一个顶部弹窗，而是渲染进右下角任务面板。
 *    之前顶部弹窗和右下角面板两套浮层、两套自动消失逻辑，
 *    既互相遮挡又容易出现"关不掉"。现在面板是唯一的通知中心：
 *    有下载任务或有消息才显示，都空了就自动收起。
 */
/**
 * 安全地取 JSON。
 *
 * ⭐ 后端 500 时返回的是 HTML 的 "Internal Server Error"，
 *    直接 res.json() 会抛 "Unexpected token 'I', "Internal S"... is not valid JSON"，
 *    用户根本看不出发生了什么。这里统一兜住，至少把 HTTP 状态说清楚。
 */
async function safeJson(res) {
    const text = await res.text();
    if (!text) return {};
    try {
        return JSON.parse(text);
    } catch (e) {
        const snippet = text.trim().slice(0, 60);
        return {
            __parseError: true,
            error: `HTTP ${res.status}：响应不是 JSON（${snippet}）`,
        };
    }
}

function toast(message, type = 'info', durationSec = null) {
    const container = document.getElementById('task-panel-messages');
    if (!container) return;

    // ⭐ 两个时长设置已合并，统一读 task_panel_autohide；
    //    旧的 toast_duration 仅作兼容回退。
    const sec = (durationSec === null
        ? (APP_CONFIG.values && APP_CONFIG.values.task_panel_autohide) || APP_CONFIG.toast_duration
        : durationSec);
    const ms = Math.max(0.5, Number(sec) || 3) * 1000;

    const el = document.createElement('div');
    el.className = `panel-msg panel-msg-${type}`;

    const icon = { success: '✓', error: '✕', warning: '!', info: 'ℹ' }[type] || 'ℹ';

    const iconEl = document.createElement('span');
    iconEl.className = 'panel-msg-icon';
    iconEl.textContent = icon;

    const msgEl = document.createElement('span');
    msgEl.className = 'panel-msg-text';
    msgEl.textContent = message;      // textContent：不解析 HTML，防注入

    const closeEl = document.createElement('button');
    closeEl.className = 'panel-msg-close';
    closeEl.textContent = '\u00d7';
    closeEl.title = '关闭';

    el.append(iconEl, msgEl, closeEl);

    let timer = null;
    let hardTimer = null;
    let removed = false;

    const dismiss = () => {
        if (removed) return;
        removed = true;
        clearTimeout(timer);
        clearTimeout(hardTimer);
        el.remove();
        updatePanelVisibility();     // 消息没了，面板可能该收起了
    };

    // 点击消息任意位置立即关闭
    el.addEventListener('click', dismiss);
    timer = setTimeout(dismiss, ms);

    // ⭐ 硬性兜底：鼠标停在面板上时 mouseleave 可能永远不触发，
    //    所以最多再多活 5 秒必定移除，杜绝消息常驻。
    hardTimer = setTimeout(dismiss, ms + 5000);

    el.addEventListener('mouseenter', () => clearTimeout(timer));
    el.addEventListener('mouseleave', () => {
        if (!removed) timer = setTimeout(dismiss, ms);
    });

    container.appendChild(el);

    // 最多同时保留 4 条，超出移除最旧的
    while (container.children.length > 4) {
        container.removeChild(container.firstElementChild);
    }

    updatePanelVisibility();
}

/** 面板里还剩多少条通知 */
function messageCount() {
    const c = document.getElementById('task-panel-messages');
    return c ? c.children.length : 0;
}

/** 清空通知（面板收起时调用，避免下次弹出时残留旧消息） */
function clearMessages() {
    const c = document.getElementById('task-panel-messages');
    if (!c) return;
    for (const el of Array.from(c.children)) {
        if (el._dismiss) el._dismiss();
    }
    c.innerHTML = '';
}

/** 需要用户确认时用 confirm（原生），其余一律 toast */
function confirmDialog(message) {
    return window.confirm(message);
}

// ============================================================
// 页脚
// ============================================================
/** 在本地管理页显示当前扫描路径（改动入口在设置里） */
function renderScanPathBadge() {
    const el = document.getElementById('scan-path-badge');
    if (!el) return;
    const p = ((APP_CONFIG.values && APP_CONFIG.values.scan_path) || '').trim();
    if (!p) {
        el.textContent = '扫描：模型目录';
        el.title = '扫描路径为挂载的模型目录（可在「设置」里改成其他目录）';
    } else {
        el.textContent = `扫描：${p}`;
        el.title = `当前扫描路径：${p}（在「设置」里修改）`;
    }
}

function renderFooter() {
    const yearEl = document.getElementById('footer-year');
    const verEl = document.getElementById('footer-version');
    if (yearEl) yearEl.textContent = String(new Date().getFullYear());
    // 显示带测试序号的版本串（测试版形如 <版本号>-T<序号>，正式版为纯版本号）
    if (verEl) verEl.textContent = `v${APP_CONFIG.version_display || APP_CONFIG.version || '-'}`;
}

// ============================================================
// Tab 切换
// ============================================================
document.querySelectorAll('.tab').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.tab').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
        btn.classList.add('active');
        const tabName = btn.dataset.tab;
        document.getElementById(`tab-${tabName}`).classList.add('active');

        if (tabName === 'local') loadLocalModels();
        if (tabName === 'logs') onLogsTabEnter();
        else onLogsTabLeave();
    });
});

// ============================================================
// 搜索
// ============================================================
let currentResults = [];
const sizeCache = new Map();

document.getElementById('search-btn').addEventListener('click', doSearch);
document.getElementById('search-input').addEventListener('keydown', e => {
    if (e.key === 'Enter') doSearch();
});
document.getElementById('size-retry').addEventListener('click', () => {
    if (currentResults.length) fillMissingSizes(currentResults);
});

async function doSearch() {
    const q = document.getElementById('search-input').value.trim();
    const source = document.getElementById('source-select').value;
    const ggufOnly = document.getElementById('gguf-only').checked;

    const container = document.getElementById('search-results');
    container.innerHTML = '<p class="loading">搜索中...</p>';

    try {
        const res = await fetch(
            `${API}/api/search?q=${encodeURIComponent(q)}&source=${source}&gguf_only=${ggufOnly}`
        );
        const data = await res.json();
        if (data.error) {
            // 超时/网络类的错误给出可操作的提示
            const hint = /timeout|timed out/i.test(data.error)
                ? '（网络较慢，可在设置里调大"读取超时"或"失败重试次数"）'
                : '';
            container.innerHTML = `<p class="error">${escapeHtml(data.error)}${hint}</p>`;
            toast('搜索失败：' + data.error, 'error');
            return;
        }
        currentResults = data.results || [];
        renderSearchResults(currentResults, container);
        fillMissingSizes(currentResults);
    } catch (e) {
        container.innerHTML = `<p class="error">搜索失败: ${escapeHtml(e.message)}</p>`;
        toast('搜索失败: ' + e.message, 'error');
    }
}

function renderSearchResults(results, container) {
    if (!results || !results.length) {
        container.innerHTML = '<p class="empty">未找到匹配的模型</p>';
        return;
    }

    container.innerHTML = results.map(r => `
        <div class="model-card" data-id="${escapeHtml(r.id)}">
            <div class="model-info">
                <strong>${escapeHtml(r.id)}</strong>
                <span class="meta">
                    ${sizeBadgeHtml(r)}
                    <span class="stat">⬇ ${(r.downloads || 0).toLocaleString()}</span>
                    <span class="stat">❤ ${r.likes || 0}</span>
                    <span class="stat">${escapeHtml(sourceLabel(r.source))}</span>
                    ${r.has_gguf ? '<span class="gguf-tag">GGUF</span>' : ''}
                </span>
            </div>
            <button class="view-btn"
                    data-id="${escapeHtml(r.id)}"
                    data-source="${escapeHtml(r.source)}">
                查看
            </button>
        </div>
    `).join('');

    container.querySelectorAll('.view-btn').forEach(btn => {
        btn.addEventListener('click', () => openFilesModal(btn.dataset.id, btn.dataset.source));
    });
    container.querySelectorAll('.size-badge.retryable').forEach(el => {
        el.addEventListener('click', () => {
            const card = el.closest('.model-card');
            retrySize(card.dataset.id, card);
        });
    });
    updateSizeRetryVisibility(results);
}

function sizeBadgeHtml(r) {
    const cached = sizeCache.get(`${r.source}::${r.id}`);
    if (cached && cached.size_known) {
        const count = cached.gguf_count > 1 ? ` · ${cached.gguf_count} 个文件` : '';
        return `<span class="size-badge" title="GGUF 文件总大小">💾 ${escapeHtml(cached.total_size_human)}${count}</span>`;
    }
    if (r.size_known && r.total_size_human) {
        const count = r.gguf_count > 1 ? ` · ${r.gguf_count} 个文件` : '';
        return `<span class="size-badge" title="GGUF 文件总大小">💾 ${escapeHtml(r.total_size_human)}${count}</span>`;
    }
    if (!r.has_gguf) {
        return `<span class="size-badge muted" title="该仓库无 GGUF 文件">💾 无 GGUF</span>`;
    }
    return `<span class="size-badge loading" title="正在获取文件大小">💾 计算中…</span>`;
}

// ⭐ 批量补全：走 /api/search/sizes 一次补齐一整片，而不是每个模型打一次
//    /api/search/size。
//    理由是 model_id 里的 `/` 编码后会膨胀，逐个请求既慢又会把日志刷满，
//    分片批量后 50 条搜索结果只需 1~3 个请求。
const SIZE_BATCH = 20;        // 每片多少个模型
const SIZE_BATCH_CONCURRENCY = 3;  // 同时发几片

async function fillMissingSizes(results) {
    const pending = results.filter(r =>
        r.has_gguf && !r.size_known && !sizeCache.has(`${r.source}::${r.id}`)
    );
    if (!pending.length) return;

    const container = document.getElementById('search-results');
    const batches = buildSizeBatches(pending);

    let cursor = 0;
    async function worker() {
        while (cursor < batches.length) {
            const { source, items } = batches[cursor++];
            const recs = await fetchSizes(items, source);
            const byId = new Map(recs.map(r => [r.model_id, r]));

            for (const item of items) {
                // 后端承诺「单个失败不影响其他条目」，但整片失败时这里兜底，
                // 否则卡片会永远停在“计算中…”
                const rec = byId.get(item.id) || {
                    model_id: item.id, gguf_count: 0, total_size: null,
                    total_size_human: '', size_known: false, error: 'no result',
                };
                sizeCache.set(`${source}::${item.id}`, rec);
                applySizeToCard(container, item, rec);
            }
        }
    }

    await Promise.all(
        Array.from({ length: Math.min(SIZE_BATCH_CONCURRENCY, batches.length) }, worker)
    );
    updateSizeRetryVisibility(results);
}

/**
 * 把待补全的模型按 source 分组、再按 SIZE_BATCH 切片。
 *
 * 分片是必需的：model_id 里的 "/" 经 URL 编码会变成 "%2F"，
 * 单条 id 就能膨胀到 50 字符上下，50 个拼进 query string 轻松超过
 * 2000 字符 —— 要么被中间代理截断，要么直接 414 URI Too Long。
 */
function buildSizeBatches(pending) {
    const bySource = new Map();
    for (const item of pending) {
        if (!bySource.has(item.source)) bySource.set(item.source, []);
        bySource.get(item.source).push(item);
    }

    const batches = [];
    for (const [source, items] of bySource) {
        for (let i = 0; i < items.length; i += SIZE_BATCH) {
            batches.push({ source, items: items.slice(i, i + SIZE_BATCH) });
        }
    }
    return batches;
}

async function fetchSizes(items, source) {
    const params = new URLSearchParams();
    params.set('source', source);
    for (const it of items) params.append('model_id', it.id);

    try {
        const res = await fetch(`${API}/api/search/sizes?${params.toString()}`);
        const data = await res.json();
        return Array.isArray(data.sizes) ? data.sizes : [];
    } catch (e) {
        // 让整片失败也降级成“未取到”，由重试按钮兜底
        return items.map(it => ({
            model_id: it.id, gguf_count: 0, total_size: null,
            total_size_human: '', size_known: false, error: e.message,
        }));
    }
}

async function fetchSize(modelId, source) {
    const key = `${source}::${modelId}`;
    if (sizeCache.has(key)) return sizeCache.get(key);
    try {
        const res = await fetch(
            `${API}/api/search/size?model_id=${encodeURIComponent(modelId)}&source=${encodeURIComponent(source)}`
        );
        const data = await res.json();
        sizeCache.set(key, data);
        return data;
    } catch (e) {
        const fail = { size_known: false, error: e.message, total_size_human: '', gguf_count: 0 };
        sizeCache.set(key, fail);
        return fail;
    }
}

function applySizeToCard(container, item, data) {
    const card = container.querySelector(`.model-card[data-id="${cssEscape(item.id)}"]`);
    if (!card) return;

    const old = card.querySelector('.size-badge');
    if (!old) return;

    let html;
    if (data && data.size_known) {
        const count = data.gguf_count > 1 ? ` · ${data.gguf_count} 个文件` : '';
        html = `<span class="size-badge" title="GGUF 文件总大小">💾 ${escapeHtml(data.total_size_human)}${count}</span>`;
    } else {
        const why = data && data.error ? `获取失败：${data.error}` : '上游未返回文件大小，点击重试';
        html = `<span class="size-badge unknown retryable" title="${escapeHtml(why)}">💾 未知</span>`;
    }

    old.outerHTML = html;
    const fresh = card.querySelector('.size-badge.retryable');
    if (fresh) {
        fresh.addEventListener('click', () => retrySize(item.id, card));
    }
}

async function retrySize(modelId, card) {
    const badge = card.querySelector('.size-badge');
    if (!badge) return;
    const source = currentResults.find(r => r.id === modelId)?.source || 'huggingface';
    sizeCache.delete(`${source}::${modelId}`);
    badge.outerHTML = '<span class="size-badge loading">💾 计算中…</span>';
    const data = await fetchSize(modelId, source);
    applySizeToCard(document.getElementById('search-results'), { id: modelId, source }, data);
}

function updateSizeRetryVisibility(results) {
    const btn = document.getElementById('size-retry');
    if (!btn) return;
    const missing = results.some(r =>
        r.has_gguf && !r.size_known && !(sizeCache.get(`${r.source}::${r.id}`) || {}).size_known
    );
    btn.classList.toggle('hidden', !missing);
}

// ============================================================
// 文件列表弹窗（"查看"）
// ============================================================
// 文件名过滤：纯前端，只隐藏不匹配的行，不重新请求。
// 每次打开新模型时清空过滤条件，避免上一次的残留条件。
function resetFileFilter() {
    const input = document.getElementById('file-filter-input');
    if (input) input.value = '';
    updateFileFilter();
}

function updateFileFilter() {
    const input = document.getElementById('file-filter-input');
    const countEl = document.getElementById('file-view-count');
    const fileList = document.getElementById('gguf-file-list');
    if (!input || !fileList) return;

    const kw = input.value.trim().toLowerCase();
    const items = fileList.querySelectorAll('.file-item');
    let shown = 0;
    items.forEach(item => {
        const name = (item.dataset.name || '').toLowerCase();
        const match = !kw || name.includes(kw);
        item.style.display = match ? '' : 'none';
        if (match) shown++;
    });

    if (countEl) {
        if (!items.length) countEl.textContent = '';
        else if (!kw) countEl.textContent = `共 ${items.length} 个文件`;
        else countEl.textContent = `匹配 ${shown} / ${items.length} 个文件`;
    }
    // 有过滤词但全部被隐藏时给个提示（复用 empty 样式）
    const emptyTip = fileList.querySelector('.file-filter-empty');
    if (kw && shown === 0 && !emptyTip) {
        const p = document.createElement('p');
        p.className = 'empty file-filter-empty';
        p.textContent = '没有匹配该关键词的文件';
        fileList.appendChild(p);
    } else if (!kw && emptyTip) {
        emptyTip.remove();
    }
    // 过滤改变了可见行 → 同步刷新「全选」三态与已选计数（只统计可见行）
    if (typeof updateSelectionState === 'function') updateSelectionState();
}

// 过滤框事件只绑一次（输入防抖，避免每敲一个字符都遍历）
(function bindFileFilter() {
    const input = document.getElementById('file-filter-input');
    const clearBtn = document.getElementById('file-filter-clear');
    if (input) input.addEventListener('input', debounce(updateFileFilter, 120));
    if (clearBtn) {
        clearBtn.addEventListener('click', () => {
            if (input) input.value = '';
            updateFileFilter();
        });
    }
})();

async function openFilesModal(modelId, source) {
    const modal = document.getElementById('download-modal');
    const fileList = document.getElementById('gguf-file-list');
    modal.classList.remove('hidden');
    fileList.innerHTML = '<p class="loading">加载文件列表中...</p>';
    resetFileFilter();

    try {
        const res = await fetch(
            `${API}/api/download/files?model_id=${encodeURIComponent(modelId)}&source=${encodeURIComponent(source)}`
        );
        const data = await res.json();

        if (data.error) {
            fileList.innerHTML = `<p class="error">${escapeHtml(data.error)}</p>`;
            return;
        }

        if (!data.files || !data.files.length) {
            fileList.innerHTML = '<p class="empty">该仓库没有 GGUF 文件</p>';
            return;
        }

        const totalHuman = data.total_size_human || '';

        fileList.innerHTML = `
            <p class="file-summary">
                <strong>${escapeHtml(modelId)}</strong><br>
                共 ${data.files.length} 个 GGUF 文件${totalHuman ? ` · 合计 ${escapeHtml(totalHuman)}` : ''}
                <span class="file-select-all-wrap">
                    <label class="select-all-label" title="勾选 / 取消勾选当前可见的全部文件">
                        <input type="checkbox" id="file-select-all">
                        全选
                    </label>
                    <span class="file-selected-count" id="file-selected-count"></span>
                </span>
            </p>
            ${data.files.map(f => `
                <div class="file-item" data-name="${escapeHtml(f.filename)}"
                     data-bytes="${Number(f.size) || 0}"
                     data-id="${escapeHtml(modelId)}" data-source="${escapeHtml(source)}">
                    <input type="checkbox" class="file-check"
                           data-file="${escapeHtml(f.filename)}"
                           title="选择该文件" aria-label="选择 ${escapeHtml(f.filename)}">
                    <span class="file-name">${escapeHtml(f.filename)}</span>
                    <span class="size">${escapeHtml(f.size_human || '未知')}</span>
                    <button class="start-download"
                            data-id="${escapeHtml(modelId)}"
                            data-file="${escapeHtml(f.filename)}"
                            data-source="${escapeHtml(source)}">
                        下载
                    </button>
                </div>
            `).join('')}
        `;
        updateFileFilter();
        updateSelectionState();

        fileList.querySelectorAll('.start-download').forEach(btn => {
            btn.addEventListener('click', async () => {
                btn.disabled = true;
                btn.textContent = '启动中...';
                try {
                    const r = await fetch(`${API}/api/download`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            model_id: btn.dataset.id,
                            filename: btn.dataset.file,
                            source: btn.dataset.source,
                        }),
                    });
                    const result = await r.json();
                    if (result.error) {
                        toast('下载启动失败: ' + result.error, 'error');
                        btn.disabled = false;
                        btn.textContent = '下载';
                        return;
                    }
                    modal.classList.add('hidden');
                    expandTaskPanel();
                    await refreshTasks();
                    toast('下载任务已启动', 'success');
                } catch (e) {
                    toast('请求失败: ' + e.message, 'error');
                    btn.disabled = false;
                    btn.textContent = '下载';
                }
            });
        });
    } catch (e) {
        fileList.innerHTML = `<p class="error">加载失败: ${escapeHtml(e.message)}</p>`;
    }
}

document.getElementById('cancel-download').addEventListener('click', () => {
    document.getElementById('download-modal').classList.add('hidden');
});
document.getElementById('close-modal').addEventListener('click', () => {
    document.getElementById('download-modal').classList.add('hidden');
});

// ============================================================
// 文件列表弹窗：多选下载
// ============================================================
// 勾选状态用事件委托绑在 #gguf-file-list 上——文件行是整表 innerHTML
// 重绘的（打开新模型 / 过滤），逐节点绑定会丢事件，这里只绑一次。
// 复选框本身是原生控件，重绘后勾选状态自然清零，无需额外清理。

function visibleFileItems() {
    const fileList = document.getElementById('gguf-file-list');
    if (!fileList) return [];
    return Array.from(fileList.querySelectorAll('.file-item')).filter(
        item => item.style.display !== 'none'
    );
}

/** 依据当前勾选情况刷新「全选」框、已选计数与批量按钮文案/可用性 */
function updateSelectionState() {
    const items = visibleFileItems();
    const checked = items.filter(i => i.querySelector('.file-check')?.checked);
    const count = checked.length;

    const all = document.getElementById('file-select-all');
    if (all) {
        // 三态：全勾 → 勾选；全未勾 → 不勾；部分勾 → 半选（indeterminate）
        all.checked = items.length > 0 && count === items.length;
        all.indeterminate = count > 0 && count < items.length;
    }

    const countEl = document.getElementById('file-selected-count');
    if (countEl) {
        const bytes = checked.reduce((s, i) => s + (Number(i.dataset.bytes) || 0), 0);
        countEl.textContent = count > 0 ? `已选 ${count} 个 · 合计 ${formatSize(bytes)}` : '';
    }

    const btn = document.getElementById('batch-download');
    if (btn) {
        btn.disabled = count === 0;
        btn.textContent = count > 0 ? `下载所选（${count}）` : '下载所选';
    }
}

// 勾选 / 取消勾选（含「全选」框）→ 刷新选中态
document.getElementById('gguf-file-list')?.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'file-select-all') {
        // 全选框：把当前可见文件行全部设为同一状态
        const on = t.checked;
        visibleFileItems().forEach(i => {
            const c = i.querySelector('.file-check');
            if (c) c.checked = on;
        });
        updateSelectionState();
        return;
    }
    if (t.classList && t.classList.contains('file-check')) {
        updateSelectionState();
    }
});

// 批量下载：收集勾选的文件名，一次性 POST /api/download/batch
document.getElementById('batch-download').addEventListener('click', async () => {
    const items = visibleFileItems().filter(i => i.querySelector('.file-check')?.checked);
    if (!items.length) return;

    const first = items[0];
    const modelId = first.dataset.id;
    const source = first.dataset.source;
    const filenames = items.map(i => i.querySelector('.file-check').dataset.file);

    const btn = document.getElementById('batch-download');
    btn.disabled = true;
    const prevText = btn.textContent;
    btn.textContent = '启动中...';

    try {
        const r = await fetch(`${API}/api/download/batch`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ model_id: modelId, filenames, source }),
        });
        const result = await r.json();
        if (result.error) {
            toast('批量下载启动失败: ' + result.error, 'error');
            btn.disabled = false;
            btn.textContent = prevText;
            return;
        }
        const modal = document.getElementById('download-modal');
        modal.classList.add('hidden');
        expandTaskPanel();
        await refreshTasks();
        const started = result.started ?? filenames.length;
        if (result.errors && result.errors.length) {
            toast(`已启动 ${started} 个下载，${result.errors.length} 个失败`, 'warning');
        } else {
            toast(`已启动 ${started} 个下载任务`, 'success');
        }
    } catch (e) {
        toast('请求失败: ' + e.message, 'error');
        btn.disabled = false;
        btn.textContent = prevText;
    }
});

// ============================================================
// 下载任务面板（右下角）
// ============================================================
const TASK_POLL_INTERVAL = 800;
let taskTimer = null;
let taskPanelCollapsed = false;
let lastTaskSnapshot = '';
let allFinishedAt = null;    // 所有任务结束的时刻，用于自动收起面板
let autoHideDeadline = null; // 自动收起的绝对时间点，用于显示倒计时
let autoHideTimer = null;    // 独立的 setTimeout，不依赖轮询
let countdownTimer = null;   // 倒计时文字刷新
// 首次 /api/tasks 拉取完成后才"武装"：此后 SSE 任务事件才可以影响面板显隐。
// 武装前（页面刚打开、轮询还在途中）收到的事件必然是连接后新产生的，照常处理。
let taskEventsArmed = false;
// 已弹过“结束”通知的任务 id：SSE 与轮询两条通道共用，避免同一条任务的
// 结束通知（下载完成/失败/取消）弹两次
const finishedToastSent = new Set();

function taskPanelEl() { return document.getElementById('task-panel'); }

function showTaskPanel() {
    const p = taskPanelEl();
    if (p.classList.contains('hidden')) {
        p.classList.remove('hidden');
        taskPanelCollapsed = false;
        applyCollapse();
    }
    startTaskPolling();
}

function expandTaskPanel() {
    showTaskPanel();
    taskPanelCollapsed = false;
    applyCollapse();
}

function applyCollapse() {
    const body = document.getElementById('task-panel-body');
    const caret = document.getElementById('task-panel-caret');
    body.classList.toggle('hidden', taskPanelCollapsed);
    caret.textContent = taskPanelCollapsed ? '▸' : '▾';
}

document.getElementById('task-panel-toggle').addEventListener('click', () => {
    taskPanelCollapsed = !taskPanelCollapsed;
    applyCollapse();
});

// ⭐ 手动关闭：立刻收起并停掉轮询，不必等自动收起。
//    clearTasks: true 一并清掉三样东西——本地任务缓存、服务端已结束的任务、
//    以及面板里的通知。不清本地缓存的话，残留的 __lastTasks 会在通知消息
//    到期回调 updatePanelVisibility() 时被误判成"服务端僵尸任务"，
//    触发一次多余的服务端清理（且 × 的语义就是"不再关注这些任务"）。
//    （clear_finished 不动进行中的任务，正在下载时点关闭是安全的。）
document.getElementById('task-panel-close').addEventListener('click', (e) => {
    e.stopPropagation();
    stopTaskPolling();
    hideTaskPanel({ clearTasks: true });
    renderNetSpeed(0, 0);
});

// ⭐ 面板底部不放「清除已结束」按钮：已结束的记录在面板自动收起时自动清掉。

// 注意：这里刻意不做"鼠标悬停暂停"。
// 面板固定在右下角，鼠标很容易正好停在它上面，一旦暂停就再也等不到收起时机，
// 弹窗会常驻不消失。改为显示倒计时 + 提供手动关闭按钮。

// ⭐ 面板底部不放「全部取消」按钮：取消在每个任务行上单独操作，
//    更精确，也不会误伤正在跑的任务。服务端已结束任务的清理统一走
//    hideTaskPanel({ clearTasks: true })（自动收起与手动 × 都会清）。

function startTaskPolling() {
    if (taskTimer) return;
    refreshTasks();
    taskTimer = setInterval(refreshTasks, TASK_POLL_INTERVAL);
}

function stopTaskPolling() {
    if (taskTimer) {
        clearInterval(taskTimer);
        taskTimer = null;
    }
}

async function refreshTasks() {
    try {
        const res = await fetch(`${API}/api/tasks`);
        const data = await res.json();
        const tasks = data.tasks || [];
        const prev = window.__lastTasks || [];
        window.__lastTasks = tasks;
        window.__prevTasks = prev.slice();

        // 任务刚结束 → 提示一次（SSE 与轮询两条通道共用 finishedToastSent 去重，
        // 一条任务结束会同时被 SSE 事件与轮询快照检出，不去重会弹两次“下载完成”）
        prev.forEach(old => {
            if (old.status !== 'downloading' && old.status !== 'pending') return;
            const now = tasks.find(t => t.id === old.id);
            if (!now) return;
            if (now.status === 'completed' || now.status === 'error' || now.status === 'cancelled') {
                toastIfJustFinished(now);
            }
        });

        renderTasks(tasks);
        renderNetSpeed(data.summary?.total_speed_bps || 0, data.summary?.active || 0);

        // 首次拉取完成后武装：__lastTasks 从此是可信的"任务真相"，
        // SSE 幽灵过滤依赖它（见 applyTaskUpdated）
        taskEventsArmed = true;

        // ⭐ 统一由 updatePanelVisibility 决定显隐：
        //    有下载任务 或 有通知消息 → 显示；都没有 → 收起。
        updatePanelVisibility();
    } catch (e) {
        // 静默失败
        // 兜底：即使请求挂了，倒计时也已排好，仍会按时收起
        // 拉取失败也武装：宁可退回"事件照常处理"的旧行为，
        // 也不把实时事件永久屏蔽在门外
        taskEventsArmed = true;
    }
}

// ---------- 自动收起 ----------
// 配置没拉取成功时的兜底秒数。
// ⚠️ 之前这里对"取值缺失/非法"返回 0，而 0 的语义是"永不自动收起"——
//    一旦 /api/config 加载失败或 values 还没就绪，面板就会永远杵在右下角。
//    现在缺失/非法一律回退到默认值，只有明确读到有效数字才按用户设置走。
const TASK_PANEL_AUTOHIDE_DEFAULT = 3;

function autoHideSeconds() {
    const v = APP_CONFIG.values && APP_CONFIG.values.task_panel_autohide;
    const n = Number(v);
    if (!Number.isFinite(n) || n <= 0) return TASK_PANEL_AUTOHIDE_DEFAULT;
    return Math.min(n, 3600);
}

/**
 * 统一决定右下角面板的显隐。
 *
 * 显示条件：有下载任务 或 有通知消息。
 * 收起时机：还有任务在跑 → 不收起；都结束了 → 按配置倒计时收起
 *          （用独立 setTimeout，不依赖轮询继续，避免轮询中断就永远不收）。
 */
function updatePanelVisibility() {
    const tasks = window.__lastTasks || [];
    const active = tasks.filter(
        t => t.status === 'pending' || t.status === 'downloading'
    ).length;

    // ⭐ 面板当前是收起状态（典型场景：页面刚加载完，本会话还没有任何任务活动），
    //    而服务端任务表里可能躺着以往已结束的任务——比如上次下载 / 更新结束后
    //    用户很快就刷新或关掉了页面，3 秒自动收起还没来得及把它们清掉（或清理
    //    请求失败）。这些历史记录不该在每次刷新时都把面板弹出来；只有进行中的
    //    任务才值得打断用户。顺手清掉（本地 + 服务端），避免下一轮轮询再拉一次。
    if (taskPanelEl().classList.contains('hidden') && active === 0) {
        if (tasks.length) {
            hideTaskPanel({ clearTasks: true });
        } else {
            stopTaskPolling();
        }
        renderNetSpeed(0, 0);
        return;
    }

    if (!tasks.length && messageCount() === 0) {
        stopTaskPolling();
        hideTaskPanel();
        renderNetSpeed(0, 0);
        return;
    }

    showTaskPanel();

    if (active > 0) {
        cancelAutoHide();          // 还在下载，不要倒计时
        return;
    }

    if (!tasks.length) {
        // ⭐ 只剩通知消息时，不再额外倒计时——
        //    否则面板会在 3 秒收起时顺手清掉还没到期的消息，
        //    导致"鼠标悬停想看久一点"失效。交给消息各自的存活时间即可，
        //    最后一条消失时会自动回调这里把面板收起。
        cancelAutoHide();
        return;
    }

    scheduleAutoHide();
}

function scheduleAutoHide() {
    const sec = autoHideSeconds();
    if (sec <= 0) {
        cancelAutoHide();
        return;
    }
    if (autoHideTimer) return;              // 已经在倒计时中，不重复排

    allFinishedAt = Date.now();
    autoHideDeadline = allFinishedAt + sec * 1000;

    autoHideTimer = setTimeout(() => {
        autoHideTimer = null;
        stopTaskPolling();
        hideTaskPanel({ clearTasks: true });   // ⭐ 收起时把任务记录一并清空
        renderNetSpeed(0, 0);
    }, sec * 1000);

    startCountdownTicker();
}

function cancelAutoHide() {
    if (autoHideTimer) {
        clearTimeout(autoHideTimer);
        autoHideTimer = null;
    }
    if (countdownTimer) {
        clearInterval(countdownTimer);
        countdownTimer = null;
    }
    allFinishedAt = null;
    autoHideDeadline = null;
    const hint = document.getElementById('task-autohide-hint');
    if (hint) hint.classList.add('hidden');
}

/** 每秒刷新"x 秒后自动收起"，让等待可见而不是毫无反馈 */
function startCountdownTicker() {
    if (countdownTimer) return;
    const tick = () => {
        const hint = document.getElementById('task-autohide-hint');
        if (!hint) return;
        if (!autoHideDeadline) {
            hint.classList.add('hidden');
            return;
        }
        const left = Math.max(0, Math.ceil((autoHideDeadline - Date.now()) / 1000));
        hint.textContent = `${left} 秒后自动收起`;
        hint.classList.remove('hidden');
    };
    tick();
    countdownTimer = setInterval(tick, 1000);
}

/** 收起右下角面板并复位状态，下次有任务时会重新弹出 */
/**
 * 收起右下角面板。
 *
 * @param {object} [opts]
 * @param {boolean} [opts.clearTasks=false] 是否连任务记录一起清空。
 *        自动收起时传 true：任务都结束了，界面上没必要留着；
 *        同时会通知服务端清掉已结束的任务，避免下次轮询又把它们拉回来。
 *        手动点 × 关闭时不传，仅隐藏，记录保留到本次会话结束。
 */
function hideTaskPanel(opts) {
    const clearTasks = !!(opts && opts.clearTasks);

    cancelAutoHide();
    taskPanelEl().classList.add('hidden');
    lastTaskSnapshot = '';   // 强制下次重绘，避免残留旧内容
    clearMessages();         // 面板收起时一并清掉通知，下次弹出不残留

    if (clearTasks) {
        window.__lastTasks = [];
        const list = document.getElementById('task-list');
        if (list) list.innerHTML = '';

        // 服务端也清掉已结束的任务（能走到这里说明没有进行中的任务）
        fetch(`${API}/api/tasks/clear`, { method: 'POST' }).catch(() => { /* 静默 */ });
    }
}

// ⭐ 取消 / 移除按钮用事件委托绑定在列表容器上（只绑一次）。
//    下载中面板每次进度变化都整表重绘 innerHTML，逐节点绑定的按钮在
//    mousedown 与 mouseup 之间就可能被替换掉，click 事件随之丢失——
//    用户点「取消」毫无反应（表现为"下载中无法取消"）。委托不受节点替换影响。
//    精准更新路径（applyTaskUpdated 的 replaceWith）也一并覆盖。
document.getElementById('task-list').addEventListener('click', async (e) => {
    const cancelBtn = e.target.closest('.task-cancel');
    if (cancelBtn) {
        cancelBtn.disabled = true;
        cancelBtn.textContent = '取消中';
        try {
            await fetch(`${API}/api/tasks/${cancelBtn.dataset.id}/cancel`, { method: 'POST' });
            lastTaskSnapshot = '';
            await refreshTasks();
        } catch (err) {
            cancelBtn.disabled = false;
            cancelBtn.textContent = '取消';
        }
        return;
    }
    const removeBtn = e.target.closest('.task-remove');
    if (removeBtn) {
        try {
            await fetch(`${API}/api/tasks/${removeBtn.dataset.id}`, { method: 'DELETE' });
            lastTaskSnapshot = '';
            await refreshTasks();
        } catch (err) { /* 静默 */ }
    }
});

function renderTasks(tasks) {
    const list = document.getElementById('task-list');

    const snapshot = tasks.map(t =>
        `${t.id}|${t.status}|${t.downloaded_bytes}|${t.total_bytes}|${Math.round(t.speed_bps)}`
    ).join(';');
    if (snapshot === lastTaskSnapshot) return;
    lastTaskSnapshot = snapshot;

    list.innerHTML = tasks.map(t => taskCardHtml(t)).join('');

    const active = tasks.filter(t => t.status === 'pending' || t.status === 'downloading').length;
    // 面板顶部不放标题文字：任务数量与状态由卡片和徽标表达即可

    const spinner = document.querySelector('.task-spinner');
    if (spinner) spinner.classList.toggle('idle', !active);
}

function taskCardHtml(t) {
    const pct = Math.max(0, Math.min(100, t.percent || 0));
    const isActive = t.status === 'pending' || t.status === 'downloading';
    const statusText = {
        pending: '排队中', downloading: '下载中', completed: '已完成',
        cancelled: '已取消', error: '失败',
    }[t.status] || t.status;

    const eta = (t.status === 'downloading' && t.eta_seconds)
        ? ` · 剩余 ${formatDuration(t.eta_seconds)}`
        : '';

    const sizeLine = t.total_bytes
        ? `${escapeHtml(t.downloaded_size_human)} / ${escapeHtml(t.total_size_human)}`
        : escapeHtml(t.downloaded_size_human);

    const speed = isActive && t.speed_human ? escapeHtml(t.speed_human) : '';
    const errLine = t.error ? `<div class="task-error">${escapeHtml(t.error)}</div>` : '';
    const pathLine = t.status === 'completed'
        ? `<div class="task-path">${escapeHtml(t.final_path || '')}</div>`
        : '';

    return `
        <div class="task-item task-${escapeHtml(t.status)}" data-task-id="${escapeHtml(String(t.id))}">
            <div class="task-item-head">
                <span class="task-name" title="${escapeHtml(t.model_id + '/' + t.filename)}">
                    ${escapeHtml(t.filename)}
                </span>
                <span class="task-status-badge status-${escapeHtml(t.status)}">${statusText}</span>
            </div>
            <div class="task-progress">
                <div class="task-progress-bar" style="width:${pct}%"></div>
            </div>
            <div class="task-meta">
                <span>${sizeLine} · ${pct.toFixed(1)}%</span>
                <span class="task-speed">${speed}${eta}</span>
            </div>
            ${errLine}
            ${pathLine}
            <div class="task-actions">
                ${isActive
                    ? `<button class="task-cancel" data-id="${escapeHtml(t.id)}">取消</button>`
                    : `<button class="task-remove" data-id="${escapeHtml(t.id)}">移除</button>`}
            </div>
        </div>
    `;
}

function renderNetSpeed(bps, active) {
    // ⭐ 顶部速度指示与面板标题栏都不显示速度。
    //    速度在每个任务行内显示（更直观对应到具体文件），
    //    这里只根据是否有活动任务切换 spinner 动效。
    const spinner = document.querySelector('.task-spinner');
    if (spinner) spinner.classList.toggle('idle', !(active > 0));
}

// ============================================================
// 本地模型管理（含批量操作、更新检测、过滤与排序）
// ============================================================
let localModels = [];
let lastScanDir = '';
let localScanned = false;        // 是否已经扫过一次（避免首次进页面就显示“无匹配”）
const selectedPaths = new Set();
const updateStatus = new Map();  // rel_path -> 检测结果

// ---------- 过滤 / 排序：全部在浏览器端完成 ----------
// 列表本来就一次性全量拿回来了，后端再排一遍纯属多跑一趟；
// 而且过滤不应触发重新扫盘（大目录扫一次要几秒）。
const VALIDITY_RANK = { valid: 0, incomplete: 1, corrupt: 2, unreadable: 3 };
const UPD_STATUS_RANK = {
    update_available: 0, local_mismatch: 1, check_failed: 2, up_to_date: 3, unknown: 4,
};

function localFilterKeyword() {
    const el = document.getElementById('local-filter-input');
    return ((el && el.value) || '').trim().toLowerCase();
}

function localFilterStatus() {
    const el = document.getElementById('local-filter-status');
    return (el && el.value) || 'all';
}

/** 把下拉框的值（如 "size-desc"）拆成 { key, dir }。 */
function localSortSpec() {
    const el = document.getElementById('local-sort');
    const v = (el && el.value) || 'default';
    const i = v.lastIndexOf('-');
    if (i < 0) return { key: v, dir: 'asc' };
    return { key: v.slice(0, i), dir: v.slice(i + 1) };
}

/**
 * 该行在“更新状态 / 检测 / 更新”语境下的唯一键。
 *
 * ⭐ 用后端返回的 rel_path（相对 MODEL_DIR），而不是界面上展示的 relative_path
 *    （相对扫描根）—— 当「扫描路径」指向 MODEL_DIR 的某个子目录或外部目录时，
 *    两者不同，用展示值去查注册表会一路“无来源记录”。
 */
function localRelKey(m) {
    return (m && (m.rel_path || m.relative_path)) || '';
}

/** 行内生效的更新状态：优先用刚检测出来的缓存，其次用扫描时带回来的。 */
function effectiveLocalStatus(m) {
    if (!m.has_update_info) return 'unknown';
    const cached = updateStatus.get(localRelKey(m));
    if (cached && cached.status) return cached.status;
    return m.last_check_status || 'unknown';
}

function matchLocalStatus(m, st) {
    switch (st) {
        case 'valid':            return !m.is_part && m.validity === 'valid';
        case 'incomplete':       return !!m.is_part;
        case 'corrupt':          return m.validity === 'corrupt' || m.validity === 'unreadable';
        case 'updatable':        return !!m.has_update_info;
        case 'unknown_source':   return !m.is_part && !m.has_update_info;
        case 'update_available': return effectiveLocalStatus(m) === 'update_available';
        default:                 return true;
    }
}

function matchesLocalFilter(m) {
    if (!matchLocalStatus(m, localFilterStatus())) return false;

    const kw = localFilterKeyword();
    if (!kw) return true;
    // rel_path 与 relative_path 都收进搜索范围：前者是相对模型目录的完整路径，
    // 后者是界面展示值，扫子目录/外部目录时两者不同，只搜一个会漏。
    const hay = `${m.filename || ''} ${m.relative_path || ''} ${m.rel_path || ''} `
        + `${m.model_id || ''} ${m.source || ''}`.toLowerCase();
    return hay.includes(kw);
}

function sortLocalModels(list) {
    const { key, dir } = localSortSpec();
    if (key === 'default') return list;   // 保持后端顺序：未完成缓存优先 + 修改时间倒序

    const sign = dir === 'desc' ? -1 : 1;
    const byName = (a, b) => String(a.filename || '').localeCompare(
        String(b.filename || ''), 'zh-Hans-CN', { numeric: true, sensitivity: 'base' }
    );
    const rank = (map, v) => (map[v] === undefined ? 9 : map[v]);

    const cmp = {
        name: byName,
        size: (a, b) => (a.size || 0) - (b.size || 0),
        time: (a, b) => (a.modified || 0) - (b.modified || 0),
        validity: (a, b) => rank(VALIDITY_RANK, a.validity) - rank(VALIDITY_RANK, b.validity) || byName(a, b),
        status: (a, b) => rank(UPD_STATUS_RANK, effectiveLocalStatus(a))
                         - rank(UPD_STATUS_RANK, effectiveLocalStatus(b)) || byName(a, b),
        // 有来源记录的排前面（“未知来源”沉底），再按来源名排。
        // ⚠️ 不要用 '~' 之类哨兵字符靠 localeCompare 压后 —— 各语言的排序规则
        //    对符号与字母的相对次序并不一致，结果会随运行环境变。
        source: (a, b) => ((a.source ? 0 : 1) - (b.source ? 0 : 1))
                          || String(a.source || '').localeCompare(String(b.source || ''))
                          || byName(a, b),
    }[key];

    if (!cmp) return list;
    return list.slice().sort((a, b) => cmp(a, b) * sign);
}

/** 应用过滤 + 排序，返回要渲染的那一批。 */
function applyLocalView(models) {
    return sortLocalModels((models || []).filter(matchesLocalFilter));
}

function localModifiedHtml(m) {
    if (m.modified_human) return escapeHtml(m.modified_human);
    if (!m.modified) return '';
    return escapeHtml(new Date(m.modified * 1000).toLocaleString());
}

/** 表头排序箭头 */
function sortArrow(key) {
    const { key: k, dir } = localSortSpec();
    if (k !== key) return '';
    return `<span class="sort-arrow">${dir === 'desc' ? '▼' : '▲'}</span>`;
}

function thHtml(key, label) {
    const active = localSortSpec().key === key;
    return `<th class="sortable${active ? ' sorted' : ''}" data-sort="${key}"
                title="点击按${label}排序">${label}${sortArrow(key)}</th>`;
}

function setLocalSort(key, dir) {
    const sel = document.getElementById('local-sort');
    if (!sel) return;
    const v = `${key}-${dir}`;
    const exists = Array.from(sel.options).some(o => o.value === v);
    sel.value = exists ? v : key;
    rerenderLocalList();
}

function updateLocalViewCount() {
    const el = document.getElementById('local-view-count');
    if (!el) return;
    if (!localScanned || !localModels.length) {
        el.textContent = '';
        return;
    }
    const shown = applyLocalView(localModels).length;
    el.textContent = shown === localModels.length
        ? `共 ${localModels.length} 个文件`
        : `显示 ${shown} / ${localModels.length} 个文件`;
}

/** 用当前数据重画列表（不重新扫盘），过滤/排序变化时调用。 */
function rerenderLocalList() {
    if (!localScanned) return;
    renderLocalModels(localModels, document.getElementById('local-results'), lastScanDir);
}

async function loadLocalModels() {
    // ⭐ 扫描路径已移到设置里，这里读配置值，不再有页面输入框
    const path = ((APP_CONFIG.values && APP_CONFIG.values.scan_path) || '').trim();
    const container = document.getElementById('local-results');
    container.innerHTML = '<p class="loading">扫描中...</p>';
    selectedPaths.clear();

    try {
        const res = await fetch(`${API}/api/models?path=${encodeURIComponent(path)}`);
        const data = await res.json();
        if (data.error) {
            container.innerHTML = `<p class="error">${escapeHtml(data.error)}</p>`;
            return;
        }
        localModels = data.models || [];
        lastScanDir = data.scan_dir || '';
        localScanned = true;
        renderLocalModels(localModels, container, lastScanDir);
    } catch (e) {
        container.innerHTML = `<p class="error">扫描失败: ${escapeHtml(e.message)}</p>`;
    }
}

function localSummaryHtml(models, scanDir) {
    const total = models.reduce((s, m) => s + (m.size || 0), 0);
    const upgradable = models.filter(m => m.has_update_info).length;
    const parts = models.filter(m => m.is_part);
    const partHtml = parts.length
        ? ` · <span class="warn-inline">${parts.length} 个未完成缓存占用 `
          + `${escapeHtml(formatSize(parts.reduce((a, b) => a + (b.size || 0), 0)))}</span>`
        : '';
    return `
        <p class="scan-summary">
            扫描目录: ${escapeHtml(scanDir)} · 共 ${models.length} 个文件 ·
            占用 ${escapeHtml(formatSize(total))} · ${upgradable} 个可检测更新
            ${partHtml}
            <span class="summary-hint">（点表头可排序）</span>
        </p>
    `;
}

function renderLocalModels(models, container, scanDir) {
    if (!container) return;

    if (!models || !models.length) {
        container.innerHTML = `<p class="empty">在 ${escapeHtml(scanDir || '默认目录')} 未找到本地模型</p>`;
        updateSelectionUI();
        updateLocalViewCount();
        return;
    }

    const visible = applyLocalView(models);

    const head = `
        <thead>
            <tr>
                <th class="col-check"></th>
                ${thHtml('name', '文件名')}
                ${thHtml('size', '大小')}
                ${thHtml('validity', '有效性')}
                ${thHtml('source', '来源')}
                ${thHtml('status', '更新状态')}
                ${thHtml('time', '修改时间')}
                <th>相对路径</th>
                <th class="col-ops">操作</th>
            </tr>
        </thead>
    `;

    // ⭐ 过滤后没有任何行：把工具栏留住（否则用户没办法清掉过滤条件）
    const body = visible.length
        ? `
        <tbody>
            ${visible.map(m => `
                <tr data-path="${escapeHtml(m.path)}" data-rel="${escapeHtml(localRelKey(m))}"
                    class="${m.is_part ? 'row-part' : ''}">
                    <td class="col-check">
                        <input type="checkbox" class="row-check" data-path="${escapeHtml(m.path)}"
                               data-rel="${escapeHtml(localRelKey(m))}"
                               ${selectedPaths.has(m.path) ? 'checked' : ''}
                               aria-label="选择 ${escapeHtml(m.filename)}">
                    </td>
                    <td>${escapeHtml(m.filename)}</td>
                    <td class="nowrap">${escapeHtml(m.size_human)}</td>
                    <td>${validityBadgeHtml(m)}</td>
                    <td class="source-cell">
                        ${m.has_update_info
                            ? `<span class="src-badge">${escapeHtml(sourceLabel(m.source))}</span>
                               <span class="src-id" title="${escapeHtml(m.model_id || '')}">${escapeHtml(m.model_id || '')}</span>`
                            : '<span class="src-none">未知来源</span>'}
                    </td>
                    <td class="status-cell" data-rel="${escapeHtml(localRelKey(m))}">
                        ${statusCellHtml(m)}
                    </td>
                    <td class="nowrap">${localModifiedHtml(m)}</td>
                    <td class="path-cell">${escapeHtml(m.relative_path)}</td>
                    <td class="col-ops">
                        <button class="op-btn check-one" data-rel="${escapeHtml(localRelKey(m))}"
                                ${m.has_update_info ? '' : 'disabled title="无来源记录，无法检测"'}>检测</button>
                        <button class="op-btn update-one" data-rel="${escapeHtml(localRelKey(m))}"
                                ${m.has_update_info ? '' : 'disabled title="无来源记录，无法更新"'}>更新</button>
                        <button class="delete-btn" data-path="${escapeHtml(m.path)}">删除</button>
                    </td>
                </tr>
            `).join('')}
        </tbody>
        `
        : `<tbody><tr><td colspan="9" class="local-no-match">
               没有符合当前过滤条件的模型（共 ${models.length} 个）
           </td></tr></tbody>`;

    container.innerHTML = localSummaryHtml(models, scanDir)
        + `<table class="model-table">${head}${body}</table>`;

    bindLocalEvents(container);
    bindSortHeaders(container);
    updateSelectionUI();
    updateLocalViewCount();
}

/** 表头点击排序：同一列再点一次反向 */
function bindSortHeaders(container) {
    container.querySelectorAll('th.sortable').forEach(th => {
        th.addEventListener('click', () => {
            const key = th.dataset.sort;
            const cur = localSortSpec();
            let dir;
            if (cur.key === key) {
                dir = cur.dir === 'asc' ? 'desc' : 'asc';
            } else {
                // 体积/时间默认从大到小（用户更关心最大的、最新的）
                dir = (key === 'size' || key === 'time') ? 'desc' : 'asc';
            }
            setLocalSort(key, dir);
        });
    });
}

// ---------- 工具栏事件 ----------
(function bindLocalToolbar() {
    const input = document.getElementById('local-filter-input');
    const clearBtn = document.getElementById('local-filter-clear');
    const statusSel = document.getElementById('local-filter-status');
    const sortSel = document.getElementById('local-sort');

    if (input) input.addEventListener('input', debounce(rerenderLocalList, 150));
    if (clearBtn) {
        clearBtn.addEventListener('click', () => {
            if (input) input.value = '';
            rerenderLocalList();
        });
    }
    if (statusSel) statusSel.addEventListener('change', rerenderLocalList);
    if (sortSel) sortSel.addEventListener('change', rerenderLocalList);
})();

/**
 * 有效性徽标。
 * 取消/失败的下载会留下 .gguf.part，以前界面完全看不到也删不掉，
 * 现在作为"未完成"单独列出，可直接删除或用「清理缓存」一次性清掉。
 */
function validityBadgeHtml(m) {
    const v = m.validity || 'unknown';
    const map = {
        valid:      { cls: 'valid',      text: '有效',   tip: '完整的 GGUF 文件（文件头校验通过）' },
        incomplete: { cls: 'incomplete', text: '未完成', tip: '下载中断/被取消留下的 .part 缓存，可直接删除' },
        corrupt:    { cls: 'corrupt',    text: '损坏',   tip: '文件头不是 GGUF，可能下载损坏，建议重新下载' },
        unreadable: { cls: 'unknown',    text: '无法读取', tip: '无法打开文件，检查权限或磁盘' },
        unknown:    { cls: 'unknown',    text: '未知',   tip: '未做校验' },
    };
    const b = map[v] || map.unknown;
    return `<span class="val-badge ${b.cls}" title="${escapeHtml(b.tip)}">${b.text}</span>`;
}

// ⭐ 清理所有 .part 缓存文件
document.getElementById('clear-cache-btn').addEventListener('click', async () => {
    const parts = (localModels || []).filter(m => m.is_part);
    if (!parts.length) {
        toast('没有未完成的缓存文件', 'info');
        return;
    }
    const bytes = parts.reduce((a, b) => a + (b.size || 0), 0);
    if (!confirmDialog(`确定删除 ${parts.length} 个未完成的缓存文件（共 ${formatSize(bytes)}）？`)) return;

    try {
        const res = await fetch(`${API}/api/models/clear-cache`, { method: 'POST' });
        const data = await safeJson(res);
        // data.error 是后端整体异常；部分失败走下面的 failed 逐条展示
        if (data.__parseError || !res.ok || data.error) {
            showDeleteFailure(data, res.status);
            return;
        }
        const n = (data.deleted || []).length;
        toast(n ? `已清理 ${n} 个缓存文件，释放 ${formatSize(data.freed_bytes || 0)}` : '没有可清理的缓存',
              n ? 'success' : 'info');
        // ⭐ 旧逻辑完全忽略 failed：被占用/无权限的 .part 静默残留，界面却提示「已清理」
        const bad = data.failed || [];
        if (bad.length) {
            const first = bad[0] || {};
            toast([
                `${bad.length} 个缓存文件清理失败：${first.error || '未知原因'}`,
                first.hint || '',
            ].filter(Boolean).join('｜'), 'error', 10);
        }
        await loadLocalModels();
    } catch (e) {
        toast(`清理失败：${e}`, 'error', 10);
    }
});

function statusCellHtml(m) {
    if (!m.has_update_info) {
        return '<span class="upd-badge unknown" title="手动放入的文件没有来源记录">—</span>';
    }
    const cached = updateStatus.get(localRelKey(m));
    if (cached) return updateBadgeHtml(cached);

    const last = m.last_check_status;
    if (last) {
        const text = {
            up_to_date: '已是最新', update_available: '有更新',
            local_mismatch: '不完整', check_failed: '检测失败',
        }[last] || last;
        return `<span class="upd-badge ${escapeHtml(last)}">${escapeHtml(text)}</span>`;
    }
    return '<span class="upd-badge idle" title="尚未检测">未检测</span>';
}

function updateBadgeHtml(r) {
    if (!r) return '';
    const text = {
        up_to_date: '已是最新', update_available: '有更新',
        local_mismatch: '不完整', check_failed: '检测失败', unknown: '—',
    }[r.status] || r.status;
    const title = r.message || '';
    return `<span class="upd-badge ${escapeHtml(r.status)}" title="${escapeHtml(title)}">${escapeHtml(text)}</span>`;
}

/**
 * 删除失败统一提示：主因 + 可操作建议 + 原始错误。
 * ⭐ 错误停留 10 秒，避免任务面板里的 3 秒自动消失让用户「看不到提示」。
 */
function showDeleteFailure(data, status) {
    const err = (data && data.error) || `HTTP ${status}：删除失败`;
    const hint = (data && data.hint) || '';
    const detail = (data && data.detail) || '';
    const parts = [err];
    if (hint) parts.push(hint);
    if (detail && detail !== err) parts.push(`原始错误：${detail}`);
    toast(parts.join('｜'), 'error', 10);
}

/**
 * 删除前若自动卸载了 llama.cpp 中正在服务的模型，必须让用户知道服务已停，
 * 否则会出现「删完文件后 llama.cpp 怎么不响应了」的困惑。
 */
function unloadNotice(data) {
    const n = ((data && data.unload && data.unload.unloaded) || []).length;
    return n ? `已自动卸载 ${n} 个正在加载的模型，llama.cpp 服务已停止，需要时请重新加载` : '';
}

function bindLocalEvents(container) {
    // 行选择
    container.querySelectorAll('.row-check').forEach(cb => {
        cb.addEventListener('change', () => {
            if (cb.checked) selectedPaths.add(cb.dataset.path);
            else selectedPaths.delete(cb.dataset.path);
            updateSelectionUI();
        });
    });

    // 单文件删除
    container.querySelectorAll('.delete-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
            if (!confirmDialog('确定删除该模型文件？此操作不可恢复。')) return;
            try {
                const res = await fetch(
                    `${API}/api/models?file_path=${encodeURIComponent(btn.dataset.path)}`,
                    { method: 'DELETE' }
                );
                const data = await safeJson(res);
                // ⭐ 任何失败形态都要有可见提示：HTTP 非 2xx / success===false / error / 非 JSON 响应。
                //    旧逻辑只判 data.error，后端返回 {success:false} 时会误报「已删除」。
                if (!res.ok || data.__parseError || data.success === false || data.error) {
                    showDeleteFailure(data, res.status);
                    return;
                }
                const note = unloadNotice(data);
                if (note) toast(`已删除｜${note}`, 'info', 10);
                else toast('已删除', 'success');
                loadLocalModels();
            } catch (e) {
                toast('删除请求失败: ' + e.message, 'error', 10);
            }
        });
    });

    // 单行检测
    container.querySelectorAll('.check-one').forEach(btn => {
        btn.addEventListener('click', async () => {
            const rel = btn.dataset.rel;
            btn.disabled = true;
            btn.textContent = '检测中';
            try {
                const res = await fetch(
                    `${API}/api/models/check-one?rel_path=${encodeURIComponent(rel)}`
                );
                const r = await res.json();
                if (!res.ok) {
                    // ⭐ 兜底：接口报错时响应体里没有 message/status，
                    //    直接用它会导致界面显示"xxx：undefined"。
                    throw new Error(r.detail || r.error || `HTTP ${res.status}`);
                }
                updateStatus.set(rel, r);
                applyStatusToRow(container, rel, r);
                // 兜底文案：任何情况下都不显示 undefined
                const text = r.message || r.error || r.status || '检测完成';
                toast(`${rel}：${text}`, r.status === 'check_failed' ? 'error' : 'info');
            } catch (e) {
                toast('检测失败: ' + e.message, 'error');
            } finally {
                btn.disabled = false;
                btn.textContent = '检测';
            }
        });
    });

    // 单行更新
    container.querySelectorAll('.update-one').forEach(btn => {
        btn.addEventListener('click', async () => {
            const rel = btn.dataset.rel;
            btn.disabled = true;
            btn.textContent = '更新中';
            try {
                const res = await fetch(`${API}/api/models/update`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ rel_paths: [rel] }),
                });
                const r = await res.json();
                if (r.started_count) {
                    toast(`已开始更新 ${rel}`, 'success');
                    expandTaskPanel();
                    await refreshTasks();
                } else {
                    toast(r.skipped?.[0]?.reason || '未能启动更新', 'warning');
                }
            } catch (e) {
                toast('更新失败: ' + e.message, 'error');
            } finally {
                btn.disabled = false;
                btn.textContent = '更新';
            }
        });
    });
}

function applyStatusToRow(container, rel, r) {
    const cell = container.querySelector(`.status-cell[data-rel="${cssEscape(rel)}"]`);
    if (cell) cell.innerHTML = updateBadgeHtml(r);
}

function updateSelectionUI() {
    const n = selectedPaths.size;
    const counter = document.getElementById('selected-count');
    if (counter) counter.textContent = `已选 ${n} 个`;

    const all = document.getElementById('select-all');
    const boxes = document.querySelectorAll('.row-check');
    if (all && boxes.length) {
        all.checked = n === boxes.length;
        all.indeterminate = n > 0 && n < boxes.length;
    }

    ['batch-check', 'batch-update', 'batch-delete'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.disabled = n === 0;
    });
}

document.getElementById('scan-btn').addEventListener('click', loadLocalModels);

document.getElementById('select-all').addEventListener('change', e => {
    const checked = e.target.checked;
    document.querySelectorAll('.row-check').forEach(cb => {
        cb.checked = checked;
        if (checked) selectedPaths.add(cb.dataset.path);
        else selectedPaths.delete(cb.dataset.path);
    });
    updateSelectionUI();
});

function selectedRelPaths() {
    const rels = [];
    document.querySelectorAll('.row-check').forEach(cb => {
        if (cb.checked && cb.dataset.rel) rels.push(cb.dataset.rel);
    });
    return rels;
}

// 批量检测
document.getElementById('batch-check').addEventListener('click', async () => {
    const rels = selectedRelPaths();
    if (!rels.length) return;
    toast(`正在检测 ${rels.length} 个模型...`, 'info');
    try {
        const res = await fetch(`${API}/api/models/check`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ rel_paths: rels }),
        });
        const data = await res.json();
        const container = document.getElementById('local-results');
        (data.results || []).forEach(r => {
            updateStatus.set(r.rel_path, r);
            applyStatusToRow(container, r.rel_path, r);
        });
        const s = data.summary || {};
        toast(`检测完成：${s.up_to_date || 0} 个最新，${s.update_available || 0} 个有更新，`
              + `${s.local_mismatch || 0} 个不完整，${s.check_failed || 0} 个失败`, 'success');
    } catch (e) {
        toast('检测失败: ' + e.message, 'error');
    }
});

// 批量更新
document.getElementById('batch-update').addEventListener('click', async () => {
    const rels = selectedRelPaths();
    if (!rels.length) return;
    if (!confirmDialog(`确定更新选中的 ${rels.length} 个模型？会重新下载并覆盖。`)) return;
    try {
        const res = await fetch(`${API}/api/models/update`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ rel_paths: rels }),
        });
        const r = await res.json();
        if (r.started_count) {
            toast(`已启动 ${r.started_count} 个更新任务`, 'success');
            expandTaskPanel();
            await refreshTasks();
        }
        if (r.skipped && r.skipped.length) {
            toast(`${r.skipped.length} 个被跳过：${r.skipped[0].reason}`, 'warning');
        }
    } catch (e) {
        toast('更新失败: ' + e.message, 'error');
    }
});

// 批量删除
document.getElementById('batch-delete').addEventListener('click', async () => {
    const paths = Array.from(selectedPaths);
    if (!paths.length) return;
    if (!confirmDialog(`确定删除选中的 ${paths.length} 个模型文件？此操作不可恢复。`)) return;
    try {
        const res = await fetch(`${API}/api/models/batch-delete`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ file_paths: paths }),
        });
        const r = await safeJson(res);
        // 整体异常才提前返回；部分成功/部分失败继续走下面的逐条提示
        if (r.__parseError || !res.ok || r.error) {
            showDeleteFailure(r, res.status);
            loadLocalModels();
            return;
        }
        if (r.deleted_count) {
            const msg = `已删除 ${r.deleted_count} 个文件`;
            const note = unloadNotice(r);
            if (note) toast(`${msg}｜${note}`, 'info', 10);
            else toast(msg, 'success');
        }
        if (r.failed && r.failed.length) {
            const first = r.failed[0] || {};
            toast([
                `${r.failed.length} 个删除失败：${first.error || '未知原因'}`,
                first.hint || '',
            ].filter(Boolean).join('｜'), 'error', 10);
        }
        loadLocalModels();
    } catch (e) {
        toast('删除失败: ' + e.message, 'error');
    }
});

// 检测全部 / 更新全部
document.getElementById('check-all-btn').addEventListener('click', async () => {
    toast('正在检测所有模型...', 'info');
    try {
        const res = await fetch(`${API}/api/models/check`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ rel_paths: [] }),
        });
        const data = await res.json();
        // 检测完成由事件流（check_completed）推送，这里只需把结果
        // 灌进缓存即可，无需再整表重扫磁盘。
        (data.results || []).forEach(r => updateStatus.set(r.rel_path, r));
        refreshLocalBadgesOnly();
        const s = data.summary || {};
        toast(`检测完成：${s.up_to_date || 0} 最新 / ${s.update_available || 0} 有更新 / `
              + `${s.local_mismatch || 0} 不完整 / ${s.check_failed || 0} 失败`, 'success');
    } catch (e) {
        toast('检测失败: ' + e.message, 'error');
    }
});

document.getElementById('update-all-btn').addEventListener('click', async () => {
    const rels = localModels.filter(m => m.has_update_info).map(localRelKey);
    if (!rels.length) {
        toast('没有可更新的模型（需要有来源记录）', 'warning');
        return;
    }
    if (!confirmDialog(`确定更新全部 ${rels.length} 个模型？会重新下载并覆盖。`)) return;
    try {
        const res = await fetch(`${API}/api/models/update`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ rel_paths: rels }),
        });
        const r = await res.json();
        if (r.started_count) {
            toast(`已启动 ${r.started_count} 个更新任务`, 'success');
            expandTaskPanel();
            await refreshTasks();
        }
    } catch (e) {
        toast('更新失败: ' + e.message, 'error');
    }
});

// 检测源取值 → 徽标/提示文案（与设置面板下拉框、后端 UPDATE_CHECK_SOURCES 对应）
const UPDATE_SOURCE_LABELS = {
    record: '按记录来源',
    huggingface: 'HuggingFace',
    'hf-mirror': 'HF-Mirror',
    modelscope: 'ModelScope',
};

// 来源取值 → 展示文案（搜索卡片 / 本地列表的来源徽标）。
// ⚠️ 只用于**显示**；data-source 等传给后端的属性必须保持原始值（huggingface / hf-mirror / modelscope）。
const SOURCE_LABELS = {
    huggingface: 'HuggingFace',
    'hf-mirror': 'HF-Mirror',
    modelscope: 'ModelScope',
};

function sourceLabel(source) {
    return SOURCE_LABELS[source] || source || '';
}

async function renderScheduleBadge(sched) {
    const el = document.getElementById('schedule-badge');
    if (!el) return;
    if (!sched) {
        try {
            sched = await (await fetch(`${API}/api/models/schedule`)).json();
        } catch (e) {
            el.textContent = '';
            return;
        }
    }
    // 旧版本接口不返回 source 时按默认值展示
    const srcLabel = UPDATE_SOURCE_LABELS[sched.source] || UPDATE_SOURCE_LABELS.record;
    if (!sched.enabled) {
        el.textContent = '定期检测：未启用';
        el.className = 'schedule-badge off';
    } else {
        el.textContent = `定期检测：每 ${sched.interval_minutes} 分钟（${srcLabel}）`;
        el.className = 'schedule-badge on';
    }
    el.title = (sched.last_run_at
        ? `上次检测：${new Date(sched.last_run_at * 1000).toLocaleString()}`
        : '尚未执行过定期检测') + `\n检测源：${srcLabel}`;
}

// ============================================================
// 设置面板
// ============================================================
const SETTING_FIELDS = {
    // 数据源与日志（Web 面板直接调，不再依赖 docker-compose.yml）
    'set-log-buffer': 'log_buffer_size',
    'set-autohide': 'task_panel_autohide',
    'set-scan-path': 'scan_path',
    'set-hf-connect': 'hf_connect_timeout',
    'set-hf-read': 'hf_read_timeout',
    'set-hf-retries': 'hf_max_retries',
    'set-hf-budget': 'hf_search_budget',
    'set-llama-url': 'llamacpp_url',
    'set-llama-key': 'llamacpp_api_key',
    'set-llama-path': 'llamacpp_reload_path',
    'set-llama-cmd': 'llamacpp_reload_cmd',
    'set-update-interval': 'update_check_interval_minutes',
    'set-max-downloads': 'max_concurrent_downloads',
};
// 下拉型设置（不走统一数字/文本解析）
const SETTING_SELECTS = {
    'set-log-level': 'log_level',
    'set-llama-flavor': 'llamacpp_flavor',
    'set-update-source': 'update_check_source',
};

// 需要从界面值转换回配置值的下拉（默认不转换）
// ⚠️ 之前无脑 toUpperCase()，导致小写的 llamacpp_flavor 回填为空——
//    下拉框选中值丢失，保存时又把空值提交上去。
const SETTING_SELECT_CAST = {
    'set-log-level': v => String(v).toUpperCase(),
    'set-llama-flavor': v => String(v).toLowerCase(),
    'set-update-source': v => String(v).toLowerCase(),
};

const SETTING_CHECKS = {
    'set-llama-enabled': 'llamacpp_enabled',
    'set-llama-on-download': 'llamacpp_reload_on_download',
    'set-update-enabled': 'update_check_enabled',
};

document.getElementById('settings-btn').addEventListener('click', openSettings);
document.getElementById('close-settings').addEventListener('click', closeSettings);
document.getElementById('settings-cancel').addEventListener('click', closeSettings);

function openSettings() {
    const modal = document.getElementById('settings-modal');
    modal.classList.remove('hidden');
    fillSettingsForm();
}

function closeSettings() {
    document.getElementById('settings-modal').classList.add('hidden');
}

function fillSettingsForm() {
    const v = APP_CONFIG.values || {};
    Object.entries(SETTING_FIELDS).forEach(([id, key]) => {
        const el = document.getElementById(id);
        if (el && v[key] !== undefined) el.value = v[key];
    });
    Object.entries(SETTING_CHECKS).forEach(([id, key]) => {
        const el = document.getElementById(id);
        if (el) el.checked = !!v[key];
    });
    Object.entries(SETTING_SELECTS).forEach(([id, key]) => {
        const el = document.getElementById(id);
        if (!el || v[key] === undefined || v[key] === '') return;
        const cast = SETTING_SELECT_CAST[id];
        el.value = cast ? cast(v[key]) : String(v[key]);
    });
    const mode = v.llamacpp_reload_mode || 'http';
    const sel = document.getElementById('set-llama-mode');
    if (sel) sel.value = mode;
    syncLlamaModeFields(mode);
}

function syncLlamaModeFields(mode) {
    document.querySelectorAll('[data-mode]').forEach(row => {
        row.classList.toggle('hidden', row.dataset.mode !== mode);
    });
}

document.getElementById('set-llama-mode').addEventListener('change', e => {
    syncLlamaModeFields(e.target.value);
});

document.getElementById('settings-save').addEventListener('click', async () => {
    const values = {};
    Object.entries(SETTING_FIELDS).forEach(([id, key]) => {
        const el = document.getElementById(id);
        if (!el || el.value === '') return;
        const num = Number(el.value);
        values[key] = Number.isNaN(num) ? el.value : num;
    });
    Object.entries(SETTING_CHECKS).forEach(([id, key]) => {
        const el = document.getElementById(id);
        if (el) values[key] = el.checked;
    });
    Object.entries(SETTING_SELECTS).forEach(([id, key]) => {
        const el = document.getElementById(id);
        if (el && el.value) values[key] = el.value;
    });
    const modeSel = document.getElementById('set-llama-mode');
    if (modeSel) values.llamacpp_reload_mode = modeSel.value;

    try {
        const res = await fetch(`${API}/api/config`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ values }),
        });
        const data = await res.json();

        // ⭐ 无论结果如何，先关掉模态框（放在 try 最前面确保执行）
        closeSettings();

        if (!res.ok || data.success === false) {
            toast('保存失败: ' + (data.error || JSON.stringify(data.rejected || data)), 'error');
            return;
        }

        if (data.rejected && Object.keys(data.rejected).length) {
            toast(`部分设置未生效：${Object.keys(data.rejected).join('、')}`, 'warning');
        } else {
            toast('设置已保存并已重新加载 ✓', 'success');
        }

        // ⭐ 保存后完整重新加载配置并让所有依赖生效：
        //    - 重新拉取配置（页脚版本、级别徽标、扫描路径徽标、消息时长）
        //    - 重画日志（级别/条数变了，视图要跟着变）
        //    - 重画本地列表（扫描路径可能刚改过）
        await loadConfig();
        renderLogLevelBadge();
        renderScanPathBadge();
        updateLogCount();
        renderAllLogs();
        if (document.getElementById('tab-local').classList.contains('active')) {
            await loadLocalModels();
        }
    } catch (e) {
        closeSettings();
        toast('保存失败: ' + e.message, 'error');
    }
});

document.getElementById('settings-reset').addEventListener('click', async () => {
    if (!confirmDialog('确定恢复为环境变量中的默认值？当前 Web 设置将被清除。')) return;
    try {
        await fetch(`${API}/api/config/reset`, { method: 'POST' });
        await loadConfig();
        fillSettingsForm();
        renderLogLevelBadge();
        renderScanPathBadge();
        updateLogCount();
        renderAllLogs();
        toast('已恢复默认值', 'success');
    } catch (e) {
        toast('恢复失败: ' + e.message, 'error');
    }
});

// ⭐ 重新扫描：新增/删除模型后让路由模式重新读盘
document.getElementById('llama-refresh').addEventListener('click', async () => {
    const out = document.getElementById('llama-probe-result');
    out.textContent = '正在重新扫描...';
    out.style.whiteSpace = 'pre-line';
    try {
        const res = await fetch(`${API}/api/llamacpp/refresh`, { method: 'POST' });
        const r = await safeJson(res);
        if (r.__parseError) { out.textContent = '✕ ' + r.error; return; }
        const models = r.models || [];
        renderLlamaModels(models);

        const flav = r.flavor ? ` [${r.flavor}]` : '';
        if (r.ok) {
            out.textContent = `已重新扫描${flav}，共 ${models.length} 个模型`;
            toast(`已重新扫描${flav}，服务端识别到 ${models.length} 个模型`, 'success');
        } else if (r.hint === 'use_docker_restart') {
            // 普通 server 的情况：给出明确的 docker restart 指引
            out.textContent = r.error;
            out.className = 'probe-result bad';
            toast('普通 llama-server 不支持刷新，请用 Docker 命令重启', 'warning');
        } else {
            out.textContent = `重新扫描失败${flav}：${r.error || '未知错误'}`;
            out.className = 'probe-result bad';
            toast(`重新扫描失败${flav}：${r.error || '未知错误'}`, 'error');
        }
    } catch (e) {
        out.textContent = '重新扫描失败: ' + e.message;
        out.className = 'probe-result bad';
        toast('重新扫描失败: ' + e.message, 'error');
    }
});

// ⭐ 查看服务端模型列表
document.getElementById('llama-models').addEventListener('click', async () => {
    const out = document.getElementById('llama-probe-result');
    out.textContent = '正在拉取模型列表...';
    try {
        const res = await fetch(`${API}/api/llamacpp/models`);
        const r = await safeJson(res);
        if (r.__parseError) { out.textContent = '✕ ' + r.error; return; }
        const models = r.models || [];
        renderLlamaModels(models);
        out.textContent = r.ok ? `服务端有 ${models.length} 个模型` : `拉取失败：${r.error || '未知'}`;
        if (!r.ok) toast('拉取失败：' + (r.error || '未知'), 'error');
    } catch (e) {
        out.textContent = '拉取失败: ' + e.message;
        toast('拉取模型列表失败: ' + e.message, 'error');
    }
});

/** 渲染服务端模型列表（带状态与"加载"按钮） */
function renderLlamaModels(models) {
    const box = document.getElementById('llama-model-list');
    if (!box) return;
    if (!models.length) {
        box.innerHTML = '<p class="empty">服务端没有返回模型</p>';
        box.classList.remove('hidden');
        return;
    }
    box.innerHTML = `
        <p class="llama-list-title">服务端识别到的模型（${models.length}）</p>
        ${models.map(m => `
            <div class="llama-model-row">
                <span class="llama-model-id">${escapeHtml(m.id)}</span>
                <span class="llama-model-status ${escapeHtml(m.status || '')}">${escapeHtml(m.status || '-')}</span>
                <button class="btn-link llama-load-btn" data-model="${escapeHtml(m.id)}">加载</button>
            </div>
        `).join('')}
    `;
    box.querySelectorAll('.llama-load-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
            // ⭐ 关键：直接传模型 id，不要拼路径
            //   llama.cpp 路由模式要求 model 字段 = GET /models 返回的 data[].id
            //   它可能是 "Qwen3-48B-Q4_K_M.gguf"、"qwen-coder" 或
            //   "ggml-org/gemma-3-4b-it-GGUF:Q4_K_M"，拼 .gguf 会破坏 id
            const modelId = btn.dataset.model;
            btn.disabled = true;
            const origText = btn.textContent;
            btn.textContent = '加载中...';
            try {
                const res = await fetch(`${API}/api/llamacpp/reload`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    // model_path 传真实 id；后端 _pick_model_id() 会在 /models 列表里匹配
                    body: JSON.stringify({ model_path: modelId }),
                });
                const r = await safeJson(res);
                if (r.__parseError) {
                    toast('加载失败: ' + r.error, 'error');
                    return;
                }
                if (r.ok) {
                    toast(`已请求加载 ${modelId}` + (r.no_restart ? '（未重启）' : ''), 'success');
                    // 刷新状态，显示新加载的模型
                    setTimeout(() => document.getElementById('llama-status').click(), 800);
                } else {
                    toast(`加载失败：${r.error || '未知'}`, 'error');
                }
            } catch (e) {
                toast('加载失败: ' + e.message, 'error');
            } finally {
                btn.disabled = false;
                btn.textContent = origText;
            }
        });
    });
    box.classList.remove('hidden');
}

// ⭐ 自动诊断：探测服务端类型并推荐正确配置
document.getElementById('llama-diagnose').addEventListener('click', async () => {
    const el = document.getElementById('llama-probe-result');
    el.textContent = '诊断中...';
    el.className = 'probe-result';
    el.style.whiteSpace = 'pre-line';
    try {
        // 先探测状态（带 flavor）
        const res = await fetch(`${API}/api/llamacpp/status`);
        const d = await safeJson(res);
        if (d.__parseError) {
            el.textContent = '✕ ' + d.error;
            el.className = 'probe-result bad';
            return;
        }
        const p = d.probe || {};
        const flavor = d.detected_flavor || d.flavor || 'unknown';
        const base = (d.url || '').replace(/\/$/, '');

        // ⭐ 直接测试路由模式专属端点 /models（官方端点）
        //   这是分水岭：存在 → router；404 → 不是 router
        let routerInfo = '';
        try {
            const r4 = await fetch(`${API}/api/llamacpp/proxy?path=/models`);
            const rj4 = await safeJson(r4);
            if (!rj4.__parseError) {
                if (rj4.status === 200 || rj4.ok) {
                    const items = (rj4.data || rj4.body || {}).data || [];
                    const ids = items.map(it => it.id).filter(Boolean);
                    routerInfo = `\n✓ 路由端点 /models 可用（发现 ${ids.length} 个模型）`;
                    if (ids.length) {
                        routerInfo += `\n  模型 id：${ids.slice(0, 5).join(', ')}${ids.length > 5 ? '...' : ''}`;
                    }
                } else {
                    routerInfo = `\nℹ 路由端点 /models 返回 ${rj4.status || '?'}，可能不是路由模式`;
                }
            }
        } catch (e) {
            routerInfo = `\nℹ 无法验证 /models 端点（${e.message}）`;
        }

        // 再试重载（用默认端点）
        let reloadInfo = '';
        let reloadResult = null;
        try {
            const r2 = await fetch(`${API}/api/llamacpp/reload`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ model_path: null }),
            });
            reloadResult = await safeJson(r2);
            if (!reloadResult.__parseError) {
                if (reloadResult.ok) {
                    reloadInfo = `\n✓ 重载成功（端点：${reloadResult.endpoint}，未重启容器）`;
                    if (reloadResult.model_id) {
                        reloadInfo += `\n  加载的模型：${reloadResult.model_id}`;
                    }
                } else if (reloadResult.fallback) {
                    reloadInfo = `\n✓ HTTP 失败，已自动用 Docker 命令重载成功`;
                } else {
                    reloadInfo = `\n✕ 重载失败：${reloadResult.error || '未知'}`;
                    // 显示已尝试的端点
                    if (reloadResult.tried && reloadResult.tried.length) {
                        reloadInfo += `\n  已尝试：${reloadResult.tried.join(', ')}`;
                    }
                }
            }
        } catch (e) {
            reloadInfo = `\n✕ 重载测试异常：${e.message}`;
        }

        // 再试刷新（官方方式：GET /models?reload=1）
        let refreshInfo = '';
        try {
            const r3 = await fetch(`${API}/api/llamacpp/refresh`, { method: 'POST' });
            const rj3 = await safeJson(r3);
            if (!rj3.__parseError) {
                if (rj3.ok) {
                    refreshInfo = `\n✓ 刷新成功（端点：${rj3.endpoint}，发现 ${rj3.models_count || 0} 个模型）`;
                } else if (rj3.hint === 'use_docker_restart') {
                    refreshInfo = '\nℹ 普通 server 不支持刷新（正常，用 Docker 重启即可）';
                } else {
                    refreshInfo = `\n✕ 刷新失败：${rj3.error || ''}`;
                }
            }
        } catch (e) {
            refreshInfo = `\n✕ 刷新测试异常：${e.message}`;
        }

        // ⭐ 针对性建议
        let suggestion = '';
        if (flavor === 'server' && (!reloadResult || !reloadResult.ok)) {
            suggestion = [
                '\n',
                '═══════════════════════════════════════════════════════',
                '💡 当前是普通 llama-server（单模型模式）',
                '═══════════════════════════════════════════════════════',
                '  普通 server 的 HTTP 热重载端点 /update 在默认 Docker 镜像中',
                '  通常未编译，因此重载只能用 Docker 命令：',
                '    设置 → 重载方式 → Shell 命令',
                '    命令：docker restart llama-cpp-server',
                '',
                '  若想「不重启切换模型」，需改为路由模式：',
                '    1. 在 docker-compose.yml 中【移除】LLAMA_ARG_MODEL（-m）',
                '    2. 保留 LLAMA_ARG_MODELS_DIR=/models',
                '    3. 保留 LLAMA_ARG_MODELS_MAX=1（同时只加载 1 个）',
                '    4. docker compose up -d 重建',
                '    5. 回来把「服务端类型」改为「路由模式」',
                '═══════════════════════════════════════════════════════',
            ].join('\n');
        } else if (flavor === 'router' && reloadResult && !reloadResult.ok) {
            suggestion = [
                '\n',
                '═══════════════════════════════════════════════════════',
                '💡 路由模式重载失败，手动验证步骤：',
                '═══════════════════════════════════════════════════════',
                `  # 1. 看路由端点是否存在 + 模型列表`,
                `  curl '${base}/models'`,
                `  # 2. 先刷新模型源（让服务端重新扫描磁盘）`,
                `  curl '${base}/models?reload=1'`,
                `  # 3. 用第 1 步返回的 id 加载模型（⚠️ 不是文件名）`,
                `  curl -X POST '${base}/models/load' \\`,
                `       -H 'Content-Type: application/json' \\`,
                `       -d '{"model":"<第1步返回的 id>"}'`,
                '═══════════════════════════════════════════════════════',
            ].join('\n');
        }

        const report = [
            `服务端类型：${flavor}${d.flavor_match === false ? ' ⚠ 与配置不符' : ''}`,
            `连接状态：${p.reachable ? '✓ 可达' : '✕ 不可达'}`,
            p.endpoint ? `探测端点：${p.endpoint}` : '',
            routerInfo,
            reloadInfo,
            refreshInfo,
            suggestion,
        ].filter(Boolean).join('\n');

        el.textContent = report;
        el.className = 'probe-result ' + (p.reachable ? 'ok' : 'bad');

        if (flavor === 'router' && reloadResult && reloadResult.ok) {
            toast('诊断完成：路由模式正常，重载成功（未重启）', 'success');
        } else if (flavor === 'server' && reloadResult && reloadResult.ok) {
            toast('诊断完成：服务端正常，重载端点可用', 'success');
        } else if (flavor === 'server') {
            toast('诊断完成：建议使用 Docker 命令方式重载', 'warning');
        } else {
            toast('诊断完成，请查看详情', 'warning');
        }
    } catch (e) {
        el.textContent = '✕ ' + e.message;
        el.className = 'probe-result bad';
    }
});

document.getElementById('llama-probe').addEventListener('click', async () => {
    const el = document.getElementById('llama-probe-result');
    el.textContent = '测试中...';
    try {
        const res = await fetch(`${API}/api/llamacpp/status`);
        const d = await safeJson(res);
        if (d.__parseError) {
            el.textContent = '✕ ' + d.error;
            el.className = 'probe-result bad';
            return;
        }
        const p = d.probe || {};
        el.textContent = p.reachable
            ? `✓ 在线（${p.endpoint || ''} ${p.status_code || ''}）`
            : `✕ ${p.error || '不可达'}`;
        el.className = 'probe-result ' + (p.reachable ? 'ok' : 'bad');
    } catch (e) {
        el.textContent = '✕ ' + e.message;
        el.className = 'probe-result bad';
    }
});

document.getElementById('llama-reload').addEventListener('click', async () => {
    const el = document.getElementById('llama-probe-result');
    el.textContent = '重载中...';
    el.className = 'probe-result';
    el.style.whiteSpace = 'pre-line';
    try {
        const res = await fetch(`${API}/api/llamacpp/reload`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ model_path: null }),
        });
        const r = await safeJson(res);
        if (r.__parseError) {
            el.textContent = '✕ ' + r.error;
            el.className = 'probe-result bad';
            return;
        }

        const ep = r.endpoint ? ` (${r.endpoint})` : '';
        const flav = r.flavor ? ` [${r.flavor}]` : '';
        const method = r.method || 'http';

        if (r.ok) {
            if (r.no_restart) {
                // 路由模式热切换：未重启容器
                let msg = `✓ 模型已热切换（未重启服务）${ep}${flav}`;
                if (r.model_id) {
                    msg += `\n  模型：${r.model_id}`;
                }
                el.textContent = msg;
                el.className = 'probe-result ok';
                toast(`模型已热切换：${r.model_id || '默认'}，无需重启`, 'success');
            } else if (r.fallback) {
                // HTTP 失败，用了 docker 命令
                el.textContent = `✓ 重载成功（HTTP 失败，已自动用 Docker 命令重启）\n命令：${r.command || ''}`;
                el.className = 'probe-result ok';
                toast('llama.cpp 已通过 Docker 命令重启', 'success');
            } else if (method === 'command') {
                el.textContent = `✓ 重载成功（Shell 命令）\n命令：${r.command || ''}`;
                el.className = 'probe-result ok';
                toast('llama.cpp 已通过命令重载', 'success');
            } else {
                el.textContent = '✓ 已重载' + ep + flav;
                el.className = 'probe-result ok';
                toast('llama.cpp 已重新加载' + ep, 'success');
            }
            // ⭐ 重载成功后自动刷新模型列表
            setTimeout(() => {
                document.getElementById('llama-models').click();
            }, 1500);
        } else if (r.hint === 'configure_docker_cmd') {
            // 未配置 docker 命令
            el.textContent = r.error || '请配置 Docker 重载命令';
            el.className = 'probe-result bad';
            toast('请先在设置中配置 Docker 重载命令', 'warning');
        } else {
            const detail = r.error || r.reason || '未知错误';
            el.textContent = '✕ ' + detail;
            el.className = 'probe-result bad';
            toast(`重载失败${flav}：${r.error || r.endpoint || '未知'}`, 'error');
        }
    } catch (e) {
        el.textContent = '✕ ' + e.message;
        el.className = 'probe-result bad';
    }
});

// ============================================================
// 日志面板
// ============================================================
let logEntries = [];
let lastLogId = 0;
let logTimer = null;
let logPaused = false;
let bufferStats = null;

const LOG_POLL_INTERVAL = 2000;
const LOG_MAX_ENTRIES = 2000;
const LOG_MAX_DOM_NODES = 1500;

const LEVEL_ORDER = { DEBUG: 10, INFO: 20, WARNING: 30, ERROR: 40, CRITICAL: 50 };

function onLogsTabEnter() { startLogPolling(); }
function onLogsTabLeave() { stopLogPolling(); }

function startLogPolling() {
    if (logPaused) { setLogStatus('已暂停', true); return; }
    if (logTimer) return;
    setLogStatus('运行中', false);
    fetchLogs();
    logTimer = setInterval(fetchLogs, LOG_POLL_INTERVAL);
}

function stopLogPolling() {
    if (logTimer) { clearInterval(logTimer); logTimer = null; }
    setLogStatus('已暂停', true);
}

async function fetchLogs() {
    if (!document.getElementById('log-follow').checked) return;

    try {
        const res = await fetch(`${API}/api/logs?since=${lastLogId}&limit=1000`);
        const data = await res.json();
        if (!data || !data.logs || !data.logs.length) {
            updateBufferStats();
            return;
        }

        const fresh = [];
        for (const log of data.logs) {
            if (log.id > lastLogId) {
                lastLogId = log.id;
                fresh.push(log);
            }
        }

        if (fresh.length) {
            logEntries.push(...fresh);
            if (logEntries.length > LOG_MAX_ENTRIES) {
                logEntries = logEntries.slice(-LOG_MAX_ENTRIES);
            }
            appendLogLines(fresh);
        }

        updateLogCount();
        updateBufferStats();
    } catch (e) { /* 静默 */ }
}

async function updateBufferStats() {
    try {
        const res = await fetch(`${API}/api/logs/stats`);
        bufferStats = await res.json();
    } catch (e) { bufferStats = null; }
    updateLogCount();
}

/**
 * 当前最低显示级别。
 *
 * ⭐ 级别选择已从日志页移除，统一由「设置 / 数据源与日志 / 日志级别」决定，
 *    这里直接读配置值，不再有页面下拉（避免两处配置互相打架）。
 */
function currentMinLevel() {
    const name = (APP_CONFIG.values && APP_CONFIG.values.log_level) || 'INFO';
    return LEVEL_ORDER[String(name).toUpperCase()] || 0;
}

/** 在工具栏显示当前生效级别，让"为什么看不到 DEBUG"有处可查 */
function renderLogLevelBadge() {
    const el = document.getElementById('log-level-badge');
    if (!el) return;
    const name = ((APP_CONFIG.values && APP_CONFIG.values.log_level) || 'INFO').toUpperCase();
    el.textContent = `级别 ${name}`;
    el.className = `log-level-badge lv-${name.toLowerCase()}`;
    el.title = `当前生效的日志级别：${name}（在「设置」里修改）`;
}

function currentKeyword() {
    return (document.getElementById('log-search').value || '').trim();
}

function parseKeyword(raw) {
    const m = /^\/(.+)\/([ims]*)$/.exec(raw || '');
    if (m) {
        try {
            return { regex: new RegExp(m[1], m[2] + 'i'), text: null };
        } catch (e) {
            return { regex: null, text: raw };
        }
    }
    return { regex: null, text: (raw || '').toLowerCase() };
}

function passesFilter(log) {
    const minNum = currentMinLevel();
    if (minNum && (LEVEL_ORDER[log.level] || 0) < minNum) return false;

    const kw = parseKeyword(currentKeyword());
    if (kw.regex) return kw.regex.test(`${log.name || ''} ${log.message || ''}`);
    if (kw.text) return `${log.name || ''} ${log.message || ''}`.toLowerCase().includes(kw.text);
    return true;
}

function getFilteredLogs() { return logEntries.filter(passesFilter); }
function logViewEl() { return document.getElementById('log-view'); }
function isAtBottom(el) { return el.scrollHeight - el.scrollTop - el.clientHeight < 40; }

function buildLogLine(log) {
    const row = document.createElement('div');
    row.className = `log-line log-${(log.level || '').toLowerCase()}`;
    row.dataset.id = log.id;

    const time = document.createElement('span');
    time.className = 'log-time';
    time.textContent = log.time || '';

    const lvl = document.createElement('span');
    lvl.className = 'log-lvl';
    const badge = document.createElement('span');
    badge.className = 'lvl-badge';
    badge.textContent = log.level || '';
    lvl.appendChild(badge);

    const name = document.createElement('span');
    name.className = 'log-name';
    name.textContent = log.name || '';
    name.title = log.name || '';

    const msg = document.createElement('span');
    msg.className = 'log-msg';
    const highlighted = highlightMatch(log.message || '', currentKeyword());
    if (highlighted !== null) msg.innerHTML = highlighted;
    else msg.textContent = log.message || '';

    row.append(time, lvl, name, msg);
    return row;
}

function appendLogLines(logs) {
    const view = logViewEl();
    const placeholder = view.querySelector('.log-placeholder');
    if (placeholder) placeholder.remove();

    const visible = logs.filter(passesFilter);
    if (!visible.length) return false;

    const wasAtBottom = isAtBottom(view);
    const frag = document.createDocumentFragment();
    for (const log of visible) frag.appendChild(buildLogLine(log));
    view.appendChild(frag);

    trimDomNodes(view);

    if (document.getElementById('log-autoscroll').checked && wasAtBottom) {
        view.scrollTop = view.scrollHeight;
    }
    return true;
}

function renderAllLogs() {
    const view = logViewEl();
    const filtered = getFilteredLogs();

    if (!filtered.length) {
        view.innerHTML = logEntries.length
            ? '<div class="log-placeholder">当前过滤条件下无匹配日志</div>'
            : '<div class="log-placeholder">暂无日志</div>';
        updateLogCount();
        return;
    }

    const start = Math.max(0, filtered.length - LOG_MAX_DOM_NODES);
    const frag = document.createDocumentFragment();
    for (let i = start; i < filtered.length; i++) frag.appendChild(buildLogLine(filtered[i]));
    view.innerHTML = '';
    view.appendChild(frag);

    if (document.getElementById('log-autoscroll').checked) view.scrollTop = view.scrollHeight;
    updateLogCount();
}

function trimDomNodes(view) {
    let overflow = view.childElementCount - LOG_MAX_DOM_NODES;
    while (overflow-- > 0 && view.firstElementChild) view.removeChild(view.firstElementChild);
}

function highlightMatch(text, rawKeyword) {
    if (!rawKeyword) return null;
    const escaped = escapeHtml(text);
    try {
        const { regex, text: plain } = parseKeyword(rawKeyword);
        if (regex) return escaped.replace(new RegExp(regex.source, regex.flags), m => `<mark>${m}</mark>`);
        const safe = plain.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return escaped.replace(new RegExp(safe, 'gi'), m => `<mark>${m}</mark>`);
    } catch (e) { return null; }
}

function updateLogCount() {
    const el = document.getElementById('log-count');
    if (!el) return;
    const shown = getFilteredLogs().length;
    const buf = bufferStats ? ` · 缓冲 ${bufferStats.size}/${bufferStats.capacity}` : '';
    el.textContent = `${shown} / ${logEntries.length} 条${buf}`;
    el.title = `当前过滤后 ${shown} 条，本地共缓存 ${logEntries.length} 条${buf}`;
}

function setLogStatus(text, paused) {
    const dot = document.querySelector('#log-status .status-dot');
    const label = document.getElementById('log-status-text');
    const box = document.getElementById('log-status');
    if (label) label.textContent = text;
    if (box) box.classList.toggle('paused', !!paused);
    if (dot) dot.classList.toggle('blink', !paused);
}

function logsToText() {
    return getFilteredLogs().map(l => `${l.time} [${l.level}] ${l.name}: ${l.message}`).join('\n');
}

function exportLogs() {
    const text = logsToText();
    if (!text) { toast('当前没有可导出的日志', 'warning'); return; }
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gguf-manager-${stamp}.log`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

async function copyLogs() {
    const text = logsToText();
    if (!text) { toast('当前没有可复制的日志', 'warning'); return; }
    try {
        await navigator.clipboard.writeText(text);
        setLogStatus('已复制', false);
        setTimeout(() => setLogStatus(logTimer ? '运行中' : '已暂停', !logTimer), 1500);
    } catch (e) {
        toast('浏览器拒绝了剪贴板访问，改为导出文件', 'warning');
        exportLogs();
    }
}

// 日志级别只在「设置 / 数据源与日志」里配置；保存后由 settingsSaved 触发 renderAllLogs
document.getElementById('log-search').addEventListener('input', debounce(() => renderAllLogs(), 200));
document.getElementById('log-search-clear').addEventListener('click', () => {
    document.getElementById('log-search').value = '';
    renderAllLogs();
});
document.getElementById('log-autoscroll').addEventListener('change', () => {
    if (document.getElementById('log-autoscroll').checked) logViewEl().scrollTop = logViewEl().scrollHeight;
});
document.getElementById('log-follow').addEventListener('change', e => {
    if (e.target.checked) { logPaused = false; startLogPolling(); }
    else { stopLogPolling(); setLogStatus('已暂停', true); }
});
document.getElementById('log-refresh').addEventListener('click', () => fetchLogs());
document.getElementById('log-export').addEventListener('click', exportLogs);
document.getElementById('log-copy').addEventListener('click', copyLogs);

document.getElementById('log-clear-view').addEventListener('click', async () => {
    logEntries = [];
    try {
        const res = await fetch(`${API}/api/logs/stats`);
        const stats = await res.json();
        lastLogId = stats.max_id || lastLogId;
    } catch (e) { /* 保持原游标 */ }
    logViewEl().innerHTML = '<div class="log-placeholder">视图已清空，新日志将继续出现</div>';
    updateLogCount();
});

// ============================================================
// 工具函数
// ============================================================
function escapeHtml(str) {
    if (str == null) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function cssEscape(str) {
    if (window.CSS && typeof window.CSS.escape === 'function') return window.CSS.escape(str);
    return String(str).replace(/["\\]/g, '\\$&');
}

function formatSize(bytes) {
    if (!bytes) return '';
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    let v = bytes, i = 0;
    while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
    return v.toFixed(2) + ' ' + units[i];
}

function formatSpeed(bps) {
    if (!bps || bps <= 0) return '0 B/s';
    const units = ['B/s', 'KB/s', 'MB/s', 'GB/s'];
    let v = bps, i = 0;
    while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
    return (i === 0 ? Math.round(v) : v.toFixed(1)) + ' ' + units[i];
}

function formatDuration(sec) {
    if (!sec || sec < 0 || !isFinite(sec)) return '--';
    const s = Math.round(sec);
    if (s < 60) return `${s} 秒`;
    const m = Math.floor(s / 60), rs = s % 60;
    if (m < 60) return `${m} 分 ${rs} 秒`;
    const h = Math.floor(m / 60);
    return `${h} 小时 ${m % 60} 分`;
}

function debounce(fn, wait) {
    let timer = null;
    return function (...args) {
        clearTimeout(timer);
        timer = setTimeout(() => fn.apply(this, args), wait);
    };
}

// ============================================================
// 状态事件流
// ============================================================
/**
 * 用 SSE（EventSource）订阅后端 /api/events，把“状态变化”从
 * “手动检测 + 定时轮询”改成“被动接收”。
 *
 * 这直接修掉了“更新状态没有及时更新，需要手动检测”的问题：
 *   · 下载完成      → registry 写入 → model_updated → 自动刷新对应行
 *   · 更新检测完成   → check_completed → 徽标全部刷新 + 调度器徽标更新
 *   · 任务状态变化   → task_updated → 任务行实时更新（替代 800ms 轮询）
 *   · 配置变更       → config_changed → 徽标 / 扫描路径等重新拉取
 *   · 定期检测启停   → scheduler_tick → 徽标更新
 *
 * EventSource 会自动重连；断线期间错过的事件在重连时通过
 * Last-Event-ID 请求头补回放（后端按 id 回放）。
 */
const eventState = {
    source: null,
    lastEventId: 0,
    connected: false,
};

function startEventStream() {
    if (eventState.source) return;          // 已连接，不重复起
    if (!window.EventSource) return;        // 极老浏览器兜底（几乎不会走到）

    const url = `${API}/api/events`;
    const es = new EventSource(url);
    eventState.source = es;

    es.onopen = () => {
        eventState.connected = true;
        // 重连成功：把可能错过的模型状态整体刷新一次
        if (eventState.lastEventId > 0 && isLocalTabVisible()) {
            refreshLocalStatusQuietly();
        }
    };

    es.onerror = () => {
        eventState.connected = false;
        // EventSource 会自动重试，这里不用自己重建
    };

    // ---- 通用事件分发 ----
    es.onmessage = (ev) => {
        eventState.lastEventId = parseEventId(ev);
    };

    es.addEventListener('model_updated', (ev) => {
        const d = safeEventData(ev);
        eventState.lastEventId = parseEventId(ev);
        if (!d || !isLocalTabVisible()) return;
        applyModelUpdated(d);
    });

    es.addEventListener('check_completed', (ev) => {
        const d = safeEventData(ev);
        eventState.lastEventId = parseEventId(ev);
        if (!isLocalTabVisible()) return;
        applyCheckCompleted(d);
    });

    es.addEventListener('task_updated', (ev) => {
        const d = safeEventData(ev);
        eventState.lastEventId = parseEventId(ev);
        applyTaskUpdated(d && d.task);
    });

    // ⚠️ 修复：旧回调写成 `() => { ... parseEventId(ev) ... }`，而 ev 从未在作用域里，
    //    一进来就 ReferenceError，loadConfig() 根本没机会执行 ——
    //    「设置保存后页面徽标不刷新」的根因就在这里。
    es.addEventListener('config_changed', (ev) => {
        eventState.lastEventId = parseEventId(ev);
        loadConfig();                      // 重新拉配置，徽标/路径等跟着变
        rerenderLocalList();               // 扫描路径可能刚改，过滤/排序视图重画
    });

    es.addEventListener('scheduler_tick', (ev) => {
        const d = safeEventData(ev);
        eventState.lastEventId = parseEventId(ev);
        if (d) renderScheduleBadge(d);
    });
}

function parseEventId(ev) {
    const id = parseInt(ev.lastEventId || '0', 10);
    return isNaN(id) ? eventState.lastEventId : Math.max(eventState.lastEventId, id);
}

function safeEventData(ev) {
    try { return ev.data ? JSON.parse(ev.data) : null; }
    catch (e) { return null; }
}

function isLocalTabVisible() {
    const t = document.getElementById('tab-local');
    return !!(t && t.classList.contains('active'));
}

// ---- 事件处理：精准刷新，避免整表重扫 ----
function applyModelUpdated(d) {
    const rel = d && d.rel_path;
    if (!rel) return;

    // 1) 更新前端缓存的状态，保证下次渲染能拿到
    if (d.status) {
        updateStatus.set(rel, { status: d.status, message: '', rel_path: rel });
    }

    // 2) 若当前列表里就有这一行，只刷新它的状态单元格 + 来源单元格
    const cell = document.querySelector(
        `#local-results .status-cell[data-rel="${cssEscape(rel)}"]`
    );
    const row = cell && cell.closest('tr');
    if (row) {
        // 找模型对象：优先用现有数据，缺则按当前列表匹配
        const m = findLocalModelByRel(rel);
        if (m) {
            // 同步最新状态到行内数据
            if (d.reason === 'remove') {
                m.has_update_info = false;
            } else if (d.status) {
                m.last_check_status = d.status;
            }
            cell.innerHTML = statusCellHtml(m);
        }
        return;
    }

    // 3) 行不在当前 DOM（如整表重渲过、或第一次进来），做一次静默整表刷新
    refreshLocalStatusQuietly();
}

/**
 * 任务刚结束（completed / error / cancelled）时弹一条通知，并用 finishedToastSent
 * 去重。SSE 事件与 800ms 轮询是两条独立通道，同一条任务的结束会同时被两者检出，
 * 不去重就会弹两次“下载完成”。调用方需先确认这是“本会话内刚结束”的任务
 * （wasRunning），历史 / 重连回放已结束事件不弹。
 */
function toastIfJustFinished(task) {
    const id = String(task.id);
    if (finishedToastSent.has(id)) return;
    finishedToastSent.add(id);
    if (task.status === 'completed') {
        toast(`下载完成：${task.filename}`, 'success');
        if (document.getElementById('tab-local').classList.contains('active')) {
            loadLocalModels();
        }
    } else if (task.status === 'error') {
        toast(`下载失败：${task.filename}（${task.error || '未知错误'}）`, 'error');
    } else if (task.status === 'cancelled') {
        toast(`已取消：${task.filename}`, 'info');
    }
}

function applyTaskUpdated(task) {
    if (!task) return;

    const finished = task.status !== 'pending' && task.status !== 'downloading';

    // ⭐ 幽灵过滤：SSE 断线重连时会补回放断线期间错过的事件，其中可能躺着
    //    早已结束任务的“下载中”进度事件（下载中以 0.4s 节流广播，一次下载能
    //    留下几十上百条）。轮询 /api/tasks 拿到的才是任务列表的真相：武装后，
    //    真相里不存在的“进行中”任务是历史幽灵——原样处理会弹出任务面板、
    //    插一个永远不会结束的下载中卡片（刷新页面最常见的复现路径）。
    //    武装前不过滤：那时收到的事件必然是连接后新产生的。
    if (!finished && taskEventsArmed) {
        const truth = window.__lastTasks || [];
        if (!truth.some(t => t.id === task.id)) return;
    }

    // ⭐ 已结束的任务（completed / cancelled / error）只更新界面，不改变面板显隐，
    //    也不进任务列表缓存。两类来源会送达已结束任务：断线重连的补回放、
    //    以及本页面内刚结束的实时事件。对它们无脑 showTaskPanel() 并塞进
    //    __lastTasks，会让刷新页面都弹出任务面板（一直显示到自动收起倒计时
    //    走完）。服务端 /api/tasks 才是任务列表的真相，轮询一到就会用真实
    //    数据覆盖，回放的历史事件只是“幽灵”。
    if (finished) {
        // 先判断这条是否“本会话内刚结束”：只有曾在快照里处于进行中/排队的任务
        // 才弹通知，回放的历史已结束事件（刷新页面 / SSE 重连补回放）不会误弹。
        const oldPrev = window.__prevTasks || [];
        const oldOne = oldPrev.find(t => t.id === task.id);
        const wasRunning = !!oldOne
            && (oldOne.status === 'pending' || oldOne.status === 'downloading');

        // 维护 __prevTasks 快照（供后续事件判断，及非结束分支覆盖）
        const pi = oldPrev.findIndex(t => t.id === task.id);
        if (pi >= 0) {
            oldPrev[pi] = task;
            window.__prevTasks = oldPrev;
        }

        // 本页面内刚结束的任务：面板此时开着，卡片要换成结束态
        const done = document.querySelector(
            `.task-item[data-task-id="${cssEscape(String(task.id))}"]`
        );
        if (done) {
            const wrapper = document.createElement('div');
            wrapper.innerHTML = taskCardHtml(task).trim();
            const newEl = wrapper.firstChild;
            newEl.dataset.taskId = String(task.id);
            done.replaceWith(newEl);
            lastTaskSnapshot = '';   // 下次轮询重绘以服务端数据为准
        }

        // 刚结束才弹；SSE 与轮询两条通道共用 finishedToastSent 去重，
        // 同一条任务的“下载完成/失败/取消”通知只会弹一次
        if (wasRunning) {
            toastIfJustFinished(task);
        }
        return;
    }

    // 确保任务面板可见（有下载任务就该显示）
    showTaskPanel();

    const list = document.getElementById('task-list');
    if (!list) return;

    // 从缓存的 lastTasks 里更新或插入这条任务
    const tasks = window.__lastTasks || [];
    const idx = tasks.findIndex(t => t.id === task.id);
    if (idx >= 0) {
        tasks[idx] = task;
    } else {
        tasks.push(task);
    }
    window.__lastTasks = tasks;

    // ⭐ 这里是非结束分支（pending/downloading）：结束通知统一由上方 finished
    //    分支的 toastIfJustFinished 处理（SSE 与轮询共用去重），不要在此再弹。

    // 精准更新：只重绘这条任务的卡片，不整表重渲
    const existing = list.querySelector(`.task-item[data-task-id="${cssEscape(String(task.id))}"]`);
    if (existing) {
        // 用新的 HTML 替换，但保留事件委托（按钮用事件委托处理）
        const wrapper = document.createElement('div');
        wrapper.innerHTML = taskCardHtml(task).trim();
        const newEl = wrapper.firstChild;
        newEl.dataset.taskId = String(task.id);
        existing.replaceWith(newEl);
    } else {
        // 新任务：直接插到列表头部
        const wrapper = document.createElement('div');
        wrapper.innerHTML = taskCardHtml(task).trim();
        const newEl = wrapper.firstChild;
        newEl.dataset.taskId = String(task.id);
        list.insertBefore(newEl, list.firstChild);
    }

    lastTaskSnapshot = ''; // 强制下次轮询重绘时重新渲染
    renderNetSpeed(
        tasks.filter(t => t.status === 'downloading').reduce((s, t) => s + (t.speed_bps || 0), 0),
        tasks.filter(t => t.status === 'pending' || t.status === 'downloading').length
    );
    updatePanelVisibility();
}

function applyCheckCompleted(d) {
    // 把这一轮的逐条结果灌进缓存，再整表刷新徽标
    (d && d.results || []).forEach(r => {
        if (r && r.rel_path) {
            updateStatus.set(r.rel_path, r);
        }
    });
    const rows = document.querySelectorAll('#local-results tbody tr[data-rel]');
    if (rows.length) {
        refreshLocalBadgesOnly();           // 只刷徽标，不重新扫描磁盘
    } else {
        refreshLocalStatusQuietly();
    }
    renderScheduleBadge();                  // 调度器徽标同步更新
}

/** 只重绘状态单元格，不动磁盘扫描 —— 最快的刷新路径。 */
function refreshLocalBadgesOnly() {
    document.querySelectorAll('#local-results tbody tr[data-rel]').forEach(row => {
        const rel = row.dataset.rel;
        const m = findLocalModelByRel(rel);
        if (!m) return;
        const cell = row.querySelector('.status-cell');
        if (cell) cell.innerHTML = statusCellHtml(m);
    });
}

/** 静默重扫：更新 localModels 与徽标，不打扰用户（不清空选择、不弹提示）。 */
async function refreshLocalStatusQuietly() {
    const path = ((APP_CONFIG.values && APP_CONFIG.values.scan_path) || '').trim();
    try {
        const res = await fetch(`${API}/api/models?path=${encodeURIComponent(path)}`);
        const data = await res.json();
        if (data && data.models) {
            localModels = data.models;
            lastScanDir = data.scan_dir || lastScanDir;
            refreshLocalBadgesOnly();
        }
    } catch (e) { /* 静默：这是后台补偿刷新，失败不影响用户 */ }
}

function findLocalModelByRel(rel) {
    return (localModels || []).find(m => localRelKey(m) === rel);
}

// ============================================================
// 启动
// ============================================================
(async function boot() {
    await loadConfig();          // 先拿配置（弹窗时长、版本、定期检测状态）
    refreshTasks();              // 恢复可能存在的下载任务面板
    startEventStream();          // 开启状态事件流
})();
