#!/usr/bin/env node
const DEFAULT_URL = 'http://20.207.122.201/evaluation-service/notifications';

function parseArgs() {
  const args = process.argv.slice(2);
  const out = {};
  for (const a of args) {
    const m = a.match(/^--([^=]+)=?(.*)$/);
    if (m) out[m[1]] = m[2] || true;
  }
  return out;
}

function normalizeItem(item) {
  return {
    id: item.ID || item.id || item.notificationId || item.id || null,
    type: (item.Type || item.type || '').toString(),
    message: item.Message || item.message || item.title || '',
    timestamp: item.Timestamp || item.timestamp || item.createdAt || null,
  };
}

function parseTimestamp(ts) {
  if (!ts) return null;
  const s = ts.toString().trim().replace(' ', 'T');
  const d = new Date(s);
  if (isNaN(d)) return new Date(ts);
  return d;
}

function typeWeight(type) {
  const t = type.toLowerCase();
  if (t.includes('placement')) return 3;
  if (t.includes('result')) return 2;
  if (t.includes('event')) return 1;
  return 0;
}

async function fetchNotifications(url, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`Fetch failed: ${res.status} ${res.statusText}`);
  const body = await res.json();
  return body.notifications || body.data?.notifications || body || [];
}

function scoreFor(item) {
  const norm = normalizeItem(item);
  const d = parseTimestamp(norm.timestamp);
  const ageHours = d ? (Date.now() - d.getTime()) / 3600000 : Number.MAX_SAFE_INTEGER;
  const typeW = typeWeight(norm.type);
  const recencyBonus = Math.max(0, 168 - Math.min(168, ageHours)); // 168 hours = 7 days
  return { id: norm.id, type: norm.type, message: norm.message, timestamp: norm.timestamp, score: typeW * 1000 + recencyBonus };
}

function topN(items, n) {
  const scored = items.map(scoreFor);
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, n);
}

async function main() {
  const args = parseArgs();
  const url = args.url || DEFAULT_URL;
  const limit = parseInt(args.limit || args.l || '10', 10);
  const token = args.token || process.env.API_TOKEN || null;

  try {
    const notifications = await fetchNotifications(url, token);
    if (!Array.isArray(notifications)) {
      console.error('Unexpected API response, expected an array of notifications.');
      process.exit(1);
    }
    const top = topN(notifications, limit);
    console.log(`Top ${limit} priority notifications:`);
    for (const t of top) {
      console.log(`- [${t.type}] ${t.message} (id=${t.id}) score=${t.score.toFixed(2)} ts=${t.timestamp}`);
    }
    console.log('\nJSON output:');
    console.log(JSON.stringify(top, null, 2));
  } catch (err) {
    console.error('Error:', err.message || err);
    process.exit(2);
  }
}

if (typeof fetch === 'undefined') {
  console.error('`fetch` is not available in this Node runtime. Use Node 18+ or install a fetch polyfill.');
  process.exit(1);
}

main();
