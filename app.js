// Escape HTML safely
// Set this when the static frontend is hosted on GitHub Pages.
// Example: window.API_BASE_URL = 'https://your-backend.onrender.com';
const API_BASE_URL = (window.API_BASE_URL || '').replace(/\/+$/, '');
function apiUrl(path) { return `${API_BASE_URL}${path}`; }

async function fetchJson(path, options = {}) {
  const res = await fetch(apiUrl(path), options);
  const type = res.headers.get('content-type') || '';
  if (!type.includes('application/json')) {
    throw new Error(API_BASE_URL
      ? `Backend không trả JSON (HTTP ${res.status}). Kiểm tra URL backend: ${API_BASE_URL}`
      : 'Frontend đang chạy trên GitHub Pages nhưng chưa cấu hình backend API. Hãy chạy local hoặc đặt API_BASE_URL.');
  }
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => el.classList.add('hidden'), 3200);
}

// Tab switching
function switchTab(tabName) {
  document.querySelectorAll('.nav-tab[data-tab]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tabName);
  });
  document.querySelectorAll('.tab-panel').forEach((panel) => {
    panel.classList.toggle('active', panel.id === `tab-${tabName}`);
  });
}

document.querySelectorAll('.nav-tab[data-tab]').forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

// Load brands for dropdown
async function loadBrands() {
  try {
    const data = await fetchJson('/api/brands');
    const lookupSelect = document.getElementById('lookupBrandSelect');
    (data.brands || []).forEach((b) => {
      const opt = document.createElement('option');
      opt.value = b;
      opt.textContent = b;
      lookupSelect.appendChild(opt);
    });
  } catch (e) {
    console.error(e);
  }
}

