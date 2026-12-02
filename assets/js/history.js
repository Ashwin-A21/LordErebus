/* Lord Erebus — all-time reward history */
(function () {
  'use strict';
  const { esc, money } = window.LE;
  const $ = id => document.getElementById(id);
  const list = $('hList'), search = $('hSearch'), filters = $('hFilters');

  let filter = 'all', page = 1, seq = 0, lastBody = '';

  const myUid = () => { try { return localStorage.getItem('le_uid') || ''; } catch (e) { return ''; } };
  const num = n => Number(n || 0).toLocaleString('en-IN');
  const plural = (n, word) => num(n) + ' ' + word + (n === 1 ? '' : 's');
  const day = sec => new Date(sec * 1000).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

  /** {"₹": 1500} → "₹1,500". Currencies are never added together. */
  function earned(map) {
    const parts = Object.entries(map).map(([cur, n]) => money(n, cur));
    return parts.length ? parts.join(' + ') : '';
  }
  const total = p => earned(p.earned) || (p.wins ? '🏆' : '—');

  async function load({ quiet = false } = {}) {
    const mine = ++seq;
    const params = new URLSearchParams({ action: 'history', filter, page, q: search.value.trim() });
    if (myUid()) params.set('uid', myUid());
    if (!quiet) list.classList.add('busy');
    try {
      const res = await fetch('/api/public?' + params, { cache: 'no-store' });
      const text = await res.text();
      const data = JSON.parse(text);
      if (!data.ok) throw new Error(data.error);
      if (mine !== seq) return;
      // Unchanged data is left alone so opened timelines don't flicker or close.
      if (text !== lastBody) { lastBody = text; render(data); }
    } catch (e) {
      if (mine !== seq || quiet) return;
      lastBody = '';
      list.innerHTML = '<li class="empty">Couldn’t load the history. <button class="btn sm" type="button" data-retry>Try again</button></li>';
      $('hCount').textContent = ''; $('hPrev').hidden = $('hNext').hidden = true;
    } finally {
      if (mine === seq) list.classList.remove('busy');
    }
  }

  function render(d) {
    page = d.page;
    const t = d.totals;
    $('hPaid').textContent = earned(t.paid) || '—';
    $('hGames').textContent = num(t.giveaways);
    $('hPlayers').textContent = num(t.players);
    $('hRewards').textContent = num(t.rewards);
    filters.querySelectorAll('button').forEach(b => { b.querySelector('i').textContent = num(d.counts[b.dataset.filter]); });

    $('hPodium').hidden = !d.top.length;
    $('hPodium').innerHTML = d.top.map((p, i) => `
      <li class="p${i + 1}">
        <span class="rank r${i + 1}">#${i + 1}</span>
        <span class="who"><b>${esc(p.name)}${p.you ? ' (you)' : ''}</b><small class="mono">UID ${esc(p.uid)}</small><small>${plural(p.wins, 'win')} · ${plural(p.joined, 'giveaway')}</small></span>
        <span class="amt">${esc(total(p))}</span>
      </li>`).join('');

    const me = d.me;
    $('hMe').hidden = !me;
    if (me) {
      $('hMe').innerHTML = `<span><span class="eyebrow">Your record</span><br><b>${esc(me.name)}</b> <span class="mono faint">UID ${esc(me.uid)}</span></span>
        <span class="spacer"></span>
        <span class="muted">${plural(me.joined, 'giveaway')} · ${plural(me.wins, 'win')} · #${num(me.position)} overall</span>
        <b class="big">${esc(total(me))}</b>`;
    }

    const open = new Set([...list.querySelectorAll('details[open]')].map(el => el.dataset.key));
    list.innerHTML = d.players.length ? d.players.map(p => row(p, open)).join('') : `<li class="empty">${emptyText(t)}</li>`;

    $('hCount').textContent = d.found ? plural(d.found, 'player') + (d.pages > 1 ? ` · page ${d.page} of ${d.pages}` : '') : '';
    $('hPrev').hidden = $('hNext').hidden = d.pages < 2;
    $('hPrev').disabled = d.page <= 1;
    $('hNext').disabled = d.page >= d.pages;
  }

  function emptyText(t) {
    if (!t.players) return 'No finished giveaways yet. Results appear here after the first draw.';
    if (search.value.trim()) return 'No player found. Try part of a name, or the complete UID.';
    return 'No players in this group yet.';
  }

  function row(p, open) {
    const key = p.position + ':' + p.uid;
    const tags = [
      p.you ? '<span class="badge green">YOU</span>' : '',
      p.wins > 1 ? `<span class="badge gold">★ ${p.wins}× WINNER</span>` : '',
      p.comeback ? '<span class="badge violet">COMEBACK</span>' : '',
      !p.wins ? '<span class="badge">YET TO WIN</span>' : '',
    ].join('');
    return `<li><details data-key="${esc(key)}" class="${p.you ? 'you' : ''}"${open.has(key) ? ' open' : ''}>
      <summary class="hrow">
        <span class="rank ${p.wins && p.position <= 3 ? 'r' + p.position : ''}">${p.position}</span>
        <span class="who"><b>${esc(p.name)}</b><small class="mono">UID ${esc(p.uid)}</small>${tags ? `<span class="htags">${tags}</span>` : ''}</span>
        <span class="htotal ${p.wins ? '' : 'none'}"><b>${esc(total(p))}</b><small>${p.wins} won · ${p.joined} joined</small></span>
      </summary>
      <ul class="htimeline">${p.games.map(g => `
        <li class="${g.rank ? 'won' : ''}">
          <span class="what"><b>${esc(g.title)}</b><small>Giveaway #${g.id} · ${esc(day(g.drawn_at))}${g.rank ? ' · Winner #' + g.rank : ''}</small></span>
          <span class="res">${g.rank ? esc(g.prize > 0 ? '+' + money(g.prize, g.currency) : '🏆') : 'Participated'}</span>
        </li>`).join('')}
      </ul>
    </details></li>`;
  }

  const restart = () => { page = 1; load(); };

  filters.addEventListener('click', e => {
    const b = e.target.closest('button[data-filter]');
    if (!b) return;
    filter = b.dataset.filter;
    filters.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    restart();
  });
  let typing;
  search.addEventListener('input', () => { clearTimeout(typing); typing = setTimeout(restart, 300); });
  list.addEventListener('click', e => { if (e.target.closest('[data-retry]')) load(); });
  const turn = step => { page += step; load().then(() => $('history').querySelector('.hboard').scrollIntoView({ block: 'start' })); };
  $('hPrev').addEventListener('click', () => turn(-1));
  $('hNext').addEventListener('click', () => turn(1));

  // The page grows once data arrives: let the gallery's scroll effects re-measure.
  let height = 0;
  if (window.ResizeObserver) {
    let settle;
    new ResizeObserver(([e]) => {
      const h = Math.round(e.contentRect.height);
      if (h === height) return;
      height = h; clearTimeout(settle);
      settle = setTimeout(() => window.ScrollTrigger && window.ScrollTrigger.refresh(), 250);
    }).observe($('history'));
  }

  // Keeps results fresh after a live draw, without polling hidden tabs.
  setInterval(() => { if (!document.hidden) load({ quiet: true }); }, 30000);
  load();
})();
