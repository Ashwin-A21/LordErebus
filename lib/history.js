'use strict';
/**
 * All-time history across finished (drawn) giveaways. Read only.
 * A player is one Free Fire game UID. Emails and IPs are never selected.
 */
const { q } = require('./db');
const { maskUid } = require('./giveaway');

const PAGE_SIZE = 20;
const CACHE_MS = 30000;

/** Valid entries of drawn giveaways, oldest giveaway first. Disqualified entries never count. */
const SQL = `SELECT e.game_uid, e.game_name, e.win_rank, e.prize,
                    g.id AS gid, g.title, g.currency, g.drawn_at
             FROM le_entries e
             JOIN le_giveaways g ON g.id = e.giveaway_id
             WHERE g.status = 'drawn' AND (e.disqualified = 0 OR e.win_rank IS NOT NULL)
             ORDER BY g.drawn_at, g.id, e.id`;

const addMoney = (map, cur, n) => { if (n > 0) map[cur] = (map[cur] || 0) + n; };
const sumOf = map => Object.values(map).reduce((a, b) => a + b, 0);

/** Pure: rows (in SQL order) → players ranked by earnings, plus site-wide totals. */
function aggregate(rows) {
  const players = new Map(), giveaways = new Set(), paid = {};
  for (const r of rows) {
    const uid = String(r.game_uid);
    let p = players.get(uid);
    if (!p) {
      p = { uid, name: '', joined: 0, wins: 0, earned: {}, comeback: false, games: [] };
      players.set(uid, p);
    }
    const won = r.win_rank !== null;
    const prize = won ? Number(r.prize || 0) : 0;
    if (won && p.joined > p.wins) p.comeback = true; // lost at least once before this win
    p.name = r.game_name; // latest name wins
    p.joined++;
    if (won) { p.wins++; addMoney(p.earned, r.currency, prize); addMoney(paid, r.currency, prize); }
    p.games.push({ id: Number(r.gid), title: r.title, drawn_at: Number(r.drawn_at), rank: won ? Number(r.win_rank) : null, prize, currency: r.currency });
    giveaways.add(Number(r.gid));
  }

  const list = [...players.values()].sort((a, b) =>
    sumOf(b.earned) - sumOf(a.earned) || b.wins - a.wins || b.joined - a.joined || a.name.localeCompare(b.name));
  let wins = 0;
  list.forEach((p, i) => { p.position = i + 1; p.games.reverse(); wins += p.wins; }); // newest first

  return {
    players: list,
    totals: {
      giveaways: giveaways.size,
      players: list.length,
      winners: list.filter(p => p.wins > 0).length,
      rewards: wins,
      paid,
    },
    counts: {
      all: list.length,
      winners: list.filter(FILTERS.winners).length,
      multi: list.filter(FILTERS.multi).length,
      comeback: list.filter(FILTERS.comeback).length,
      waiting: list.filter(FILTERS.waiting).length,
    },
  };
}

const FILTERS = {
  all: () => true,
  winners: p => p.wins > 0,
  multi: p => p.wins > 1,
  comeback: p => p.comeback,
  waiting: p => p.wins === 0,
};

/** What a visitor may see: the UID is partly hidden, as in the winners list. */
function publicPlayer(p, myUid) {
  return {
    position: p.position, name: p.name, uid: maskUid(p.uid), joined: p.joined, wins: p.wins,
    earned: p.earned, comeback: p.comeback, you: !!myUid && p.uid === myUid, games: p.games,
  };
}

/**
 * One page of the board. Search matches part of a name, or a complete UID only:
 * partial UID matching would let anyone work out the hidden digits.
 */
function view(data, { filter = 'all', search = '', page = 1, uid = '' } = {}) {
  const keep = Object.prototype.hasOwnProperty.call(FILTERS, filter) ? FILTERS[filter] : FILTERS.all;
  const term = String(search).trim().slice(0, 40).toLowerCase();
  const myUid = String(uid).replace(/\D/g, '');
  const found = data.players.filter(p => keep(p) && (!term || p.uid === term || p.name.toLowerCase().includes(term)));
  const pages = Math.max(1, Math.ceil(found.length / PAGE_SIZE));
  const n = Math.min(pages, Math.max(1, Math.floor(Number(page)) || 1));
  const me = myUid ? data.players.find(p => p.uid === myUid) : null;
  return {
    totals: data.totals,
    counts: data.counts,
    top: data.players.filter(p => p.wins > 0).slice(0, 3).map(p => publicPlayer(p, myUid)),
    players: found.slice((n - 1) * PAGE_SIZE, n * PAGE_SIZE).map(p => publicPlayer(p, myUid)),
    me: me ? publicPlayer(me, myUid) : null,
    found: found.length, page: n, pages,
  };
}

/** Cached per warm instance for 30s. A new `stamp` (draw or new giveaway) refreshes it at once. */
async function load(stamp) {
  const c = global.__leHistory;
  if (c && c.stamp === stamp && Date.now() - c.at < CACHE_MS) return c.data;
  const data = aggregate(await q(SQL));
  global.__leHistory = { stamp, at: Date.now(), data };
  return data;
}

module.exports = { aggregate, view, load, PAGE_SIZE };
