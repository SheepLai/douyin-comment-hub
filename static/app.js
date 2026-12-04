(() => {
  const TOKEN = document.querySelector('meta[name=hub-token]').content;
  const $ = (s, el = document) => el.querySelector(s);
  const S = {
    accounts: [], filter: new Set(), status: 'pending', q: '',
    works: [], worksTotal: 0, cur: null,
    comments: [], cTotal: 0, cView: 'pending', cSort: 'new',
    expanded: {}, target: null, sending: false,
  };
  const ls = { get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (_) {} } };

  // ---------------- 工具
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const img = (u) => (/^(https:\/\/|data:image\/)/.test(u || '') ? esc(u) : '');
  const icon = (id) => `<svg><use href="#i-${id}"/></svg>`;
  const num = (n) => (n == null ? '–' : n >= 10000 ? (n / 10000).toFixed(1).replace(/\.0$/, '') + '万' : String(n));
  function ago(ts) {
    if (!ts) return '';
    const d = Date.now() / 1000 - ts;
    if (d < 60) return '刚刚';
    if (d < 3600) return Math.floor(d / 60) + '分钟前';
    if (d < 86400) return Math.floor(d / 3600) + '小时前';
    if (d < 86400 * 7) return Math.floor(d / 86400) + '天前';
    const t = new Date(ts * 1000), now = new Date();
    const md = `${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
    return t.getFullYear() === now.getFullYear() ? md : `${t.getFullYear()}-${md}`;
  }
  let toastT;
  function toast(msg, ms = 2800) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), ms); }
  async function api(path, body) {
    const opt = { headers: { 'X-Hub-Token': TOKEN } };
    if (body !== undefined) { opt.method = 'POST'; opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
    const r = await fetch(path, opt);
    let j = {}; try { j = await r.json(); } catch (_) {}
    if (!r.ok) { const e = new Error(j.message || j.error || '请求失败 ' + r.status); e.code = j.error; throw e; }
    return j;
  }
  const acctOf = (key) => S.accounts.find((a) => a.key === key) || { key };
  const acctName = (a) => a.nickname || (a.key === 'default' ? '默认账号' : a.key);
  const workLink = (w) => `https://www.douyin.com/${w.kind === 'note' ? 'note' : 'video'}/${encodeURIComponent(w.id)}`;
  const params = (o) => { const p = new URLSearchParams(); Object.entries(o).forEach(([k, v]) => { if (Array.isArray(v)) v.forEach((x) => p.append(k, x)); else if (v !== '' && v != null) p.set(k, v); }); return p; };

  // ---------------- 左栏：账号
  async function loadAccounts() {
    const j = await api('/api/accounts');
    S.accounts = j.accounts;
    renderAccounts();
    const running = j.accounts.some((a) => a.sync && a.sync.running);
    $('#syncAll').classList.toggle('spin', running);
    clearTimeout(loadAccounts.t);
    if (running) loadAccounts.t = setTimeout(loadAccounts, 2500);
    if (loadAccounts.was && !running) { loadWorks(true, true); if (S.cur) loadComments(true); }
    loadAccounts.was = running;
  }
  function acctSub(a) {
    const s = a.sync || {};
    if (s.running) return { t: s.total ? `同步中 ${s.done}/${s.total}` : '同步中…', c: 'run' };
    if (a.status === 'need_login') return { t: '登录失效，需重新扫码', c: 'err' };
    if (a.status === 'refresh_failed') return { t: '续期暂时失败，稍后自动重试', c: 'err' };
    if (s.error || a.last_error) return { t: s.error || a.last_error, c: 'err' };
    if (a.last_sync) return { t: `${num(a.followers)} 粉丝 · ${ago(a.last_sync)}同步` };
    if (a.status === 'ok') return { t: `${num(a.followers)} 粉丝 · 未同步` };
    return { t: '读取中…' };
  }
  let renderAccounts = function () {
    const total = S.accounts.reduce((n, a) => n + (a.pending || 0), 0);
    $('#allBadge').hidden = !total; $('#allBadge').textContent = total > 99 ? '99+' : total;
    $('#allSub').textContent = `${S.accounts.length} 个账号`;
    $('#acctAll').classList.toggle('on', S.filter.size === 0);
    $('#accts').innerHTML = S.accounts.map((a) => {
      const sub = acctSub(a);
      return `<div class="acct-row ${S.filter.has(a.key) ? 'on' : ''}" data-key="${esc(a.key)}" role="button" tabindex="0" title="${esc(acctName(a))}">
        <span class="av-wrap">${img(a.avatar) ? `<img class="av" src="${img(a.avatar)}" alt="">` : '<span class="av" style="display:block"></span>'}
          ${a.pending ? `<span class="dot-badge">${a.pending > 99 ? '99+' : a.pending}</span>` : ''}</span>
        <span class="acct-txt"><span class="nm">${esc(acctName(a))}</span><span class="sub ${sub.c || ''}" title="${esc(sub.t)}">${esc(sub.t)}</span></span>
        ${a.status === 'need_login' ? `<button class="relogin" data-relogin="${esc(a.key)}">重新登录</button>` : ''}
        <button class="more-btn" data-menu="${esc(a.key)}" title="更多">${icon('more')}</button>
      </div>`;
    }).join('');
    const lost = S.accounts.filter((a) => a.status === 'need_login');
    const bar = $('#authBar');
    bar.hidden = !lost.length;
    bar.innerHTML = lost.length ? `${lost.map((a) => `「${esc(acctName(a))}」`).join('')}登录失效了，评论暂停同步。` +
      lost.map((a) => `<button data-relogin="${esc(a.key)}">扫码登录${lost.length > 1 ? esc(acctName(a)) : ''}</button>`).join('') : '';
  };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-relogin]'); if (!b) return;
    e.stopPropagation(); openLogin(b.dataset.relogin);
  }, true);
  $('#accts').addEventListener('click', (e) => {
    const mb = e.target.closest('[data-menu]');
    if (mb) { e.stopPropagation(); return openMenu(mb.dataset.menu, mb); }
    const row = e.target.closest('.acct-row'); if (!row) return;
    const k = row.dataset.key;
    if (e.metaKey || e.ctrlKey || e.shiftKey) S.filter.has(k) ? S.filter.delete(k) : S.filter.add(k);
    else if (S.filter.size === 1 && S.filter.has(k)) S.filter.clear();
    else { S.filter.clear(); S.filter.add(k); }
    renderAccounts(); loadWorks(true);
  });
  $('#acctAll').addEventListener('click', () => { S.filter.clear(); renderAccounts(); loadWorks(true); });

  function openMenu(key, anchor) {
    closeMenu();
    const a = acctOf(key);
    const m = document.createElement('div');
    m.className = 'menu';
    m.innerHTML = `<button data-act="sync">立即同步</button><button data-act="full">完整重新同步</button>
      <button data-act="avatar">AI 分身开关</button><button data-act="relogin">重新扫码登录</button>
      ${key === 'default' ? '' : '<button data-act="remove" class="danger">移除账号</button>'}`;
    const r = anchor.getBoundingClientRect();
    m.style.left = Math.min(r.left, innerWidth - 180) + 'px'; m.style.top = Math.min(r.bottom + 4, innerHeight - 220) + 'px';
    document.body.appendChild(m);
    m.addEventListener('click', async (e) => {
      const act = e.target.dataset.act; if (!act) return; closeMenu();
      try {
        if (act === 'sync' || act === 'full') { await api('/api/sync', { accounts: [key], full: act === 'full' }); toast(`开始同步「${acctName(a)}」`); loadAccounts(); }
        if (act === 'relogin') openLogin(key);
        if (act === 'avatar') openAvatar(key);
        if (act === 'remove') {
          if (!confirm(`移除「${acctName(a)}」？\n\n会退出它在本机的登录，并删掉本机保存的这个号的评论记录。抖音上的内容不受影响。`)) return;
          await api('/api/accounts/remove', { key }); S.filter.delete(key);
          if (S.cur && S.cur.account === key) clearDetail();
          toast('已移除'); await loadAccounts(); loadWorks(true);
        }
      } catch (err) { toast(err.message); }
    });
    setTimeout(() => document.addEventListener('click', closeMenu, { once: true }));
  }
  function closeMenu() { document.querySelectorAll('.menu').forEach((m) => m.remove()); }
  $('#syncAll').addEventListener('click', async () => {
    try { const j = await api('/api/sync', {}); toast(j.started.length ? `开始同步 ${j.started.length} 个账号` : '已经在同步了'); loadAccounts(); }
    catch (e) { toast(e.message); }
  });

  // ---------------- 中栏：作品
  async function loadWorks(reset, keepCur) {
    const offset = reset ? 0 : S.works.length;
    const url = '/api/works?' + params({ status: S.status, account: [...S.filter], q: S.q, offset, limit: 30 });
    if (reset && memo.has(url)) { const c = memo.get(url); S.works = c.items; S.worksTotal = c.total; renderWorks(); }
    try {
      const j = await api(url);
      if (reset) memo.set(url, j);
      S.works = reset ? j.items : S.works.concat(j.items);
      S.worksTotal = j.total;
      $('#cntPending').textContent = j.counts.pending || 0;
      renderWorks();
      if (reset && !keepCur && S.cur && !S.works.some((w) => sameWork(w, S.cur))) clearDetail();
    } catch (e) { toast(e.message); }
  }
  const sameWork = (a, b) => a && b && a.account === b.account && a.id === b.id;
  function workRow(w) {
    const a = acctOf(w.account);
    const title = w.descr || (w.filtered ? '作品详情被隐私设置隐藏' : '作品');
    return `<div class="w ${sameWork(w, S.cur) ? 'on' : ''}" data-acc="${esc(w.account)}" data-id="${esc(w.id)}">
      ${img(w.cover) ? `<img class="w-cover" src="${img(w.cover)}" alt="" loading="lazy">` : `<div class="w-cover">${w.kind === 'note' ? '图文' : '作品'}</div>`}
      <div class="w-main">
        <div class="w-title ${w.descr ? '' : 'muted'}">${esc(title)}</div>
        <div class="w-meta">${img(a.avatar) ? `<img src="${img(a.avatar)}" alt="">` : ''}<span class="an">${esc(acctName(a))}</span><span>· ${ago(w.create_time)}</span></div>
        <div class="w-stats">${w.digg != null ? `<span>${icon('heart')}${num(w.digg)}</span>` : ''}<span>${icon('cmt')}${num(w.comment_count ?? w.seen_total)}</span></div>
      </div>
      ${w.pending ? `<span class="dot-badge new">${w.pending > 99 ? '99+' : w.pending}</span>` : ''}
    </div>`;
  }
  function renderWorks() {
    const box = $('#works');
    if (!S.works.length) {
      const synced = S.accounts.some((a) => a.last_sync);
      box.innerHTML = `<div class="empty-tip">${!synced ? '还没有数据<br>点左上角同步按钮开始' : S.status === 'pending' ? '评论都处理完了 🎉' : '没有找到作品'}</div>`;
      return;
    }
    box.innerHTML = S.works.map(workRow).join('') + (S.works.length < S.worksTotal ? '<button class="list-more" id="worksMore">加载更多</button>' : '');
  }
  $('#works').addEventListener('click', (e) => {
    if (e.target.id === 'worksMore') return loadWorks(false);
    const row = e.target.closest('.w'); if (!row) return;
    const w = S.works.find((x) => x.account === row.dataset.acc && x.id === row.dataset.id);
    if (w) openWork(w);
  });
  $('#tabs').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    S.status = b.dataset.status;
    document.querySelectorAll('#tabs button').forEach((x) => x.classList.toggle('on', x === b));
    loadWorks(true);
  });
  let searchT;
  $('#search').addEventListener('input', (e) => { clearTimeout(searchT); searchT = setTimeout(() => { S.q = e.target.value.trim(); loadWorks(true); if (S.cur) loadComments(true); }, 300); });

  // ---------------- 右栏：作品详情 + 评论区
  function clearDetail() {
    S.cur = null; S.comments = []; S.target = null;
    $('#detail').innerHTML = `<div class="detail-empty">${icon('cmt')}<p>选一个作品看评论</p></div>`;
    document.querySelectorAll('.w.on').forEach((x) => x.classList.remove('on'));
  }
  function openWork(w) {
    S.cur = w; S.target = null; S.expanded = {};
    S.cView = w.pending ? 'pending' : 'all';
    document.querySelectorAll('.w').forEach((x) => x.classList.toggle('on', x.dataset.acc === w.account && x.dataset.id === w.id));
    const a = acctOf(w.account);
    const title = w.descr || (w.filtered ? '这条作品的详情被隐私设置隐藏了，评论照常可以看和回。' : '作品');
    $('#detail').innerHTML = `
      <div class="d-head">
        <a class="playable" href="${workLink(w)}" data-play="${esc(w.id)}" data-kind="${esc(w.kind || 'video')}" data-acc="${esc(w.account)}" data-title="${esc(w.descr || '')}" title="播放">${img(w.cover) ? `<img class="d-cover" src="${img(w.cover)}" alt="">` : `<div class="d-cover">${w.kind === 'note' ? '图文' : '作品'}</div>`}</a>
        <div class="d-info">
          <div class="d-author">${img(a.avatar) ? `<img src="${img(a.avatar)}" alt="">` : ''}<span>@${esc(acctName(a))}</span><span>· ${ago(w.create_time)}</span></div>
          <div class="d-title ${w.descr ? '' : 'muted'}">${esc(title)}</div>
          <div class="d-stats">
            ${w.digg != null ? `<span title="点赞">${icon('heart')}${num(w.digg)}</span>` : ''}
            <span title="评论">${icon('cmt')}${num(w.comment_count ?? w.seen_total)}</span>
            ${w.share != null ? `<span title="分享">${icon('share')}${num(w.share)}</span>` : ''}
            ${w.collect != null ? `<span title="收藏">${icon('star')}${num(w.collect)}</span>` : ''}
          </div>
        </div>
        <div class="d-actions">
          <a class="pill" href="${workLink(w)}" target="_blank" rel="noreferrer" title="删除、置顶、点赞评论请在抖音里操作">${icon('ext')}在抖音打开</a>
          <button class="pill" id="markAll">${icon('check')}全部标为已处理</button>
        </div>
      </div>
      <div class="c-bar">
        <h4>评论<span id="cCount"></span></h4><span class="sp"></span>
        <div class="chips" id="cView"><button data-v="pending">待处理</button><button data-v="all">全部</button></div>
        <div class="chips" id="cSort"><button data-s="new">最新</button><button data-s="hot">最热</button></div>
      </div>
      <div class="c-list" id="cList"></div>
      <div class="composer">
        <div class="reply-chip" id="replyChip" hidden>回复 <b id="replyName"></b><button id="replyX" title="取消">✕</button></div>
        <div class="input-row">
          <textarea id="cInput" rows="1" maxlength="500" placeholder=""></textarea>
          <button class="send" id="cSend" title="发送">${icon('send')}</button>
        </div>
        <div class="comp-hint">Enter 发送，Shift+Enter 换行 · 删除、点赞、置顶评论抖音开放接口暂不支持，请点「在抖音打开」</div>
      </div>`;
    syncChips(); setTarget(null); loadComments(true);
    $('#cView').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; S.cView = b.dataset.v; syncChips(); loadComments(true); });
    $('#cSort').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; S.cSort = b.dataset.s; syncChips(); loadComments(true); });
    $('#markAll').addEventListener('click', markAll);
    $('#replyX').addEventListener('click', () => setTarget(null));
    const ta = $('#cInput');
    ta.addEventListener('input', () => { autoGrow(ta); $('#cSend').classList.toggle('ready', !!ta.value.trim()); });
    ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit(); } if (e.key === 'Escape' && S.target) setTarget(null); });
    $('#cSend').addEventListener('click', submit);
    $('#cList').addEventListener('click', onListClick);
  }
  function syncChips() {
    document.querySelectorAll('#cView button').forEach((b) => b.classList.toggle('on', b.dataset.v === S.cView));
    document.querySelectorAll('#cSort button').forEach((b) => b.classList.toggle('on', b.dataset.s === S.cSort));
  }
  function autoGrow(ta) { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 132) + 'px'; }

  async function loadComments(reset) {
    const w = S.cur; if (!w) return;
    const offset = reset ? 0 : S.comments.length;
    const url = '/api/comments?' + params({ account: w.account, aweme_id: w.id, status: S.cView, sort: S.cSort, include_own: 1, q: S.q, limit: 50, offset });
    if (reset && memo.has(url)) { const c = memo.get(url); S.comments = c.items.slice(); S.cTotal = c.total; renderComments(); }
    else if (reset) { S.comments = []; S.cTotal = 0; const l = $('#cList'); if (l) l.innerHTML = ''; }
    try {
      const j = await api(url);
      if (reset) memo.set(url, j);
      if (!sameWork(w, S.cur)) return;
      S.comments = reset ? j.items : S.comments.concat(j.items);
      S.cTotal = j.total;
      renderComments();
    } catch (e) { toast(e.message); }
  }
  function commentHTML(c) {
    const pending = !c.is_own && !c.handled && !c.owner_replied;
    const st = c.is_own ? '' : c.owner_replied ? '<span class="tag ok">已回复</span>' : c.handled ? '<span class="tag done">已处理</span>' : '';
    const ex = S.expanded[c.cid];
    let subs = '';
    if (ex && ex.items) {
      subs = ex.items.map((r) => subHTML(c, r)).join('') + (ex.has_more ? `<button class="expand" data-act="more-sub">展开更多回复${icon('down')}</button>` : '') +
        `<button class="expand" data-act="fold">收起</button>`;
    } else {
      const prev = (c.reply_preview || []).map((r) => subHTML(c, { nickname: r.nickname, text: r.text, time: r.time, own: r.own })).join('');
      const mine = c.my_reply && !(c.reply_preview || []).some((r) => r.own && r.text === c.my_reply) ? subHTML(c, { nickname: acctName(acctOf(c.account)), text: c.my_reply, time: c.my_reply_at, own: true }) : '';
      // 和原生一样：有回复才出现「展开回复」
      subs = prev || mine ? prev + mine + `<button class="expand" data-act="expand">${ex && ex.loading ? '读取中…' : '展开全部回复'}${icon('down')}</button>` : '';
    }
    return `<div class="c ${pending ? 'pending' : ''}" data-cid="${esc(c.cid)}">
      ${img(c.avatar) ? `<img class="av" src="${img(c.avatar)}" alt="" loading="lazy">` : '<span class="av"></span>'}
      <div>
        <div class="c-name">${esc(c.nickname || '抖音用户')}${c.is_own ? '<span class="tag author">作者</span>' : ''}${st}</div>
        <div class="c-text">${esc(c.text)}</div>
        <div class="c-foot"><span>${ago(c.create_time)}</span>
          <button class="act" data-act="reply">回复</button>
          ${c.is_own ? '' : c.handled ? '<button class="act" data-act="unmark">撤销已处理</button>' : c.owner_replied ? '' : `<button class="act mark" data-act="mark">${icon('check')}标为已处理</button>`}
        </div>
      </div>
      <div class="c-like ${c.digg ? 'hot' : ''}" title="点赞数（开放接口不能点赞）">${icon('heart')}<span>${c.digg ? num(c.digg) : ''}</span></div>
      <div class="subs">${subs}</div>
    </div>`;
  }
  function subHTML(c, r) {
    if (!r.avatar && r.own) r = { ...r, avatar: acctOf(c.account).avatar };
    return `<div class="sub ${r.own ? 'own' : ''}" ${r.cid ? `data-rid="${esc(r.cid)}"` : ''}>
      ${img(r.avatar) ? `<img class="av" src="${img(r.avatar)}" alt="" loading="lazy">` : '<span class="av" style="display:block;width:24px;height:24px;border-radius:50%;background:var(--cover-bg)"></span>'}
      <div>
        <div class="c-name">${esc(r.nickname || '抖音用户')}${r.own ? '<span class="tag author">作者</span>' : ''}${r.reply_to_name ? `<span class="to">▸</span>${esc(r.reply_to_name)}` : ''}</div>
        <div class="c-text">${esc(r.text)}</div>
        <div class="c-foot"><span>${ago(r.time)}</span>${r.cid ? `<button class="act" data-act="reply-sub" data-name="${esc(r.nickname || '')}">回复</button>` : ''}</div>
      </div>
      <div class="c-like ${r.digg ? 'hot' : ''}">${r.cid ? icon('heart') + `<span>${r.digg ? num(r.digg) : ''}</span>` : ''}</div>
    </div>`;
  }
  function renderComments() {
    const list = $('#cList'); if (!list) return;
    $('#cCount').textContent = S.cTotal ? ` ${S.cTotal} 条${S.cView === 'pending' ? '待处理' : ''}` : '';
    if (!S.comments.length) {
      list.innerHTML = `<div class="empty-tip">${S.cView === 'pending' ? '这个作品的评论都处理完了<br>切到「全部」可以看所有评论' : '还没有评论'}</div>`;
      return;
    }
    list.innerHTML = S.comments.map(commentHTML).join('') + (S.comments.length < S.cTotal ? '<button class="list-more" data-act="more-c">加载更多评论</button>' : '');
  }
  const findC = (cid) => S.comments.find((x) => x.cid === cid);

  async function onListClick(e) {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const act = b.dataset.act;
    if (act === 'more-c') return loadComments(false);
    const cEl = b.closest('.c'); const c = cEl && findC(cEl.dataset.cid); if (!c) return;
    if (act === 'reply') return setTarget({ cid: c.cid, name: c.nickname, text: c.text, account: c.account, aweme_id: c.aweme_id });
    if (act === 'reply-sub') {
      const rid = b.closest('.sub').dataset.rid;
      return setTarget({ cid: c.cid, reply_to: rid, name: b.dataset.name, text: '', account: c.account, aweme_id: c.aweme_id });
    }
    if (act === 'mark' || act === 'unmark') {
      try { await api('/api/handled', { cids: [c.cid], handled: act === 'mark' }); c.handled = act === 'mark' ? 1 : 0; changed([c]); }
      catch (err) { toast(err.message); }
    }
    if (act === 'fold') { delete S.expanded[c.cid]; return renderComments(); }
    if (act === 'expand' || act === 'more-sub') {
      const ex = S.expanded[c.cid] || (S.expanded[c.cid] = { items: null, cursor: '0' });
      if (ex.loading) return;
      ex.loading = true; renderComments();
      try {
        const j = await api('/api/replies?' + params({ account: c.account, aweme_id: c.aweme_id, cid: c.cid, cursor: act === 'more-sub' ? ex.cursor : '0' }));
        ex.items = act === 'more-sub' ? (ex.items || []).concat(j.items) : j.items;
        ex.has_more = j.has_more; ex.cursor = j.cursor;
        if (!ex.items.length) { delete S.expanded[c.cid]; toast('还没有回复'); }
        if (j.items.some((r) => r.own) && !c.owner_replied) { c.owner_replied = 1; changed([c], true); }
      } catch (err) { toast(err.message); delete S.expanded[c.cid]; }
      if (S.expanded[c.cid]) S.expanded[c.cid].loading = false;
      renderComments();
    }
  }

  // 处理状态变了：更新作品角标、账号角标、待处理计数；待处理视图里移走
  function dropLocal() { for (const k of [...memo.keys()]) if (k.startsWith('/api/comments') || k.startsWith('/api/works')) memo.delete(k); }
  function changed(list, keep) {
    dropLocal();
    const w = S.cur;
    for (const c of list) {
      const nowDone = c.handled || c.owner_replied;
      if (w) {
        const row = S.works.find((x) => sameWork(x, w));
        if (row) row.pending = Math.max(0, (row.pending || 0) + (nowDone ? -1 : 1));
      }
      if (S.cView === 'pending' && nowDone && !keep) { S.comments = S.comments.filter((x) => x.cid !== c.cid); S.cTotal = Math.max(0, S.cTotal - 1); }
    }
    renderComments(); renderWorks();
    loadAccounts().then(() => { $('#cntPending').textContent = S.accounts.reduce((s, a) => s + (a.pending || 0), 0); }).catch(() => {});
  }
  async function markAll() {
    const w = S.cur; if (!w) return;
    try {
      const j = await api('/api/comments?' + params({ account: w.account, aweme_id: w.id, status: 'pending', limit: 200 }));
      if (!j.items.length) return toast('没有待处理的评论');
      await api('/api/handled', { cids: j.items.map((c) => c.cid), handled: true });
      toast(`已标记 ${j.items.length} 条`); dropLocal();
      const row = S.works.find((x) => sameWork(x, w)); if (row) row.pending = Math.max(0, (row.pending || 0) - j.items.length);
      renderWorks(); loadComments(true); loadAccounts();
    } catch (e) { toast(e.message); }
  }

  // ---------------- 底部输入框：回复 / 作者评论
  function setTarget(t) {
    S.target = t;
    const ta = $('#cInput'); if (!ta) return;
    $('#replyChip').hidden = !t;
    if (t) { $('#replyName').textContent = '@' + (t.name || '抖音用户'); ta.placeholder = `回复 @${t.name || '抖音用户'}`; ta.focus(); }
    else ta.placeholder = `以作者「${acctName(acctOf(S.cur.account))}」身份发一条评论…`;
  }
  async function submit() {
    if (S.sending || !S.cur) return;
    const ta = $('#cInput'); const text = ta.value.trim();
    if (!text) return;
    const t = S.target, w = S.cur, a = acctOf(w.account);
    const rows = t
      ? `<dt>账号</dt><dd><b>${esc(acctName(a))}</b></dd><dt>回复</dt><dd>@${esc(t.name || '抖音用户')}${t.text ? '：' + esc(t.text.length > 60 ? t.text.slice(0, 60) + '…' : t.text) : '（楼中楼）'}</dd><dt>内容</dt><dd class="txt">${esc(text)}</dd>`
      : `<dt>账号</dt><dd><b>${esc(acctName(a))}</b></dd><dt>作品</dt><dd>${esc((w.descr || '作品').slice(0, 60))}</dd><dt>评论</dt><dd class="txt">${esc(text)}</dd>`;
    const go = async () => {
      S.sending = true; $('#cSend').disabled = true;
      try {
        if (t) {
          await api('/api/reply', { account: t.account, aweme_id: t.aweme_id, cid: t.cid, reply_to: t.reply_to || '', text });
          const c = findC(t.cid);
          if (c) { c.owner_replied = 1; c.my_reply = text; c.my_reply_at = Math.floor(Date.now() / 1000); }
          if (S.expanded[t.cid] && S.expanded[t.cid].items) S.expanded[t.cid].items.push({ nickname: acctName(a), avatar: a.avatar, text, time: Math.floor(Date.now() / 1000), own: true, reply_to_name: t.reply_to ? t.name : null });
          toast('已提交回复，审核通过后公开可见');
          if (c) changed([c], true); else renderComments();
        } else {
          await api('/api/comment', { account: w.account, aweme_id: w.id, text });
          toast('已提交评论，审核通过后公开可见');
          if (S.cView === 'all') loadComments(true);
        }
        ta.value = ''; autoGrow(ta); $('#cSend').classList.remove('ready'); setTarget(null);
      } catch (e) { toast(e.message, 6000); }
      finally { S.sending = false; $('#cSend').disabled = false; }
    };
    if (ls.get('hub-skip-confirm') === '1') return go();
    confirmBox(t ? '确认发送回复' : '确认发布评论', rows, go);
  }

  // ---------------- 确认弹窗
  let confirmCb = null;
  function confirmBox(title, rows, cb, opts = {}) {
    $('#confirmTitle').textContent = title; $('#confirmBody').innerHTML = rows; confirmCb = cb;
    $('#skipWrap').hidden = !!opts.noSkip; $('#skipConfirm').checked = false;
    $('#confirmYes').textContent = opts.yes || '发送';
    $('#confirmModal').hidden = false; $('#confirmYes').focus();
  }
  $('#confirmNo').addEventListener('click', () => { $('#confirmModal').hidden = true; confirmCb = null; });
  $('#confirmYes').addEventListener('click', () => {
    if (!$('#skipWrap').hidden && $('#skipConfirm').checked) ls.set('hub-skip-confirm', '1');
    $('#confirmModal').hidden = true; const cb = confirmCb; confirmCb = null; if (cb) cb();
  });

  // ---------------- AI 分身
  const BIZ = [
    { id: 'comment', name: '评论', desc: 'AI 以这个号的身份自动回复作品下的评论，公开可见' },
    { id: 'im_doppe_single_chat', name: '私聊', desc: 'AI 以这个号的身份自动回复粉丝私信' },
    { id: 'format', name: 'AI 聊天', desc: '粉丝在主页和你的 AI 分身聊天' },
  ];
  async function openAvatar(key) {
    const a = acctOf(key);
    $('#avatarTitle').textContent = `AI 分身 · ${acctName(a)}`; $('#avatarBody').textContent = '读取中…'; $('#avatarModal').hidden = false;
    try { renderAvatar(key, await api('/api/avatar?' + params({ account: key }))); }
    catch (e) { $('#avatarBody').textContent = e.message; }
  }
  function renderAvatar(key, st) {
    if (!st.exists) {
      $('#avatarBody').innerHTML = '<p>这个号还没有 AI 分身。</p><p class="warn">创建分身需要你本人阅读并同意抖音的《AI分身生成服务协议》（含宣传授权、停用后三年等条款），所以不在这里一键创建。需要的话在对话里让我帮你建。</p>';
      return;
    }
    $('#avatarBody').innerHTML = `<p class="warn">开关只影响这个号。分身由抖音内部服务回复，说错话的责任在账号本人。</p>` +
      BIZ.map((b) => `<div class="sw-row"><div>${b.name}<small>${b.desc}</small></div><button class="switch ${st.biz.includes(b.id) ? 'on' : ''}" data-biz="${b.id}" aria-label="${b.name}"></button></div>`).join('');
    $('#avatarBody').onclick = (e) => {
      const sw = e.target.closest('[data-biz]'); if (!sw) return;
      const b = BIZ.find((x) => x.id === sw.dataset.biz); const on = !sw.classList.contains('on');
      confirmBox(`${on ? '开启' : '关闭'} AI 分身「${b.name}」`, `<dt>账号</dt><dd><b>${esc(acctName(acctOf(key)))}</b></dd><dt>说明</dt><dd>${esc(b.desc)}</dd>`, async () => {
        sw.disabled = true;
        try { renderAvatar(key, await api('/api/avatar/biz', { account: key, biz: b.id, on })); toast(`「${b.name}」已${on ? '开启' : '关闭'}`); }
        catch (err) { toast(err.message, 5000); sw.disabled = false; }
      }, { noSkip: true, yes: on ? '开启' : '关闭' });
    };
  }
  $('#avatarClose').addEventListener('click', () => ($('#avatarModal').hidden = true));

  // ---------------- 扫码登录
  const login = { key: null, timer: null, expires: 0, busy: false, lastKey: null };
  async function openLogin(key) {
    login.lastKey = key;
    $('#loginTitle').textContent = key ? `重新登录「${acctName(acctOf(key))}」` : '添加抖音账号';
    $('#loginModal').hidden = false; $('#loginRetry').hidden = true; $('#qrImg').hidden = true;
    setQr('正在生成二维码…');
    try {
      const j = await api('/api/login/start', key ? { key } : {});
      login.key = j.key;
      if (j.status === 'success') return loginDone({ status: 'success' });
      login.expires = j.expires_at ? Date.parse(j.expires_at) : Date.now() + 600000;
      $('#qrImg').src = `/api/login/qr?key=${encodeURIComponent(j.key)}&t=${encodeURIComponent(TOKEN)}&_=${Date.now()}`; $('#qrImg').hidden = false;
      setQr('等待扫码，并在手机上确认授权…'); later(3000);
    } catch (e) { setQr(e.message, 'err'); $('#loginRetry').hidden = false; }
  }
  function setQr(t, cls) { const s = $('#qrState'); s.textContent = t; s.className = 'qr-state ' + (cls || ''); }
  function later(ms) { clearTimeout(login.timer); login.timer = setTimeout(poll, ms); }
  async function poll() {
    if (!login.key || $('#loginModal').hidden || login.busy) return;
    if (Date.now() > login.expires) { setQr('二维码过期了', 'err'); $('#qrImg').hidden = true; $('#loginRetry').hidden = false; return; }
    login.busy = true;
    try { const j = await api('/api/login/complete', { key: login.key }); if (j.status === 'pending') later(Math.max(2, j.retry_after || 2) * 1000); else loginDone(j); }
    catch (e) { setQr(e.message, 'err'); $('#loginRetry').hidden = false; }
    finally { login.busy = false; }
  }
  async function loginDone(j) {
    $('#qrImg').hidden = true;
    if (j.status === 'duplicate') { setQr(j.message, 'err'); $('#loginRetry').hidden = false; login.key = null; return; }
    setQr(`登录成功：${j.nickname || ''}，正在同步评论…`, 'ok');
    const key = login.key; login.key = null;
    await loadAccounts();
    try { await api('/api/sync', { accounts: [key] }); loadAccounts(); } catch (_) {}
  }
  async function closeLogin() {
    clearTimeout(login.timer); $('#loginModal').hidden = true;
    if (login.key) { try { await api('/api/login/cancel', { key: login.key }); } catch (_) {} login.key = null; loadAccounts(); }
  }
  $('#addAccount').addEventListener('click', () => openLogin(null));
  $('#loginRetry').addEventListener('click', () => openLogin(login.lastKey));
  $('#loginClose').addEventListener('click', closeLogin);

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!$('#confirmModal').hidden) { $('#confirmModal').hidden = true; confirmCb = null; }
    else if (!$('#ruleModal').hidden) $('#ruleModal').hidden = true;
    else if (!$('#avatarModal').hidden) $('#avatarModal').hidden = true;
    else if (!$('#loginModal').hidden) closeLogin();
  });

  // ================ 功能导航 ================
  const VIEWS = ['comments', 'publish', 'chat', 'auto', 'mine', 'search', 'history'];
  S.view = 'comments';
  function activeAccount() {
    if (S.filter.size === 1) return [...S.filter][0];
    return (S.accounts.find((a) => a.status === 'ok') || S.accounts[0] || {}).key;
  }
  function acctLabel() { const k = activeAccount(); return k ? `当前账号：${acctName(acctOf(k))}（在左侧切换）` : ''; }
  function showView(v) {
    if (!VIEWS.includes(v)) v = 'comments';
    S.view = v;
    document.querySelectorAll('#rail button').forEach((b) => b.classList.toggle('on', b.dataset.view === v));
    document.querySelectorAll('.view').forEach((el) => el.classList.toggle('on', el.id === 'v-' + v));
    ls.set('hub-view', v);
    if (v === 'publish') { renderPubAccounts(); loadPubList(); }
    if (v === 'mine') loadMine(true);
    if (v === 'search') $('#searchAcct').textContent = acctLabel();
    if (v === 'history') loadHist(true);
    if (v === 'auto') loadAuto();
    if (v === 'chat') { loadChat(true); $('#chatInput').focus(); }
  }
  $('#rail').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) showView(b.dataset.view); });
  // 左侧切账号时，其他页面跟着换
  const _renderAccounts = renderAccounts;
  renderAccounts = function () {
    _renderAccounts();
    if (S.view === 'publish') renderPubAccounts();
  };
  function onAccountSwitch() {
    if (S.view === 'mine') loadMine(true);
    if (S.view === 'history') loadHist(true);
    if (S.view === 'search') { $('#searchAcct').textContent = acctLabel(); if (S.sq) runSearch(true); }
  }
  $('#accts').addEventListener('click', () => setTimeout(onAccountSwitch));
  $('#acctAll').addEventListener('click', () => setTimeout(onAccountSwitch));

  // ================ 抖音内嵌播放器 ================
  const imgCache = {};
  const gal = { list: [], i: 0 };
  async function openPlayer(id, title, kind, acc) {
    $('#playerTitle').textContent = title || '';
    $('#playerOpen').href = `https://www.douyin.com/${kind === 'note' ? 'note' : 'video'}/${encodeURIComponent(id)}`;
    $('#playerModal').hidden = false;
    const isNote = kind === 'note';
    $('#gallery').hidden = !isNote; $('#playerFrame').hidden = isNote;
    if (!isNote) { $('#playerFrame').src = `https://open.douyin.com/player/video?vid=${encodeURIComponent(id)}&autoplay=1`; return; }
    // 图文：抖音内嵌播放器不支持，自己翻图
    gal.list = imgCache[id] || []; gal.i = 0; showGal();
    if (!gal.list.length) {
      $('#galMsg').textContent = '读取图片中…';
      try {
        const j = await api('/api/images?' + params({ account: acc || activeAccount(), id }));
        gal.list = imgCache[id] = j.images || [];
        if (!gal.list.length) $('#galMsg').textContent = (j.reason || '没拿到图片') + '，点下方「在抖音打开」查看';
        else showGal();
      } catch (e) { $('#galMsg').textContent = e.message + '，点下方「在抖音打开」查看'; }
    }
  }
  function showGal() {
    const n = gal.list.length;
    $('#galImg').hidden = !n; $('#galMsg').textContent = '';
    if (n) $('#galImg').src = gal.list[gal.i];
    $('#galIdx').hidden = n < 2; $('#galIdx').textContent = `${gal.i + 1} / ${n}`;
    $('#galPrev').hidden = $('#galNext').hidden = n < 2;
  }
  const galStep = (d) => { if (gal.list.length > 1) { gal.i = (gal.i + d + gal.list.length) % gal.list.length; showGal(); } };
  $('#galPrev').addEventListener('click', () => galStep(-1));
  $('#galNext').addEventListener('click', () => galStep(1));
  document.addEventListener('keydown', (e) => {
    if ($('#playerModal').hidden || $('#gallery').hidden) return;
    if (e.key === 'ArrowLeft') galStep(-1); if (e.key === 'ArrowRight') galStep(1);
  });
  function closePlayer() { $('#playerModal').hidden = true; $('#playerFrame').src = 'about:blank'; $('#galImg').removeAttribute('src'); }
  $('#playerClose').addEventListener('click', closePlayer);
  $('#playerModal').addEventListener('click', (e) => { if (e.target.id === 'playerModal') closePlayer(); });
  document.addEventListener('click', (e) => {
    const p = e.target.closest('[data-play]'); if (!p || e.metaKey || e.ctrlKey) return;
    e.preventDefault(); e.stopPropagation();
    openPlayer(p.dataset.play, p.dataset.title, p.dataset.kind, p.dataset.acc);
  }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#playerModal').hidden) closePlayer(); });

  // ================ 通用：作品卡片 / 用户行 ================
  const dur = (ms) => { if (!ms) return ''; const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  function cardHTML(it, opts = {}) {
    if (it.images && it.images.length) imgCache[it.id] = it.images;
    const title = it.title || (it.kind === 'note' ? '图文作品' : '视频作品');
    return `<div class="card">
      <a class="cv playable" href="${esc(it.link)}" data-play="${esc(it.id)}" data-kind="${esc(it.kind || 'video')}" data-title="${esc(it.title || '')}">
        ${img(it.cover) ? `<img src="${img(it.cover)}" alt="" loading="lazy">` : ''}
        ${it.kind === 'note' ? '<span class="tag-kind">图文</span>' : ''}${it.duration ? `<span class="dur">${dur(it.duration)}</span>` : ''}
        <div class="ov">${it.digg != null ? `<span>${icon('heart')}${num(it.digg)}</span>` : ''}${it.comment != null ? `<span>${icon('cmt')}${num(it.comment)}</span>` : ''}</div>
      </a>
      <a class="tt" href="${esc(it.link)}" target="_blank" rel="noreferrer" title="${esc(title)}">${esc(title)}</a>
      <div class="au">${img(it.author_avatar) ? `<img src="${img(it.author_avatar)}" alt="">` : ''}<span class="n">${esc(it.author ? '@' + it.author : '')}</span>
        <span>${opts.at && it.at ? `· ${opts.at}${ago(it.at)}` : it.time ? '· ' + ago(it.time) : ''}</span></div>
    </div>`;
  }
  function userRow(u, side = '') {
    return `<div class="urow">
      ${img(u.avatar) ? `<img class="av" src="${img(u.avatar)}" alt="" loading="lazy">` : `<span class="av">${esc((u.nickname || '?').slice(0, 1))}</span>`}
      <div class="bd"><div class="nm">${esc(u.nickname || '抖音用户')}${u.live ? '<span class="live-dot">直播中</span>' : ''}</div>
        <div class="meta">${[u.verify, u.followers != null ? num(u.followers) + ' 粉丝' : '', u.short_id ? '抖音号 ' + u.short_id : ''].filter(Boolean).map(esc).join(' · ')}</div>
        ${u.signature ? `<div class="sig">${esc(u.signature)}</div>` : ''}</div>
      ${side ? `<div class="side">${side}</div>` : ''}
    </div>`;
  }
  function pager(box, has, fn) {
    box.querySelector('.list-more')?.remove();
    if (has) { const b = document.createElement('button'); b.className = 'list-more'; b.textContent = '加载更多'; b.onclick = () => { b.textContent = '读取中…'; b.disabled = true; fn(); }; box.appendChild(b); }
  }

  // ================ 缓存：先显示上次结果，再后台拿最新 ================
  const memo = new Map();
  function metaHTML(j, refreshFn) {
    if (!j || !j._cached_at) return '';
    const age = Date.now() / 1000 - j._cached_at;
    const t = age < 60 ? '刚刚更新' : ago(j._cached_at) + '更新';
    return `${t}${j._stale ? ' · 正在后台刷新' : ''} · <button class="link" data-refresh>刷新</button>`;
  }
  function setMeta(sel, j, refreshFn) {
    const el = $(sel); if (!el) return;
    el.innerHTML = metaHTML(j);
    const b = el.querySelector('[data-refresh]'); if (b) b.onclick = refreshFn;
  }
  // reset=第一页：有内存缓存就先画；服务端返回旧数据时 3 秒后再取一次新的
  async function swr(url, reset, apply) {
    if (reset && memo.has(url)) apply(memo.get(url), true);
    const j = await api(url);
    if (reset) memo.set(url.replace('&refresh=1', ''), j);
    apply(j, false);
    if (reset && j._stale) {
      setTimeout(async () => {
        try { const k = await api(url.replace('&refresh=1', '')); if (k._cached_at !== j._cached_at) { memo.set(url.replace('&refresh=1', ''), k); apply(k, false); } } catch (_) {}
      }, 3500);
    }
  }

  // ================ 我的 ================
  const mine = { kind: 'likes', cursor: '', seq: 0 };
  function renderMine(j, reset) {
    const box = $('#mineList');
    box.className = 'feed' + (mine.kind === 'following' || mine.kind === 'mutuals' ? ' rows' : '');
    let html = '';
    if (mine.kind === 'likes' || mine.kind === 'favorites') html = j.items.map((it) => cardHTML(it, { at: mine.kind === 'likes' ? '点赞于 ' : '收藏于 ' })).join('');
    else if (mine.kind === 'following') html = j.items.map((u) => userRow(u, u.followed_at ? ago(u.followed_at) + '关注' : '')).join('');
    else html = j.items.map((u) => userRow(u)).join('');
    if (reset && mine.kind === 'mutuals') html = `<div class="note">共 ${j.total ?? '-'} 位互关好友；只有同样授权过这个应用的人才会显示详情（抖音的隐私规则）。</div>` + html;
    if (j.hidden) html += `<div class="note">另有 ${j.hidden} 条因隐私设置没有返回详情。</div>`;
    if (reset) box.innerHTML = html || '<div class="empty-tip">没有内容</div>'; else box.insertAdjacentHTML('beforeend', html);
    mine.cursor = j.cursor; pager(box, j.has_more && j.cursor, () => loadMine(false));
  }
  async function loadMine(reset, force) {
    const key = activeAccount(); if (!key) return;
    $('#mineAcct').textContent = acctLabel();
    const seq = ++mine.seq;
    const url = '/api/mine?' + params({ account: key, kind: mine.kind, cursor: reset ? '' : mine.cursor }) + (force ? '&refresh=1' : '');
    if (reset && !memo.has(url)) $('#mineList').innerHTML = '<div class="empty-tip">读取中…</div>';
    try {
      await swr(url, reset, (j) => { if (seq !== mine.seq) return; renderMine(j, reset); if (reset) setMeta('#mineMeta', j, () => loadMine(true, true)); });
    } catch (e) { if (seq === mine.seq && reset) $('#mineList').innerHTML = `<div class="empty-tip">${esc(e.message)}</div>`; else toast(e.message); }
  }
  $('#mineTabs').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    mine.kind = b.dataset.k; document.querySelectorAll('#mineTabs button').forEach((x) => x.classList.toggle('on', x === b)); loadMine(true);
  });

  // ================ 搜索 ================
  const sr = { type: 'all', cursor: '', sid: '', seq: 0 };
  function renderSearch(j, reset) {
    const box = $('#searchList');
    box.className = 'feed' + (sr.type === 'users' ? ' rows' : '');
    const html = sr.type === 'users' ? j.items.map((u) => userRow(u)).join('') : j.items.map((it) => cardHTML(it)).join('');
    if (reset) box.innerHTML = html || '<div class="empty-tip">没搜到内容</div>'; else box.insertAdjacentHTML('beforeend', html);
    sr.cursor = j.cursor; sr.sid = j.search_id; pager(box, j.has_more && j.cursor, () => runSearch(false));
  }
  async function runSearch(reset, force) {
    const key = activeAccount(); const kw = $('#sq').value.trim(); if (!kw || !key) return;
    S.sq = kw;
    const seq = ++sr.seq;
    const url = '/api/search?' + params({ account: key, type: sr.type, keyword: kw, sort: $('#sSort').value, publish_time: $('#sTime').value,
      cursor: reset ? '' : sr.cursor, search_id: reset ? '' : sr.sid }) + (force ? '&refresh=1' : '');
    if (reset && !memo.has(url)) $('#searchList').innerHTML = '<div class="empty-tip">搜索中…</div>';
    try {
      await swr(url, reset, (j) => { if (seq !== sr.seq) return; renderSearch(j, reset); if (reset) setMeta('#searchMeta', j, () => runSearch(true, true)); });
    } catch (e) { if (seq === sr.seq && reset) $('#searchList').innerHTML = `<div class="empty-tip">${esc(e.message)}</div>`; else toast(e.message); }
  }
  $('#searchForm').addEventListener('submit', (e) => { e.preventDefault(); runSearch(true); });
  $('#sTabs').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    sr.type = b.dataset.t; document.querySelectorAll('#sTabs button').forEach((x) => x.classList.toggle('on', x === b));
    $('#sSort').hidden = sr.type === 'users'; $('#sTime').hidden = !(sr.type === 'all' || sr.type === 'video');
    runSearch(true);
  });
  $('#sSort').addEventListener('change', () => runSearch(true));
  $('#sTime').addEventListener('change', () => runSearch(true));

  // ================ 历史 ================
  const hs = { kind: 'video', cursor: '', seq: 0 };
  const SRC = { normal_search: '主动搜索', default_search_keyword: '点了推荐词', sug: '联想词', history: '点了历史词' };
  function renderHist(j, reset) {
    const box = $('#histList');
    box.className = 'feed' + (hs.kind === 'video' ? '' : ' rows');
    let html = '';
    if (hs.kind === 'video') html = j.items.map((it) => cardHTML(it, { at: '看于 ' })).join('');
    if (hs.kind === 'live') html = j.items.map((r) => userRow({ nickname: r.owner, avatar: r.avatar }, `${esc(r.status || '')}<br>${r.viewers ? esc(r.viewers) + ' 人看过 · ' : ''}${r.watched ? ago(r.watched) + '看' : ''}`)).join('');
    if (hs.kind === 'comment') html = j.items.map((c) => `<div class="urow"><div class="bd"><div class="nm" style="font-weight:400">${esc(c.text)}</div>
        <div class="meta">${ago(c.time)}${c.is_reply ? ' · 回复' : ''}${c.digg ? ' · ♥ ' + c.digg : ''}${c.replies ? ' · ' + c.replies + ' 条回复' : ''}</div></div>
        <div class="side"><a class="link" href="${esc(c.link)}" data-play="${esc(c.aweme_id)}" data-title="">看作品</a></div></div>`).join('');
    if (hs.kind === 'search') {
      if (reset) html = '<div class="note">抖音接口只返回搜索时间和方式，关键词本身是加密的，看不到具体搜了什么。</div>';
      html += j.items.map((w) => `<div class="urow"><div class="bd"><div class="nm" style="font-weight:400">${esc(w.query || SRC[w.source] || w.source || '搜索')}</div><div class="meta">${ago(w.time)}</div></div></div>`).join('');
    }
    if (reset) box.innerHTML = html || '<div class="empty-tip">没有记录</div>'; else box.insertAdjacentHTML('beforeend', html);
    hs.cursor = j.cursor; pager(box, j.has_more && j.cursor, () => loadHist(false));
  }
  async function loadHist(reset, force) {
    const key = activeAccount(); if (!key) return;
    $('#histAcct').textContent = acctLabel();
    $('#hDays').hidden = !(hs.kind === 'comment' || hs.kind === 'search');
    const seq = ++hs.seq;
    // 默认 30 天时不带参数，和服务端预取用同一个缓存
    const days = (hs.kind === 'comment' || hs.kind === 'search') && $('#hDays').value !== '30' ? $('#hDays').value : '';
    const url = '/api/history?' + params({ account: key, kind: hs.kind, cursor: reset ? '' : hs.cursor, days }) + (force ? '&refresh=1' : '');
    if (reset && !memo.has(url)) $('#histList').innerHTML = '<div class="empty-tip">读取中…</div>';
    try {
      await swr(url, reset, (j) => { if (seq !== hs.seq) return; renderHist(j, reset); if (reset) setMeta('#histMeta', j, () => loadHist(true, true)); });
    } catch (e) { if (seq === hs.seq && reset) $('#histList').innerHTML = `<div class="empty-tip">${esc(e.message)}</div>`; else toast(e.message); }
  }
  $('#hTabs').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    hs.kind = b.dataset.k; document.querySelectorAll('#hTabs button').forEach((x) => x.classList.toggle('on', x === b)); loadHist(true);
  });
  $('#hDays').addEventListener('change', () => loadHist(true));

  // ================ 发作品 ================
  const pub = { upload: null, cover: null, accounts: new Set(), priv: 0, dl: true, uploading: false, tsp: null };
  function renderPubAccounts() {
    if (!pub.accounts.size) { const k = activeAccount(); if (k) pub.accounts.add(k); }
    $('#pubAccts').innerHTML = S.accounts.map((a) => `<label class="acct-check ${pub.accounts.has(a.key) ? 'on' : ''}" data-k="${esc(a.key)}">
      ${img(a.avatar) ? `<img src="${img(a.avatar)}" alt="">` : '<span class="ph"></span>'}${esc(acctName(a))}${a.status === 'need_login' ? '（需重新登录）' : ''}</label>`).join('');
    updatePubBtn();
  }
  $('#pubAccts').addEventListener('click', (e) => {
    const c = e.target.closest('.acct-check'); if (!c) return; e.preventDefault();
    const k = c.dataset.k; pub.accounts.has(k) ? pub.accounts.delete(k) : pub.accounts.add(k); renderPubAccounts();
  });
  const fmtSize = (n) => (n > 1 << 30 ? (n / (1 << 30)).toFixed(2) + ' GB' : (n / (1 << 20)).toFixed(1) + ' MB');
  function uploadLocal(file, kind, onProgress) {
    return new Promise((resolve, reject) => {
      const x = new XMLHttpRequest();
      x.open('POST', '/api/publish/file');
      x.setRequestHeader('X-Hub-Token', TOKEN);
      x.setRequestHeader('X-Filename', encodeURIComponent(file.name));
      x.setRequestHeader('X-Kind', kind);
      x.upload.onprogress = (e) => e.lengthComputable && onProgress && onProgress(e.loaded / e.total);
      x.onload = () => { let j = {}; try { j = JSON.parse(x.responseText); } catch (_) {} x.status === 200 ? resolve(j) : reject(new Error(j.message || '上传失败')); };
      x.onerror = () => reject(new Error('上传失败'));
      x.send(file);
    });
  }
  async function pickVideo(file) {
    if (!file) return;
    if (!/^video\//.test(file.type) && !/\.(mp4|mov|m4v|webm|avi|mkv|flv|3gp|mpe?g)$/i.test(file.name)) return toast('请选视频文件');
    const v = $('#pubVideo'); if (v.src) URL.revokeObjectURL(v.src);
    v.src = URL.createObjectURL(file); v.hidden = false; $('#dropEmpty').hidden = true;
    pub.upload = null; pub.uploading = true; pub.file = file; updatePubBtn();
    const info = $('#fileInfo'); info.hidden = false;
    info.innerHTML = `<div><b>${esc(file.name)}</b> · ${fmtSize(file.size)} <span id="vDur"></span> · <a href="#" id="reVideo">换一个</a></div><div class="bar"><i id="upBar"></i></div><div class="muted" id="upTxt">正在准备（先存到本机，发布时才上传到抖音）…</div>`;
    v.onloadedmetadata = () => { const d = $('#vDur'); if (d) d.textContent = '· ' + dur(v.duration * 1000) + ` · ${v.videoWidth}×${v.videoHeight}`; };
    try {
      const j = await uploadLocal(file, 'video', (p) => { const b = $('#upBar'); if (b) b.style.width = Math.round(p * 100) + '%'; });
      if (pub.file !== file) return;
      pub.upload = j; $('#upTxt').textContent = '已就绪';
    } catch (e) { $('#upTxt').textContent = e.message; toast(e.message); }
    finally { pub.uploading = false; updatePubBtn(); }
  }
  $('#pubFile').addEventListener('change', (e) => { pickVideo(e.target.files[0]); e.target.value = ''; });
  $('#fileInfo').addEventListener('click', (e) => { if (e.target.id === 'reVideo') { e.preventDefault(); $('#pubFile').click(); } });
  const drop = $('#drop');
  drop.addEventListener('click', (e) => { if (!$('#pubVideo').hidden) e.preventDefault(); });
  ['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', (e) => pickVideo(e.dataTransfer.files[0]));
  $('#pubVideo').addEventListener('timeupdate', () => { if (coverMode() === 'frame') setFrameTip(); });
  function coverMode() { return (document.querySelector('input[name=cover]:checked') || {}).value; }
  function setFrameTip() { const t = $('#pubVideo').currentTime || 0; pub.tsp = Math.round(t * 10) / 10; $('#frameTip').textContent = `（第 ${pub.tsp} 秒，拖动左边视频选画面）`; }
  document.querySelectorAll('input[name=cover]').forEach((r) => r.addEventListener('change', () => {
    const m = coverMode(); $('#frameTip').textContent = ''; $('#coverPreview').hidden = true;
    if (m === 'frame') { if ($('#pubVideo').hidden) { toast('先选视频'); } setFrameTip(); }
    if (m === 'image') $('#coverFile').click();
  }));
  $('#coverFile').addEventListener('change', async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    const pv = $('#coverPreview'); pv.hidden = false; pv.innerHTML = `<img src="${URL.createObjectURL(f)}" alt=""><span>${esc(f.name)} · 处理中…</span>`;
    try { pub.cover = await uploadLocal(f, 'cover'); pv.querySelector('span').textContent = `${f.name} · 已就绪`; }
    catch (err) { pub.cover = null; pv.querySelector('span').textContent = err.message; }
    updatePubBtn();
  });
  $('#pubText').addEventListener('input', () => { $('#pubCnt').textContent = `${$('#pubText').value.length}/1000`; updatePubBtn(); });
  $('#pubPriv').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; pub.priv = +b.dataset.v; document.querySelectorAll('#pubPriv button').forEach((x) => x.classList.toggle('on', x === b)); });
  $('#pubDl').addEventListener('click', () => { pub.dl = !pub.dl; $('#pubDl').classList.toggle('on', pub.dl); });
  function updatePubBtn() {
    const need = [];
    if (!pub.upload) need.push(pub.uploading ? '视频还在准备' : '选视频');
    if (!$('#pubText').value.trim()) need.push('写描述');
    if (!pub.accounts.size) need.push('选账号');
    if (coverMode() === 'image' && !pub.cover) need.push('选封面图');
    $('#pubGo').disabled = need.length > 0;
    $('#pubHint').textContent = need.length ? '还差：' + need.join('、') : (pub.accounts.size > 1 ? `将依次发到 ${pub.accounts.size} 个账号` : '');
  }
  $('#pubGo').addEventListener('click', () => {
    const accts = [...pub.accounts]; const text = $('#pubText').value.trim(); const m = coverMode();
    const PRIV = { 0: '公开', 1: '仅自己可见', 2: '好友可见' };
    const cover = m === 'image' ? `上传的图片（${esc(pub.cover.name)}）` : m === 'frame' ? `视频第 ${pub.tsp ?? 0} 秒的画面` : '抖音默认';
    const rows = `<dt>视频</dt><dd>${esc(pub.upload.name)}（${fmtSize(pub.upload.size)}）</dd>
      <dt>账号</dt><dd><b>${accts.map((k) => esc(acctName(acctOf(k)))).join('、')}</b>${accts.length > 1 ? '<br><span class="muted">同一条视频发到多个号，可能被抖音判为重复内容</span>' : ''}</dd>
      <dt>描述</dt><dd class="txt">${esc(text)}</dd><dt>封面</dt><dd>${cover}</dd>
      <dt>谁可以看</dt><dd>${PRIV[pub.priv]}</dd><dt>下载</dt><dd>${pub.dl ? '允许' : '不允许'}</dd>`;
    confirmBox('确认发布', rows, async () => {
      try {
        await api('/api/publish/submit', { accounts: accts, upload_id: pub.upload.upload_id, file_name: pub.upload.name, text,
          cover_upload_id: m === 'image' && pub.cover ? pub.cover.upload_id : '', cover_tsp: m === 'frame' ? pub.tsp : '', private_status: pub.priv, no_download: !pub.dl });
        toast('已加入发布队列');
        resetPub(); loadPubList();
      } catch (e) { toast(e.message, 5000); }
    }, { noSkip: true, yes: '发布' });
  });
  function resetPub() {
    const v = $('#pubVideo'); if (v.src) URL.revokeObjectURL(v.src); v.removeAttribute('src'); v.hidden = true; $('#dropEmpty').hidden = false;
    $('#fileInfo').hidden = true; $('#pubText').value = ''; $('#pubCnt').textContent = '0/1000'; $('#coverPreview').hidden = true;
    pub.upload = null; pub.cover = null; pub.file = null; document.querySelector('input[name=cover][value=auto]').checked = true; $('#frameTip').textContent = '';
    updatePubBtn();
  }
  async function loadPubList() {
    try {
      const j = await api('/api/publish/list');
      const RUN = ['排队中', '上传视频中', '上传封面中', '投稿中'];
      $('#pubList').innerHTML = j.items.length ? j.items.map((r) => {
        const cls = r.status === '已提交' ? 'ok' : RUN.includes(r.status) ? 'run' : 'bad';
        return `<div class="prow"><span class="muted">${ago(r.created_at)}</span><span class="t">${esc(acctName(acctOf(r.account)))}</span>
          <div style="min-width:0"><div class="t">${esc(r.text)}</div><div class="f">${esc(r.file_name || '')}</div></div>
          <div class="st">${r.link ? `<a class="link" href="${esc(r.link)}" data-play="${esc(r.item_id)}" data-title="${esc(r.text)}">播放</a>` : ''}
            ${r.status === '失败' ? `<button class="link" data-retry="${r.id}">重试</button>` : ''}<span class="st-tag ${cls}">${esc(r.status)}</span></div>
          ${r.error ? `<div class="err">${esc(r.error)}</div>` : ''}</div>`;
      }).join('') : '<div class="empty-tip">还没有发布记录</div>';
      const running = j.items.some((r) => RUN.includes(r.status));
      $('#pubDot').hidden = !running;
      clearTimeout(loadPubList.t); if (running) loadPubList.t = setTimeout(loadPubList, 3000);
      if (loadPubList.was && !running) { api('/api/sync', {}).catch(() => {}); }
      loadPubList.was = running;
    } catch (e) { toast(e.message); }
  }
  $('#pubList').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-retry]'); if (!b) return;
    try { await api('/api/publish/retry', { id: +b.dataset.retry }); loadPubList(); } catch (err) { toast(err.message, 5000); }
  });

  // ================ 自动回复 ================
  let auto = null;
  const MATCH = { any: '所有评论', keywords: '包含关键词', regex: '正则' };
  async function loadAuto() { try { auto = await api('/api/auto'); renderAuto(); } catch (e) { toast(e.message); } }
  function ruleSummary(r) {
    const who = r.accounts.length ? r.accounts.map((k) => acctName(acctOf(k))).join('、') : '全部账号';
    const m = r.match === 'any' ? '所有评论' : `${r.match === 'regex' ? '匹配正则' : '包含'}「${r.patterns.slice(0, 6).join('、')}${r.patterns.length > 6 ? '…' : ''}」`;
    return `${esc(who)} · ${esc(m)}`;
  }
  function renderAuto() {
    $('#autoOn').classList.toggle('on', auto.enabled);
    $('#autoCap').value = String(auto.hourly_cap);
    $('#autoState').textContent = auto.enabled ? `已开启，只处理 ${ago(auto.since)}开启之后的新评论` : '已关闭，规则不会执行';
    $('#autoState').className = 'page-sub' + (auto.enabled ? ' run-on' : '');
    $('#ruleList').innerHTML = auto.rules.length ? auto.rules.map((r, i) => `<div class="rule ${r.enabled ? '' : 'off'}" data-id="${r.id}">
        <div class="ord"><button data-mv="up" ${i === 0 ? 'disabled' : ''} title="上移">▲</button><span>${i + 1}</span><button data-mv="down" ${i === auto.rules.length - 1 ? 'disabled' : ''} title="下移">▼</button></div>
        <div class="rbody"><div class="rname">${esc(r.name)}<span class="st-tag ${r.action === 'skip' ? 'bad' : 'ok'}">${r.action === 'skip' ? '不回复' : '自动回复'}</span>${r.hits ? `<span class="muted">命中 ${r.hits} 次</span>` : ''}</div>
          <div class="rsum">${ruleSummary(r)}</div>
          ${r.action === 'reply' ? `<div class="rtpl">${r.templates.slice(0, 3).map((t) => `<span>${esc(t)}</span>`).join('')}${r.templates.length > 3 ? `<span>+${r.templates.length - 3}</span>` : ''}</div>` : '<div class="rsum">命中后不回复，并标为已处理</div>'}</div>
        <div class="ract"><button class="link" data-edit>编辑</button><button class="link" data-del>删除</button><button class="switch ${r.enabled ? 'on' : ''}" data-toggle aria-label="启用"></button></div>
      </div>`).join('') : '<div class="empty-tip">还没有规则</div>';
    const ST = { ok: ['ok', '已回复'], unknown: ['bad', '结果不确定'], failed: ['bad', '失败'] };
    $('#autoLog').innerHTML = auto.log.length ? auto.log.map((l) => {
      const st = l.action === 'skip' ? ['', '不回复'] : ST[l.status] || ['', l.status];
      return `<div class="prow alog"><span class="muted">${ago(l.ts)}</span><span class="t">${esc(acctName(acctOf(l.account)))}</span>
        <div style="min-width:0"><div class="t">${esc(l.nickname || '')}：${esc(l.text)}</div><div class="f">${l.reply ? '↳ ' + esc(l.reply) : ''}${l.error ? ' · ' + esc(l.error) : ''}</div></div>
        <div class="st"><span class="muted">${esc(l.rule_name || '')}</span><span class="st-tag ${st[0]}">${st[1]}</span></div></div>`;
    }).join('') : '<div class="empty-tip">还没有执行记录</div>';
  }
  $('#autoOn').addEventListener('click', () => {
    const on = !auto.enabled;
    const act = auto.rules.filter((r) => r.enabled).length;
    const go = async () => { try { auto = await api('/api/auto/settings', { enabled: on }); renderAuto(); toast(on ? '自动回复已开启' : '自动回复已关闭'); } catch (e) { toast(e.message); } };
    if (!on) return go();
    confirmBox('开启自动回复', `<dt>会做什么</dt><dd>每次同步后，按规则<b>自动公开回复</b>新评论，或把不需要回的标为已处理。</dd>
      <dt>范围</dt><dd>只处理从现在起的新评论，不会去回已有的评论。</dd>
      <dt>规则</dt><dd>当前启用了 ${act} 条规则${act ? '' : '（没有启用的规则，开了也不会执行）'}</dd>
      <dt>限制</dt><dd>每个号每小时最多 ${auto.hourly_cap} 条；同一个人 24 小时内只自动回一次。</dd>
      <dt>提醒</dt><dd>如果某个号同时开了 AI 分身的「评论」场景，同一条评论可能被回两次。</dd>`, go, { noSkip: true, yes: '开启' });
  });
  $('#autoCap').addEventListener('change', async () => { try { auto = await api('/api/auto/settings', { hourly_cap: +$('#autoCap').value }); renderAuto(); } catch (e) { toast(e.message); } });
  $('#ruleList').addEventListener('click', async (e) => {
    const row = e.target.closest('.rule'); if (!row) return;
    const r = auto.rules.find((x) => x.id === +row.dataset.id); if (!r) return;
    try {
      if (e.target.dataset.mv) { auto = await api('/api/auto/rule/move', { id: r.id, dir: e.target.dataset.mv }); renderAuto(); }
      else if (e.target.closest('[data-toggle]')) { auto = await api('/api/auto/rule', { ...r, enabled: !r.enabled }); renderAuto(); }
      else if (e.target.closest('[data-edit]')) openRule(r);
      else if (e.target.closest('[data-del]')) { if (confirm(`删除规则「${r.name}」？`)) { auto = await api('/api/auto/rule/delete', { id: r.id }); renderAuto(); } }
    } catch (err) { toast(err.message); }
  });
  let editing = null;
  function openRule(r) {
    editing = r || { name: '', enabled: true, accounts: [], match: 'keywords', patterns: [], action: 'reply', templates: [] };
    $('#ruleTitle').textContent = r ? '编辑规则' : '新建规则';
    $('#rName').value = editing.name; $('#rMatch').value = editing.match;
    $('#rPats').value = editing.patterns.join('\n'); $('#rTpls').value = editing.templates.join('\n');
    document.querySelector(`input[name=rAct][value=${editing.action}]`).checked = true;
    $('#rAccts').innerHTML = S.accounts.map((a) => `<label class="acct-check ${editing.accounts.includes(a.key) ? 'on' : ''}" data-k="${esc(a.key)}">${img(a.avatar) ? `<img src="${img(a.avatar)}" alt="">` : '<span class="ph"></span>'}${esc(acctName(a))}</label>`).join('');
    syncRuleForm(); $('#ruleModal').hidden = false; $('#rName').focus();
  }
  function syncRuleForm() {
    $('#rPatsWrap').hidden = $('#rMatch').value === 'any';
    $('#rPatsLabel').textContent = $('#rMatch').value === 'regex' ? '正则表达式（一行一个，命中任意一个就算）' : '关键词（一行一个，包含任意一个就算）';
    $('#rTplsWrap').hidden = document.querySelector('input[name=rAct]:checked').value !== 'reply';
  }
  $('#rMatch').addEventListener('change', syncRuleForm);
  document.querySelectorAll('input[name=rAct]').forEach((x) => x.addEventListener('change', syncRuleForm));
  $('#rAccts').addEventListener('click', (e) => { const c = e.target.closest('.acct-check'); if (c) { e.preventDefault(); c.classList.toggle('on'); } });
  $('#ruleAdd').addEventListener('click', () => openRule(null));
  $('#ruleCancel').addEventListener('click', () => ($('#ruleModal').hidden = true));
  $('#ruleSave').addEventListener('click', async () => {
    const lines = (v) => v.split('\n').map((x) => x.trim()).filter(Boolean);
    try {
      auto = await api('/api/auto/rule', { id: editing.id, enabled: editing.enabled, name: $('#rName').value, match: $('#rMatch').value,
        patterns: lines($('#rPats').value), action: document.querySelector('input[name=rAct]:checked').value, templates: lines($('#rTpls').value),
        accounts: [...document.querySelectorAll('#rAccts .acct-check.on')].map((x) => x.dataset.k) });
      $('#ruleModal').hidden = true; renderAuto(); toast('已保存');
    } catch (e) { toast(e.message, 5000); }
  });
  $('#autoTestForm').addEventListener('submit', async (e) => {
    e.preventDefault(); const text = $('#autoTestText').value.trim(); if (!text) return;
    try {
      const j = await api('/api/auto/test', { account: activeAccount(), text, include_disabled: true });
      $('#autoTestOut').innerHTML = !j.rule ? '没有命中任何规则 → 留给人工处理'
        : `命中「${esc(j.rule.name)}」${j.rule.enabled ? '' : '（这条规则没启用）'} → ${j.rule.action === 'skip' ? '不回复，标为已处理' : '回复：<b>' + esc(j.reply) + '</b>'}`;
    } catch (err) { toast(err.message); }
  });

  // ================ AI 代办 ================
  function mdInline(t) { return t.replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>'); }
  function md(text) {
    const L = esc(text).split('\n'); let out = '', i = 0;
    const cells = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => mdInline(c.trim()));
    while (i < L.length) {
      const l = L[i];
      if (/^\s*\|.*\|\s*$/.test(l) && /^\s*\|[\s:|-]+\|\s*$/.test(L[i + 1] || '')) {
        out += '<table><tr>' + cells(l).map((c) => `<th>${c}</th>`).join('') + '</tr>'; i += 2;
        while (i < L.length && /^\s*\|.*\|\s*$/.test(L[i])) { out += '<tr>' + cells(L[i]).map((c) => `<td>${c}</td>`).join('') + '</tr>'; i++; }
        out += '</table>'; continue;
      }
      if (/^\s*#{1,6}\s+/.test(l)) { out += `<h5>${mdInline(l.replace(/^\s*#{1,6}\s+/, ''))}</h5>`; i++; continue; }
      const list = /^\s*[-*]\s+/.test(l) ? [/^\s*[-*]\s+/, 'ul'] : /^\s*\d+[.、]\s+/.test(l) ? [/^\s*\d+[.、]\s+/, 'ol'] : null;
      if (list) { out += `<${list[1]}>`; while (i < L.length && list[0].test(L[i])) { out += `<li>${mdInline(L[i].replace(list[0], ''))}</li>`; i++; } out += `</${list[1]}>`; continue; }
      if (l.trim()) out += `<p>${mdInline(l)}</p>`;
      i++;
    }
    return out;
  }
  const chat = { sig: '', timer: null };
  const TIPS = ['帮我找下最近发的十条视频，哪些点赞比较高，分析下数据', '所有账号现在有多少条评论没回？挑出最该回的 10 条', '看看待处理评论里大家都在问什么，归个类', '给最近一条作品的每条待处理评论拟一条回复，先给我看'];
  async function loadChat(force) {
    try {
      const j = await api('/api/chat');
      const st = $('#agentSt'); st.className = 'agent-st' + (j.agent_online ? ' on' : '');
      st.textContent = j.agent_online ? `${j.agent_name && j.agent_name !== 'agent' ? j.agent_name : 'Agent'} 在线` : '没有 agent 在线';
      const waiting = j.messages.filter((m) => m.role === 'user' && (m.status === 'pending' || m.status === 'running')).length;
      $('#chatDot').hidden = !waiting;
      $('#chatHint').textContent = j.agent_online ? 'Enter 发送，Shift+Enter 换行 · 由你自己的 agent 执行，涉及回复和发布会先问你'
        : '现在没有 agent 连着管理台，任务会先排队。让你的 agent（WorkBuddy、Claude Code 等）装上仓库里的 skills/douyin-hub，然后对它说「处理管理台的代办」';
      const sig = j.messages.map((m) => m.id + m.status).join(',') + j.agent_online;
      if (sig === chat.sig && !force) return;
      chat.sig = sig;
      const box = $('#chatList'); const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
      const ST = { pending: j.agent_online ? '排队中' : '等 agent 上线', running: '<span class="dots">处理中</span>', done: '', failed: '没做成' };
      box.innerHTML = j.messages.length ? j.messages.map((m) => m.role === 'user'
        ? `<div class="msg user"><div class="bub">${esc(m.text)}</div><div class="meta">${m.account ? esc(acctName(acctOf(m.account))) + ' · ' : ''}${ago(m.ts)}${ST[m.status] ? ' · ' + ST[m.status] : ''}</div></div>`
        : `<div class="msg agent ${m.status === 'progress' ? 'progress' : ''}"><div class="bub">${md(m.text)}</div>${m.status === 'progress' ? '' : `<div class="meta">${ago(m.ts)}</div>`}</div>`).join('')
        : `<div class="chat-empty">把要办的事写在下面，交给你自己的 AI agent 去做。<br>管理台不内置大模型：谁的 agent 连着，谁来干活。<br>查数据它会直接做；回复评论、发作品这类会公开的操作，它会先问你。</div>`;
      $('#chatTips').innerHTML = j.messages.length ? '' : TIPS.map((t) => `<button>${esc(t)}</button>`).join('');
      if (atBottom || force) box.scrollTop = box.scrollHeight;
    } catch (_) {}
  }
  async function chatSend() {
    const ta = $('#chatInput'); const text = ta.value.trim(); if (!text) return;
    ta.value = ''; autoGrow(ta); $('#chatSend').classList.remove('ready');
    try { await api('/api/chat', { text, account: S.filter.size === 1 ? [...S.filter][0] : '' }); loadChat(true); } catch (e) { toast(e.message); ta.value = text; }
  }
  $('#chatInput').addEventListener('input', (e) => { autoGrow(e.target); $('#chatSend').classList.toggle('ready', !!e.target.value.trim()); });
  $('#chatInput').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); chatSend(); } });
  $('#chatSend').addEventListener('click', chatSend);
  $('#chatTips').addEventListener('click', (e) => { if (e.target.tagName === 'BUTTON') { $('#chatInput').value = e.target.textContent; $('#chatInput').focus(); $('#chatSend').classList.add('ready'); } });
  $('#chatClear').addEventListener('click', async () => { if (confirm('清空全部对话和代办？')) { await api('/api/chat/clear', {}); loadChat(true); } });
  setInterval(() => { if (!document.hidden) loadChat(S.view !== 'chat' ? false : false); }, 2500);

  // ---------------- 启动
  // 地址栏 #view=search&q=关键词&open=1 可以直接打开某一页（演示和截图用）
  const hp = new URLSearchParams(location.hash.slice(1));
  loadAccounts().then(async () => {
    await loadWorks(true);
    showView(hp.get('view') || ls.get('hub-view') || 'comments');
    if (hp.get('open') && S.works[+hp.get('open') - 1]) { openWork(S.works[+hp.get('open') - 1]); if (hp.get('all')) { S.cView = 'all'; syncChips(); loadComments(true); } }
    if (hp.get('q')) { $('#sq').value = hp.get('q'); runSearch(true); }
  });
  setInterval(() => { if (!document.hidden) loadAccounts().catch(() => {}); }, 60000);
})();