// Reusable Spec & Deep Category-Aware Analysis HTML
function buildDeviceDetailHtml(d) {
  const s = d.specs || {};
  const cv = d.categoryView;

  let cardsHtml = '';
  let rowsHtml = '';

  if (cv && Array.isArray(cv.cards) && cv.cards.length > 0) {
    cardsHtml = cv.cards
      .map((card) => {
        const badgeCls = card.badgeType ? `tag-${card.badgeType}` : 'tag-brand';
        const boxCls = card.status === 'ok' ? 'ok' : (card.status === 'no' ? 'no' : '');
        const listHtml =
          Array.isArray(card.listItems) && card.listItems.length
            ? `${card.listTitle ? `<p><strong>${esc(card.listTitle)}</strong></p>` : ''}<ul class="deep-list">${card.listItems.map((it) => `<li><code>${esc(it)}</code></li>`).join('')}</ul>`
            : '';
        const itemsHtml = (card.items || [])
          .map(([k, v]) => `<p><strong>${esc(k)}:</strong> ${esc(v)}</p>`)
          .join('');
        const noteHtml = card.note ? `<p class="deep-note">💡 ${esc(card.note)}</p>` : '';

        return `
        <div class="upgrade-box ${boxCls}">
          <h4>
            <span>${esc(card.icon || '📌')} ${esc(card.title)}</span>
            ${card.badge ? `<span class="tag ${badgeCls}">${esc(card.badge)}</span>` : ''}
          </h4>
          ${listHtml}
          ${itemsHtml}
          ${noteHtml}
        </div>`;
      })
      .join('');

    rowsHtml = (cv.specRows || [])
      .map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`)
      .join('');
  } else {
    rowsHtml = `
      <tr><th>Vi xử lý / Core</th><td>${esc(s.cpu)}</td></tr>
      <tr><th>Đồ họa / GPU</th><td>${esc(s.gpu)}</td></tr>
      <tr><th>RAM mặc định</th><td>${esc(s.ramDefault)}</td></tr>
      <tr><th>Lưu trữ mặc định</th><td>${esc(s.storageDefault)}</td></tr>
      <tr><th>Màn hình / Xuất hình</th><td>${esc(s.display)}</td></tr>
      <tr><th>Cổng kết nối</th><td>${esc(s.ports)}</td></tr>
      <tr><th>Pin / Nguồn / TDP</th><td>${esc(s.battery)}</td></tr>
      <tr><th>Trọng lượng / Kích thước</th><td>${esc(s.weight)}</td></tr>
    `;
  }

  return `
    <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:8px;">
      <span class="tag tag-brand">${esc(d.brand)}</span>
      <span class="tag tag-cat">${esc(d.category)}</span>
      ${d.releaseYear ? `<span class="tag" style="background:rgba(255,255,255,0.08); color:#cbd5e1;">${esc(d.releaseYear)}</span>` : ''}
    </div>
    <h2 style="font-size:22px; margin-bottom:8px;">${esc(d.name)}</h2>
    <div class="model-codes" style="margin-bottom:14px;">
      ${(d.modelCodes || []).map((c) => `<span class="code-chip">${esc(c)}</span>`).join('')}
    </div>

    ${cardsHtml ? `<div class="upgrade-grid">${cardsHtml}</div>` : ''}

    <table class="spec-table">
      <tbody>${rowsHtml}</tbody>
    </table>
  `;
}

// TAB 1: OFFICIAL LOOKUP
document.getElementById('officialLookupForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const modelCode = document.getElementById('modelCodeInput').value.trim();
  const brand = document.getElementById('lookupBrandSelect').value;
  if (!modelCode) return;

  const btn = document.getElementById('lookupSubmitBtn');
  const loading = document.getElementById('lookupLoading');
  const resultEl = document.getElementById('lookupResult');

  btn.disabled = true;
  loading.classList.remove('hidden');
  resultEl.classList.add('hidden');

  try {
    const data = await fetchJson('/api/lookup-official', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ modelCode, brand })
    });
    renderLookupResult(data);
    resultEl.classList.remove('hidden');
  } catch (err) {
    showToast(`❌ ${err.message}`);
  } finally {
    btn.disabled = false;
    loading.classList.add('hidden');
  }
});

let currentLookedUpDevice = null;

function renderLookupResult(data) {
  const d = data.device;
  currentLookedUpDevice = d;
  const resultEl = document.getElementById('lookupResult');

  const officialLinksHtml = (data.officialLinks || []).length
    ? data.officialLinks
        .map(
          (l) => `
      <a class="link-item" href="${esc(l.url)}" target="_blank" rel="noopener">
        <div class="link-item-title">
          ${l.isOfficial ? '<span class="tag tag-yes" style="margin-right:6px;">Chính hãng</span>' : ''}
          ${esc(l.title)}
        </div>
        <div class="link-item-url">${esc(l.url)}</div>
        ${l.snippet ? `<div class="link-item-snippet">${esc(l.snippet)}</div>` : ''}
      </a>`
        )
        .join('')
    : '<p class="muted">Không tìm thấy kết quả tự động, hãy dùng link tra cứu trực tiếp trên trang chủ hãng bên dưới.</p>';

  const directLinksHtml = (data.directLinks || [])
    .map(
      (l) => `
      <a class="btn btn-secondary btn-sm" href="${esc(l.url)}" target="_blank" rel="noopener" style="width:100%; justify-content:flex-start;">
        🔗 ${esc(l.label)}
      </a>`
    )
    .join('');

  const failoverNote = data.aiMeta?.failoverCount > 0 ? ` • Tự chuyển từ ${data.aiMeta.failoverCount} nguồn lỗi` : '';
  const aiBadgeHtml = data.aiMeta?.used
    ? `<span class="ai-badge">⚡ AI: ${esc(data.aiMeta.routedVia)}${data.aiMeta.latencyMs ? ` • ${data.aiMeta.latencyMs}ms` : ''}${failoverNote}</span>`
    : '';

  const chipsList = (d.categoryView && Array.isArray(d.categoryView.quickChips) && d.categoryView.quickChips.length)
    ? d.categoryView.quickChips
    : [
        ['RAM mấy khe & bus?', 'Máy này có mấy khe RAM, gắn được bus bao nhiêu và tối đa mấy GB?'],
        ['SSD M.2 & cổng SATA?', 'Máy có mấy khe SSD M.2 và có cổng SATA gắn thêm ổ cứng không?'],
        ['Khe PCIe & gắn GPU?', 'Máy có khe PCIe mở rộng và gắn thêm card GPU rời được không?'],
        ['Nguồn PSU / Pin?', 'Nguồn PSU / Pin công suất bao nhiêu và cần lưu ý gì khi nâng cấp?']
      ];
  const quickChipsHtml = chipsList
    .map(([label, prompt]) => `<button type="button" class="chip" onclick="sendFollowUpChip('${esc(prompt)}')">${esc(label)}</button>`)
    .join('');

  resultEl.innerHTML = `
    <div class="lookup-grid">
      <div style="display:flex; flex-direction:column; gap:18px;">
        <div class="card">
          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:12px;">
            <span class="muted">Hãng: <strong style="color:#fff;">${esc(data.detectedBrand)}</strong> • ${data.scrapedCount} trang</span>
            ${aiBadgeHtml}
          </div>
          ${buildDeviceDetailHtml(d)}
        </div>

        <div class="card followup-card">
          <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; margin-bottom:10px;">
            <h3 style="font-size:16.5px;">💬 Hỏi đáp thêm về ${esc(d.name)}</h3>
            <span class="muted" style="font-size:12px;">Hỏi chi tiết thêm về thiết bị này</span>
          </div>

          <div class="example-chips" style="margin-bottom:12px;">
            ${quickChipsHtml}
          </div>

          <div id="followUpMessages" class="chat-messages" style="min-height:140px; max-height:360px; margin-bottom:12px;">
            <div class="msg msg-bot">
              <div class="msg-avatar">🤖</div>
              <div class="msg-bubble">
                Đang hỏi về <strong>${esc(d.name)}</strong>. Mình chỉ trả lời khi có dữ liệu đủ để xác nhận.
              </div>
            </div>
          </div>

          <form id="followUpForm" class="qa-form">
            <input id="followUpInput" maxlength="500" type="text" class="input qa-input" placeholder="VD: Máy này gắn 2 thanh 32GB DDR5-5600 có chạy được không? Hoặc gắn thêm ổ SATA 3.5 inch được không?" required />
            <button id="followUpSubmitBtn" type="submit" class="btn btn-primary">Hỏi thêm</button>
          </form>
        </div>
      </div>

      <div style="display:flex; flex-direction:column; gap:16px;">
        <div class="card">
          <h3 style="font-size:16px; margin-bottom:6px;">🌐 Nguồn từ Trang Chủ hãng</h3>
          <p class="muted" style="font-size:12.5px;">Bấm để mở thẳng datasheet / trang thông số gốc của nhà sản xuất.</p>
          <div class="link-list">${officialLinksHtml}</div>
        </div>

        <div class="card">
          <h3 style="font-size:16px; margin-bottom:10px;">⚡ Tra cứu nhanh trực tiếp</h3>
          <div style="display:flex; flex-direction:column; gap:8px;">
            ${directLinksHtml}
          </div>
        </div>
      </div>
    </div>
  `;

  document.getElementById('followUpForm').addEventListener('submit', handleFollowUpSubmit);
}

function sendFollowUpChip(text) {
  const input = document.getElementById('followUpInput');
  if (!input) return;
  input.value = text;
  document.getElementById('followUpForm').dispatchEvent(new Event('submit'));
}

function appendFollowUpMessage(role, htmlContent) {
  const box = document.getElementById('followUpMessages');
  const div = document.createElement('div');
  div.className = `msg msg-${role}`;
  div.innerHTML = `
    <div class="msg-avatar">${role === 'user' ? '👤' : '🤖'}</div>
    <div class="msg-bubble">${htmlContent}</div>
  `;
  box.appendChild(div);
  requestAnimationFrame(() => {
    box.scrollTop = box.scrollHeight;
  });
  return div;
}

async function handleFollowUpSubmit(e) {
  e.preventDefault();
  const input = document.getElementById('followUpInput');
  const btn = document.getElementById('followUpSubmitBtn');
  const question = input.value.trim();
  if (!question || !currentLookedUpDevice || btn.disabled) return;

  appendFollowUpMessage('user', esc(question));
  input.value = '';
  btn.disabled = true;

  const loadingMsg = appendFollowUpMessage(
    'bot',
    '<div style="display:flex; align-items:center; gap:10px;"><div class="spinner" style="width:16px;height:16px;border-width:2px;"></div><span>Đang phân tích câu hỏi về thiết bị này...</span></div>'
  );

  try {
    const data = await fetchJson('/api/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, deviceId: currentLookedUpDevice.id })
    });
    loadingMsg.querySelector('.msg-bubble').innerHTML = renderQaAnswer(data);
  } catch (err) {
    loadingMsg.querySelector('.msg-bubble').innerHTML = `❌ Lỗi: ${esc(err.message)}`;
  } finally {
    btn.disabled = false;
    const box = document.getElementById('followUpMessages');
    if (box) {
      requestAnimationFrame(() => {
        box.scrollTop = box.scrollHeight;
      });
    }
  }
}

// TAB 2: UPGRADE ADVISOR Q&A
function formatBotMarkdown(md) {
  const lines = esc(md).split('\n');
  let html = '';
  let inList = false;
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line.startsWith('### ')) {
      if (inList) { html += '</ul>'; inList = false; }
      html += `<h3>${line.slice(4)}</h3>`;
    } else if (line.startsWith('- ')) {
      if (!inList) { html += '<ul>'; inList = true; }
      html += `<li>${line.slice(2).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')}</li>`;
    } else if (line === '') {
      if (inList) { html += '</ul>'; inList = false; }
    } else {
      if (inList) { html += '</ul>'; inList = false; }
      html += `<p style="margin-bottom:6px;">${line.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>')}</p>`;
    }
  }
  if (inList) html += '</ul>';
  return html;
}

