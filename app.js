(() => {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- 纸页显现 ---------- */
  const reveals = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && !reduceMotion) {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('in');
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
    );
    reveals.forEach((el) => io.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add('in'));
  }

  /* ---------- 复制 SHA-256 ---------- */
  const bindCopy = (btnId, codeId) => {
    const btn = document.getElementById(btnId);
    const code = document.getElementById(codeId);
    if (!btn || !code) return;
    btn.addEventListener('click', async () => {
      const value = code.textContent.trim();
      let done = false;
      try {
        await navigator.clipboard.writeText(value);
        done = true;
      } catch {
        const range = document.createRange();
        range.selectNodeContents(code);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        done = document.execCommand('copy');
        selection.removeAllRanges();
      }
      if (!done) return;
      const old = btn.textContent;
      btn.textContent = '已复制';
      btn.classList.add('copied');
      window.setTimeout(() => {
        btn.textContent = old;
        btn.classList.remove('copied');
      }, 1800);
    });
  };
  bindCopy('copyShaDl', 'shaTextDl');

  const year = document.getElementById('year');
  if (year) year.textContent = String(new Date().getFullYear());

  /* ---------- 统计：字段与上报协议沿用既有 Worker ---------- */
  const STATS_API = 'https://eratw-android.asia/site/stats';
  const HIT_API = 'https://eratw-android.asia/site/hit';
  const STATS_TTL = 15 * 60 * 1000;
  const STATS_CACHE_KEY = 'etw_stats_v1';
  const VISITOR_KEY = 'etw_vid';
  const VIEW_DAY_KEY = 'etw_view_day';
  const DL_SENT_KEY = 'etw_dl_sent';

  // localStorage 不可用（无痕模式 / 存储被禁）时用页面级内存表兜底：否则 storageGet 恒为 null，
  // visitorId 每次调用都会重新随机生成，按日浏览去重与终身下载去重也会被一起击穿。
  const memStore = new Map();
  const storageGet = (key) => {
    try {
      const value = window.localStorage.getItem(key);
      if (value !== null) return value;
    } catch (_) {
      // 落到内存兜底。
    }
    return memStore.has(key) ? memStore.get(key) : null;
  };
  const storageSet = (key, value) => {
    memStore.set(key, String(value));
    try {
      window.localStorage.setItem(key, value);
    } catch (_) {
      // 无痕模式 / 存储被禁：内存兜底已写入，本次页面会话继续生效。
    }
  };
  const utcDay = () => new Date().toISOString().slice(0, 10);
  const fmt = (n) => String(Math.max(0, Math.round(Number(n) || 0))).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const fmtAxis = (n) => (Number.isInteger(n) ? fmt(n) : String(Math.round(n * 10) / 10));
  const shortDay = (day) => (day ? day.slice(5).replace('-', '.') : '—');
  const formatTime = (iso) => {
    const d = iso ? new Date(iso) : new Date();
    if (Number.isNaN(d.getTime())) return '—';
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };

  const visitorId = () => {
    let id = storageGet(VISITOR_KEY) || '';
    if (!/^[0-9a-f]{32}$/.test(id)) {
      const bytes = new Uint8Array(16);
      if (window.crypto && window.crypto.getRandomValues) {
        window.crypto.getRandomValues(bytes);
      } else {
        for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
      }
      id = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
      storageSet(VISITOR_KEY, id);
    }
    return id;
  };

  const sendHit = (kind) => {
    const payload = JSON.stringify({ kind, id: visitorId() });
    try {
      if (navigator.sendBeacon) {
        const blob = new Blob([payload], { type: 'text/plain;charset=UTF-8' });
        if (navigator.sendBeacon(HIT_API, blob)) return;
      }
    } catch (_) {
      // 落到下面的 fetch 兜底。
    }
    try {
      fetch(HIT_API, {
        method: 'POST',
        body: payload,
        headers: { 'content-type': 'text/plain' },
        keepalive: true,
        mode: 'cors',
      });
    } catch (_) {
      // 计数失败不影响页面。
    }
  };

  // 浏览：同一浏览器每个 UTC 日只发一次；下载：同一浏览器终身只发一次（服务端再兜一层去重）。
  try {
    const day = utcDay();
    if (storageGet(VIEW_DAY_KEY) !== day) {
      storageSet(VIEW_DAY_KEY, day);
      window.setTimeout(() => sendHit('view'), 900);
    }
  } catch (_) {
    window.setTimeout(() => sendHit('view'), 900);
  }
  document.querySelectorAll('[data-download]').forEach((link) => {
    link.addEventListener('click', () => {
      if (storageGet(DL_SENT_KEY) === '1') return;
      storageSet(DL_SENT_KEY, '1');
      sendHit('download');
    });
  });

  const statsCache = (allowStale) => {
    try {
      const raw = storageGet(STATS_CACHE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.ts || !parsed.data) return null;
      if (!allowStale && Date.now() - parsed.ts > STATS_TTL) return null;
      return parsed;
    } catch (_) {
      return null;
    }
  };

  const animatedValues = new WeakSet();
  const animateNumber = (el, target, prefix) => {
    if (reduceMotion || target > 999999) {
      el.textContent = prefix + fmt(target);
      return;
    }
    const start = window.performance.now();
    const duration = 900;
    const step = (now) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = prefix + fmt(target * eased);
      if (p < 1) window.requestAnimationFrame(step);
    };
    window.requestAnimationFrame(step);
  };

  const setKpi = (name, value, sub, prefix) => {
    const card = document.querySelector(`.kpi[data-kpi="${name}"]`);
    if (!card) return;
    card.classList.remove('is-loading');
    const valueEl = card.querySelector('[data-value]');
    const subEl = card.querySelector('[data-sub]');
    if (value === null || value === undefined || Number.isNaN(Number(value))) {
      valueEl.textContent = '—';
    } else if (!animatedValues.has(valueEl)) {
      animatedValues.add(valueEl);
      animateNumber(valueEl, Number(value), prefix || '');
    } else {
      valueEl.textContent = (prefix || '') + fmt(value);
    }
    if (sub && subEl) subEl.textContent = sub;
  };

  const setFoot = (text) => {
    const foot = document.getElementById('statsUpdated');
    if (foot) foot.textContent = text;
  };
  const setRetry = (visible) => {
    const btn = document.getElementById('statsRetry');
    if (btn) btn.hidden = !visible;
  };

  function niceMax(value) {
    if (value <= 4) return 4;
    const exp = Math.pow(10, Math.floor(Math.log10(value)));
    const steps = [1, 2, 2.5, 5, 10];
    const f = value / exp;
    const step = steps.find((s) => f <= s) || 10;
    return Math.max(1, Math.round(step * exp));
  }

  const axisX = (padL, band, i) => padL + band * i + band / 2;
  const linePath = (points) =>
    points.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

  function renderSiteChart(days) {
    const box = document.getElementById('chartSite');
    if (!box) return;
    const total = days.reduce((sum, d) => sum + (d.views || 0) + (d.downloads || 0), 0);
    if (!total) {
      box.innerHTML = '<div class="chart-empty">站点计数从上线当天开始累积<br>明天再来看第一条曲线</div>';
      return;
    }
    const width = Math.max(300, box.clientWidth || 520);
    const height = 216;
    const padL = 34;
    const padR = 6;
    const padT = 12;
    const padB = 24;
    const innerW = width - padL - padR;
    const innerH = height - padT - padB;
    const max = niceMax(Math.max(...days.map((d) => Math.max(d.views || 0, d.downloads || 0)), 1));
    const band = innerW / days.length;
    const barW = Math.max(3, Math.min(13, band * 0.24));
    const base = padT + innerH;
    let svg = `<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="presentation">`;
    for (let i = 0; i <= 2; i += 1) {
      const value = (max * i) / 2;
      const y = base - (value / max) * innerH;
      svg += `<line class="chart-gridline" x1="${padL}" y1="${y}" x2="${width - padR}" y2="${y}"/>`;
      svg += `<text class="chart-axis" x="${padL - 8}" y="${y + 3}" text-anchor="end">${fmtAxis(value)}</text>`;
    }
    days.forEach((d, i) => {
      const cx = axisX(padL, band, i);
      const vh = ((d.views || 0) / max) * innerH;
      const dh = ((d.downloads || 0) / max) * innerH;
      svg += `<rect x="${(cx - barW - 1.2).toFixed(1)}" y="${(base - vh).toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(vh, 0.8).toFixed(1)}" fill="#6F8C74"><title>${shortDay(d.day)} 浏览 ${fmt(d.views)}</title></rect>`;
      svg += `<rect x="${(cx + 1.2).toFixed(1)}" y="${(base - dh).toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(dh, 0.8).toFixed(1)}" fill="#C6A15B"><title>${shortDay(d.day)} 下载点击 ${fmt(d.downloads)}</title></rect>`;
      if (i % 2 === 0) {
        svg += `<text class="chart-axis" x="${cx.toFixed(1)}" y="${height - 6}" text-anchor="middle">${shortDay(d.day)}</text>`;
      }
    });
    svg += '</svg>';
    box.innerHTML = svg;
  }

  function renderPlayerChart(days) {
    const box = document.getElementById('chartPlayers');
    if (!box) return;
    const hasData = days.some((d) => d.dau !== null || (d.new_players || 0) > 0);
    if (!hasData) {
      box.innerHTML = '<div class="chart-empty">玩家曲线从今天开始累积<br>明天再来看第一条日活</div>';
      return;
    }
    const width = Math.max(300, box.clientWidth || 520);
    const height = 216;
    const padL = 34;
    const padR = 6;
    const padT = 12;
    const padB = 24;
    const innerW = width - padL - padR;
    const innerH = height - padT - padB;
    const max = niceMax(
      Math.max(...days.map((d) => Math.max(d.dau || 0, d.new_players || 0, d.new_active || 0)), 1)
    );
    const band = innerW / days.length;
    const barW = Math.max(4, Math.min(18, band * 0.42));
    const base = padT + innerH;
    const yOf = (value) => base - (value / max) * innerH;
    let svg = `<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="presentation">`;
    for (let i = 0; i <= 2; i += 1) {
      const value = (max * i) / 2;
      const y = yOf(value);
      svg += `<line class="chart-gridline" x1="${padL}" y1="${y}" x2="${width - padR}" y2="${y}"/>`;
      svg += `<text class="chart-axis" x="${padL - 8}" y="${y + 3}" text-anchor="end">${fmtAxis(value)}</text>`;
    }
    const points = days.map((d, i) => ({ x: axisX(padL, band, i), y: yOf(d.new_players || 0) }));
    days.forEach((d, i) => {
      const cx = axisX(padL, band, i);
      if (d.dau !== null && d.dau !== undefined) {
        const h = (d.dau / max) * innerH;
        svg += `<rect x="${(cx - barW / 2).toFixed(1)}" y="${(base - h).toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(h, 0.8).toFixed(1)}" fill="#EDEBE2" fill-opacity=".86"><title>${shortDay(d.day)} 日活 ${fmt(d.dau)} · 新增玩家 ${fmt(d.new_players)} · 新增日活 ${d.new_active === null ? '未保留' : fmt(d.new_active)}</title></rect>`;
      }
      if (i % 2 === 0) {
        svg += `<text class="chart-axis" x="${cx.toFixed(1)}" y="${height - 6}" text-anchor="middle">${shortDay(d.day)}</text>`;
      }
    });
    // 新增玩家：薄金实线；新增日活：灰月虚线（只连有数据的区段）。
    svg += `<path d="${linePath(points)}" fill="none" stroke="#C6A15B" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`;
    points.forEach((p, i) => {
      svg += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="2.1" fill="#C6A15B"><title>${shortDay(days[i].day)} 新增玩家 ${fmt(days[i].new_players)}</title></circle>`;
    });
    let segment = [];
    const flush = () => {
      if (segment.length > 1) {
        svg += `<path d="${linePath(segment)}" fill="none" stroke="#A8A79C" stroke-width="1.3" stroke-dasharray="3 4" stroke-linecap="round"/>`;
      }
      segment.forEach((p) => {
        svg += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="1.8" fill="#A8A79C"/>`;
      });
      segment = [];
    };
    days.forEach((d, i) => {
      if (d.new_active === null || d.new_active === undefined) {
        flush();
      } else {
        segment.push({ x: axisX(padL, band, i), y: yOf(d.new_active) });
      }
    });
    flush();
    svg += '</svg>';
    const missing = days.some((d) => d.dau === null);
    box.innerHTML = svg + (missing ? '<p class="chart-note">空缺日 = 活跃数据未保留</p>' : '');
  }

  let statsData = null;
  let statsLoading = false;
  let lastStatsAttempt = 0;

  function renderStats(data) {
    statsData = data;
    const site = data.site || {};
    const players = data.players || {};
    const days = players.days || [];
    const yesterday = days[days.length - 2] || {};
    const since = site.since ? shortDay(site.since) : '';
    const prefix = players.truncated ? '≥' : '';
    const sitePrefix = site.truncated ? '≥' : '';

    // worker /site/stats 的 site.truncated = visitors.truncated || downloaders.truncated；
    // 翻页上限截断时独立访客/下载数是下界，同样要加 ≥ 前缀。
    setKpi('views', site.visitors, `独立访客 · 今日 ${fmt(site.today_views)}`, sitePrefix);
    setKpi('downloads', site.downloaders, `独立下载 · 今日 ${fmt(site.today_downloads)}`, sitePrefix);
    setKpi('players', players.total, `累计匿名登记${since ? ` · 自 ${since} 起` : ''}`, prefix);
    setKpi('newPlayers', players.today_new, `昨日新增 ${fmt(yesterday.new_players || 0)}`);
    setKpi(
      'active',
      players.today_active,
      `其中新增日活 ${players.today_new_active === null || players.today_new_active === undefined ? '—' : fmt(players.today_new_active)}`
    );
    setKpi('peak', players.peak_dau, `峰值 ${players.peak_day ? shortDay(players.peak_day) : '—'}`);
    setFoot(`更新于 ${formatTime(data.generated_at)}`);
    setRetry(false);
    renderSiteChart(site.days || []);
    renderPlayerChart(days);
  }

  function renderStatsError() {
    ['views', 'downloads', 'players', 'newPlayers', 'active', 'peak'].forEach((name) => {
      const card = document.querySelector(`.kpi[data-kpi="${name}"]`);
      if (!card) return;
      card.classList.remove('is-loading');
      const value = card.querySelector('[data-value]');
      const sub = card.querySelector('[data-sub]');
      if (value) value.textContent = '—';
      if (sub) sub.textContent = '统计暂时不可用';
    });
    const message = '<div class="chart-empty">统计暂时不可用<br>请稍后重试，页面其他内容不受影响</div>';
    const siteBox = document.getElementById('chartSite');
    const playerBox = document.getElementById('chartPlayers');
    if (siteBox) siteBox.innerHTML = message;
    if (playerBox) playerBox.innerHTML = message;
    setFoot('统计接口暂时不可用');
    setRetry(true);
  }

  async function loadStats(force) {
    if (statsLoading) return;
    if (!force && lastStatsAttempt && Date.now() - lastStatsAttempt < 3000) return;
    const fresh = statsCache(false);
    if (fresh && !force) {
      renderStats(fresh.data);
      return;
    }
    const stale = fresh || statsCache(true);
    statsLoading = true;
    lastStatsAttempt = Date.now();
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 12000);
      const response = await fetch(STATS_API, { cache: 'default', signal: controller.signal });
      window.clearTimeout(timer);
      if (!response.ok) throw new Error(`stats ${response.status}`);
      const data = await response.json();
      if (!data || !data.site || !data.players) throw new Error('bad payload');
      storageSet(STATS_CACHE_KEY, JSON.stringify({ ts: Date.now(), data }));
      renderStats(data);
    } catch (_) {
      if (stale) {
        renderStats(stale.data);
        setFoot(`更新失败 · 暂显示 ${formatTime(stale.data.generated_at)} 的数据`);
        setRetry(true);
      } else {
        renderStatsError();
      }
    } finally {
      statsLoading = false;
    }
  }

  const statsSection = document.getElementById('stats');
  if (statsSection) {
    // 加载后先拉一次，不依赖滚动观察器：整页截图与部分内嵌浏览器不会触发观察器。
    // 观察器只做滚动到附近的兜底（loadStats 自带 3 秒防抖）。
    window.setTimeout(() => loadStats(false), 1200);
    if ('IntersectionObserver' in window) {
      const statsObserver = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            statsObserver.disconnect();
            loadStats(false);
          }
        },
        { rootMargin: '400px 0px' }
      );
      statsObserver.observe(statsSection);
    } else {
      loadStats(false);
    }
  }
  const statsRetry = document.getElementById('statsRetry');
  if (statsRetry) {
    statsRetry.addEventListener('click', () => loadStats(true));
  }

  let statsResizeTimer;
  window.addEventListener('resize', () => {
    window.clearTimeout(statsResizeTimer);
    statsResizeTimer = window.setTimeout(() => {
      if (!statsData) return;
      renderSiteChart(statsData.site.days || []);
      renderPlayerChart(statsData.players.days || []);
    }, 180);
  });
})();
