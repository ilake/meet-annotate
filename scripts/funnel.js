#!/usr/bin/env node
// Reads the anonymous usage events from Firebase and prints the funnel.
//
// Usage:
//   FIREBASE_DB_SECRET=xxx node scripts/funnel.js            # last 14 days
//   FIREBASE_DB_SECRET=xxx node scripts/funnel.js --days 30
//   node scripts/funnel.js --file export.json                # a JSON export of /analytics/events
//   FIREBASE_DB_SECRET=xxx node scripts/funnel.js --prune 365 # delete days older than 365 days
//
// FIREBASE_DB_SECRET: Firebase console → Project settings → Service accounts
// → Database secrets. Do not commit it.

const fs = require('fs');

const DB_URL = 'https://screen-annotations-default-rtdb.asia-southeast1.firebasedatabase.app';
const BASE = `${DB_URL}/analytics/events`;

function arg(name, fallback) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : fallback;
}

function secret() {
  const s = process.env.FIREBASE_DB_SECRET;
  if (!s) {
    console.error('Set FIREBASE_DB_SECRET, or use --file <export.json>.');
    process.exit(1);
  }
  return encodeURIComponent(s);
}

function dayString(daysAgo) {
  return new Date(Date.now() - daysAgo * 86400000).toISOString().slice(0, 10);
}

async function fetchDays(days) {
  const out = {};
  for (let i = days - 1; i >= 0; i--) {
    const day = dayString(i);
    const res = await fetch(`${BASE}/${day}.json?auth=${secret()}`);
    if (!res.ok) throw new Error(`GET ${day}: HTTP ${res.status}`);
    out[day] = (await res.json()) || {};
  }
  return out;
}

async function prune(keepDays) {
  const res = await fetch(`${BASE}.json?shallow=true&auth=${secret()}`);
  if (!res.ok) throw new Error(`GET days: HTTP ${res.status}`);
  const cutoff = dayString(keepDays);
  const old = Object.keys((await res.json()) || {}).filter((d) => d < cutoff).sort();
  for (const day of old) {
    const del = await fetch(`${BASE}/${day}.json?auth=${secret()}`, { method: 'DELETE' });
    console.log(`delete ${day}: HTTP ${del.status}`);
  }
  console.log(`Deleted ${old.length} day(s) older than ${cutoff}.`);
}

function pct(a, b) {
  return b ? `${((a / b) * 100).toFixed(1)}%` : '-';
}

function median(xs) {
  if (!xs.length) return '-';
  const s = xs.slice().sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

function report(byDay) {
  const events = [];
  Object.entries(byDay).forEach(([day, map]) => {
    Object.values(map || {}).forEach((ev) => events.push(Object.assign({ day }, ev)));
  });
  const days = Object.keys(byDay).sort();
  console.log(`Events: ${events.length}, days: ${days[0]} .. ${days[days.length - 1]}\n`);

  const of = (name) => events.filter((e) => e.e === name);
  const installs = of('install');
  const updates = of('update');

  // Session funnel: one row per sid.
  const sessions = new Map();
  const sess = (sid) => {
    if (!sessions.has(sid)) sessions.set(sid, { open: false, stroke: false, peer: false, end: null, meet: null });
    return sessions.get(sid);
  };
  events.forEach((e) => {
    if (!e.sid) return;
    const s = sess(e.sid);
    if (typeof e.meet === 'boolean') s.meet = e.meet;
    if (e.e === 'open') s.open = true;
    if (e.e === 'first_stroke') s.stroke = true;
    if (e.e === 'peer_joined') s.peer = true;
    if (e.e === 'session_end') s.end = e;
  });
  const opened = [...sessions.values()].filter((s) => s.open);

  console.log('== Installs ==');
  console.log(`new installs: ${installs.length}`);
  console.log(`updates (existing users reached): ${new Set(updates.map((e) => e.iid)).size}\n`);

  const funnel = (label, list) => {
    const drew = list.filter((s) => s.stroke);
    const peer = list.filter((s) => s.peer);
    const both = list.filter((s) => s.stroke && s.peer);
    console.log(`== Session funnel: ${label} ==`);
    console.log(`opened:              ${list.length}`);
    console.log(`drew >= 1 stroke:    ${drew.length}  (${pct(drew.length, list.length)})`);
    console.log(`another person drew: ${peer.length}  (${pct(peer.length, list.length)})`);
    console.log(`drew AND not alone:  ${both.length}  (${pct(both.length, list.length)})`);
    const ends = list.map((s) => s.end).filter(Boolean);
    console.log(`median length (s):   ${median(ends.map((e) => e.secs))}\n`);
  };
  funnel('all', opened);
  funnel('Google Meet', opened.filter((s) => s.meet === true));
  funnel('other pages', opened.filter((s) => s.meet === false));

  // Feature use: how many sessions used each tool, and total strokes per tool.
  const ends = of('session_end');
  console.log('== Features (from session_end) ==');
  const feat = {};
  ends.forEach((e) => {
    Object.keys(e).filter((k) => k.startsWith('t_') || k === 'undos' || k === 'clears').forEach((k) => {
      if (!e[k]) return;
      feat[k] = feat[k] || { sessions: 0, total: 0 };
      feat[k].sessions++;
      feat[k].total += e[k];
    });
  });
  Object.entries(feat).sort((a, b) => b[1].sessions - a[1].sessions).forEach(([k, f]) =>
    console.log(`${k.replace(/^t_/, '').padEnd(8)} used in ${pct(f.sessions, ends.length)} of sessions, ${f.total} total`));
  if (!ends.length) console.log('no session_end yet');
  console.log('');

  const firstSecs = of('first_stroke').map((e) => e.secs);
  console.log(`median seconds from ON to first stroke: ${median(firstSecs)}\n`);

  // Users: an install ID that opened annotation.
  const daysByUser = new Map();
  of('open').forEach((e) => {
    if (!daysByUser.has(e.iid)) daysByUser.set(e.iid, new Set());
    daysByUser.get(e.iid).add(e.day);
  });
  const users = [...daysByUser.values()];
  const returned = users.filter((d) => d.size >= 2);
  console.log('== Users ==');
  console.log(`users who opened: ${users.length}`);
  console.log(`used on 2+ different days: ${returned.length}  (${pct(returned.length, users.length)})`);
  const installIds = new Set(installs.map((e) => e.iid));
  const installedOpened = [...daysByUser.keys()].filter((id) => installIds.has(id));
  console.log(`new installs that ever opened: ${installedOpened.length} / ${installIds.size}  (${pct(installedOpened.length, installIds.size)})\n`);

  console.log('== Rating prompt ==');
  const shown = of('rate_prompt_shown').length;
  const clicked = of('rate_prompt_clicked').length;
  const dismissed = of('rate_prompt_dismissed').length;
  console.log(`shown: ${shown}, clicked "Rate": ${clicked} (${pct(clicked, shown)}), "No thanks": ${dismissed} (${pct(dismissed, shown)})\n`);

  console.log('== Errors ==');
  const errs = {};
  of('error').forEach((e) => { errs[e.where] = (errs[e.where] || 0) + 1; });
  Object.entries(errs).sort((a, b) => b[1] - a[1]).forEach(([k, n]) => console.log(`${k}: ${n}`));
  if (!Object.keys(errs).length) console.log('none');
}

(async () => {
  const pruneDays = arg('--prune');
  if (pruneDays) return prune(Number(pruneDays));
  const file = arg('--file');
  const byDay = file ? JSON.parse(fs.readFileSync(file, 'utf8')) : await fetchDays(Number(arg('--days', 14)));
  report(byDay);
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