function renderQaAnswer(data) {
  let html = data.deviceName ? `<p><strong>${esc(data.deviceName)}</strong></p>` : '';
  html += formatBotMarkdown(data.answer || 'Mình chưa có đủ dữ liệu để xác nhận thông số bạn hỏi.');
  const sources = (data.sources || []).map(({ url, label }) => {
    if (!url || !/^https:\/\//i.test(url)) return esc(label);
    return `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;
  });
  if (sources.length) html += `<p class="muted" style="font-size:12px; margin-top:8px;">Nguồn: ${sources.join(' · ')}</p>`;
  if (data.aiMeta?.used) html += `<span class="muted" style="font-size:12px;">AI chọn trích dẫn: ${esc(data.aiMeta.routedVia)}</span>`;
  return html;
}

function appendChatMessage(role, htmlContent) {
  const box = document.getElementById('chatMessages');
  const div = document.createElement('div');
  div.className = `msg msg-${role}`;
  div.innerHTML = `
    <div class="msg-avatar">${role === 'user' ? '👤' : '🤖'}</div>
    <div class="msg-bubble">${htmlContent}</div>
  `;
  box.appendChild(div);
  requestAnimationFrame(() => {
    box.scrollTop = box.scrollHeight;
  });
  return div;
}

document.getElementById('qaForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const input = document.getElementById('qaInput');
  const btn = document.getElementById('qaSubmitBtn');
  const question = input.value.trim();
  if (!question || btn.disabled) return;

  appendChatMessage('user', esc(question));
  input.value = '';
  btn.disabled = true;

  const loadingMsg = appendChatMessage(
    'bot',
    '<div style="display:flex; align-items:center; gap:10px;"><div class="spinner" style="width:18px;height:18px;border-width:2px;"></div><span>Đang kiểm tra thông số phần cứng & trang chủ hãng...</span></div>'
  );

  try {
    const data = await fetchJson('/api/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question })
    });
    loadingMsg.querySelector('.msg-bubble').innerHTML = renderQaAnswer(data);
  } catch (err) {
    loadingMsg.querySelector('.msg-bubble').innerHTML = `❌ Có lỗi xảy ra: ${esc(err.message)}`;
  } finally {
    btn.disabled = false;
    const box = document.getElementById('chatMessages');
    requestAnimationFrame(() => {
      box.scrollTop = box.scrollHeight;
    });
  }
});

// FREELMAPI / AUTO-FAILOVER AI CHAIN
let aiConfigState = null;
let draftProviders = [];

async function loadAiConfig() {
  try {
    aiConfigState = await fetchJson('/api/llm/config');
    updateAiStatusDot();
  } catch (e) {
    console.error(e);
  }
}

function updateAiStatusDot() {
  const dot = document.getElementById('aiStatusDot');
  const btn = document.getElementById('aiSettingsBtn');
  if (!dot || !aiConfigState) return;
  const activeCount = aiConfigState.activeCount || 0;
  const active = Boolean(aiConfigState.enabled && activeCount > 0);
  dot.classList.toggle('on', active);
  if (btn) {
    btn.title = active
      ? `Auto-Failover AI đang bật (${activeCount} nguồn sẵn sàng)`
      : 'Bấm để thêm key miễn phí vào chuỗi Auto-Failover AI';
  }
}

function syncDraftFromDom() {
  document.querySelectorAll('.provider-row').forEach((row, idx) => {
    if (!draftProviders[idx]) return;
    draftProviders[idx].enabled = row.querySelector('.p-enabled').checked;
    draftProviders[idx].baseUrl = row.querySelector('.p-url').value.trim();
    draftProviders[idx].model = row.querySelector('.p-model').value.trim();
    const rawKey = row.querySelector('.p-key').value.trim();
    if (rawKey) {
      draftProviders[idx].pendingKey = rawKey;
    }
  });
}

function renderProviderList() {
  const list = document.getElementById('aiProviderList');
  list.innerHTML = draftProviders
    .map((p, idx) => {
      const h = p.health || {};
      let statusBadge = '';
      let rowCls = '';
      if (!p.enabled) {
        statusBadge = '<span class="tag" style="background:rgba(255,255,255,0.06);color:#94a3b8;">Đang tắt</span>';
      } else if (h.status === 'ok') {
        rowCls = 'ok';
        statusBadge = `<span class="tag tag-yes">✓ Hoạt động (${h.lastLatencyMs || 0}ms)</span>`;
      } else if (h.status === 'cooldown') {
        rowCls = 'cooldown';
        statusBadge = `<span class="tag tag-official">⏳ Tạm nghỉ ${h.cooldownRemainingSec || 60}s (tự chuyển nguồn khác)</span>`;
      } else if (p.hasKey || p.pendingKey || !p.needsKey) {
        rowCls = 'ready';
        statusBadge = '<span class="tag tag-brand">Sẵn sàng</span>';
      } else {
        statusBadge = '<span class="tag" style="background:rgba(255,255,255,0.06);color:#94a3b8;">Chưa nhập key</span>';
      }

      const keyPlaceholder = p.pendingKey
        ? 'Đã nhập key mới'
        : p.hasKey
          ? `Đã lưu (${p.maskedKey}) — giữ nguyên`
          : (p.keyPlaceholder || 'Nhập API key...');

      return `
      <div class="provider-row ${rowCls}" data-idx="${idx}">
        <div class="provider-head">
          <div class="provider-title-group">
            <span class="provider-rank">#${idx + 1}</span>
            <input type="checkbox" class="p-enabled" ${p.enabled ? 'checked' : ''} style="accent-color:var(--accent);" />
            <strong style="font-size:13.5px;">${esc(p.name)}</strong>
            ${statusBadge}
            ${p.docUrl ? `<a href="${esc(p.docUrl)}" target="_blank" rel="noopener" style="font-size:11.5px;color:var(--accent);">Lấy key ↗</a>` : ''}
          </div>
          <div style="display:flex; gap:5px;">
            <button type="button" class="icon-btn" onclick="moveProvider(${idx}, -1)" title="Ưu tiên cao hơn" ${idx === 0 ? 'disabled' : ''}>↑</button>
            <button type="button" class="icon-btn" onclick="moveProvider(${idx}, 1)" title="Ưu tiên thấp hơn" ${idx === draftProviders.length - 1 ? 'disabled' : ''}>↓</button>
            <button type="button" class="icon-btn" onclick="testProviderRow(${idx})">🔌 Test</button>
          </div>
        </div>
        <div class="provider-fields">
          <input type="url" class="input p-url" value="${esc(p.baseUrl)}" placeholder="Base URL (/v1)" />
          <input type="text" class="input p-model" value="${esc(p.model)}" placeholder="Model (VD: auto)" />
          <input type="password" class="input p-key" value="${esc(p.pendingKey || '')}" placeholder="${esc(keyPlaceholder)}" autocomplete="off" />
        </div>
        ${h.lastError ? `<div style="font-size:11.5px; color:#fda4af;">Lỗi gần nhất: ${esc(h.lastError)}</div>` : ''}
      </div>
      `;
    })
    .join('');
}

function moveProvider(idx, delta) {
  syncDraftFromDom();
  const target = idx + delta;
  if (target < 0 || target >= draftProviders.length) return;
  const tmp = draftProviders[idx];
  draftProviders[idx] = draftProviders[target];
  draftProviders[target] = tmp;
  renderProviderList();
}

function addCustomProviderRow() {
  syncDraftFromDom();
  draftProviders.push({
    id: `custom-${Date.now().toString(36)}`,
    name: `Custom Endpoint #${draftProviders.length + 1}`,
    baseUrl: 'http://localhost:3001/v1',
    model: 'auto',
    needsKey: false,
    keyPlaceholder: 'API key (nếu cần)',
    enabled: true,
    hasKey: false,
    pendingKey: ''
  });
  renderProviderList();
}

function openAiModal() {
  if (!aiConfigState) return;
  document.getElementById('aiEnabledCheckbox').checked = Boolean(aiConfigState.enabled);
  document.getElementById('aiAutoFailoverCheckbox').checked = Boolean(aiConfigState.autoFailover);
  draftProviders = (aiConfigState.providers || []).map((p) => ({ ...p, pendingKey: '' }));
  renderProviderList();
  document.getElementById('aiTestResult').classList.add('hidden');
  document.getElementById('aiModal').classList.remove('hidden');
}

function closeAiModal() {
  document.getElementById('aiModal').classList.add('hidden');
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeAiModal();
});

async function testProviderRow(idx) {
  syncDraftFromDom();
  const p = draftProviders[idx];
  const box = document.getElementById('aiTestResult');
  box.className = 'ai-test-box';
  box.textContent = `⏳ Đang kiểm tra kết nối tới ${p.name}...`;
  box.classList.remove('hidden');

  try {
    const data = await fetchJson('/api/llm/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: p.id,
        name: p.name,
        baseUrl: p.baseUrl,
        model: p.model,
        apiKey: p.pendingKey ? p.pendingKey : (p.hasKey ? '__KEEP__' : '')
      })
    });
    if (!data.ok) throw new Error(data.error || 'Kết nối thất bại');
    p.health = { status: 'ok', lastLatencyMs: data.latencyMs, lastError: null };
    renderProviderList();
    box.className = 'ai-test-box ok';
    box.innerHTML = `✅ <strong>${esc(p.name)} hoạt động tốt!</strong> Model: <code>${esc(data.routedVia)}</code> (${data.latencyMs}ms)`;
  } catch (err) {
    p.health = { status: 'cooldown', lastError: err.message, cooldownRemainingSec: 60 };
    renderProviderList();
    box.className = 'ai-test-box err';
    box.innerHTML = `❌ <strong>${esc(p.name)} lỗi:</strong> ${esc(err.message)} — Khi tra cứu, hệ thống sẽ tự động bỏ qua nguồn này và chuyển sang nguồn tiếp theo!`;
  }
}

async function probeAllAiProviders() {
  const btn = document.getElementById('aiProbeAllBtn');
  const box = document.getElementById('aiTestResult');
  btn.disabled = true;
  btn.textContent = '⏳ Đang quét...';
  box.className = 'ai-test-box';
  box.textContent = 'Đang kiểm tra đồng loạt các nguồn đã cấu hình...';
  box.classList.remove('hidden');

  try {
    const data = await fetchJson('/api/llm/probe-all', { method: 'POST' });
    aiConfigState = data.config;
    draftProviders = (aiConfigState.providers || []).map((p) => ({ ...p, pendingKey: '' }));
    renderProviderList();
    updateAiStatusDot();
    box.className = data.working > 0 ? 'ai-test-box ok' : 'ai-test-box err';
    box.innerHTML = data.working > 0
      ? `✅ Đã quét ${data.probed} nguồn: <strong>${data.working} nguồn đang hoạt động tốt</strong>, sẵn sàng tự động chuyển dự phòng!`
      : `⚠️ Đã quét ${data.probed} nguồn nhưng chưa có nguồn nào phản hồi. Hãy nhập ít nhất 1 API key miễn phí (hoặc mở FreeLLMAPI / Ollama) rồi bấm Lưu.`;
  } catch (err) {
    box.className = 'ai-test-box err';
    box.textContent = `❌ Lỗi kiểm tra: ${err.message}`;
  } finally {
    btn.disabled = false;
    btn.textContent = '🔍 Kiểm tra tất cả';
  }
}

document.getElementById('aiConfigForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  syncDraftFromDom();
  const btn = document.getElementById('aiSaveBtn');
  btn.disabled = true;

  try {
    const payload = {
      enabled: document.getElementById('aiEnabledCheckbox').checked,
      autoFailover: document.getElementById('aiAutoFailoverCheckbox').checked,
      providers: draftProviders.map((p) => ({
        id: p.id,
        name: p.name,
        baseUrl: p.baseUrl,
        model: p.model,
        needsKey: p.needsKey,
        enabled: p.enabled,
        apiKey: p.pendingKey ? p.pendingKey : (p.hasKey ? '__KEEP__' : '')
      }))
    };

    const data = await fetchJson('/api/llm/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    aiConfigState = data.config;
    updateAiStatusDot();
    showToast(`✅ Đã lưu chuỗi Auto-Failover (${aiConfigState.activeCount} nguồn sẵn sàng)!`);
    closeAiModal();
  } catch (err) {
    showToast(`❌ ${err.message}`);
  } finally {
    btn.disabled = false;
  }
});

// Init
loadBrands();
loadAiConfig();
