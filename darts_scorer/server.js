// Darts scorer relay: serves index.html and links phones in the same room over WebSocket.
// No dependencies. Run: node server.js   (PORT env var, default 8443)
// If cert.pem and key.pem sit next to this file it serves https/wss, otherwise plain http/ws.
'use strict';
const http = require('http'), https = require('https'), fs = require('fs'), path = require('path'), crypto = require('crypto');

const DIR = __dirname;
const CERT_DIR = process.env.CERT_DIR || DIR;
const CERT = path.join(CERT_DIR, 'cert.pem'), KEY = path.join(CERT_DIR, 'key.pem');
const useTls = fs.existsSync(CERT) && fs.existsSync(KEY);
// https port (when a certificate exists) and an optional plain http port, e.g. for a Cloudflare tunnel
const HTTPS_PORT = +(process.env.HTTPS_PORT || process.env.PORT) || 8443;
const HTTP_PORT = +process.env.HTTP_PORT || (useTls ? 0 : HTTPS_PORT);
const MAX_MSG = 512 * 1024;
const DATA_DIR = process.env.DATA_DIR || DIR;
const DATA_FILE = path.join(DATA_DIR, 'darts-data.json');

// ---------- saved players and games ----------
let db = { players: [], games: [] };
function loadDb(file) { const d = JSON.parse(fs.readFileSync(file, 'utf8')); if (!d || !Array.isArray(d.players) || !Array.isArray(d.games)) throw new Error('bad shape'); return d; }
if (fs.existsSync(DATA_FILE)) {
  try { db = loadDb(DATA_FILE); }
  catch (e) {
    // Never overwrite a file we could not read: keep it aside, then fall back to the last good copy.
    const aside = DATA_FILE + '.unreadable-' + Date.now();
    try { fs.renameSync(DATA_FILE, aside); } catch {}
    console.error(`Could not read ${DATA_FILE} (${e.message}); kept it as ${aside}`);
    try { db = loadDb(DATA_FILE + '.bak'); console.error('Restored players and games from darts-data.json.bak'); } catch { db = { players: [], games: [] }; }
  }
}
// Write to a temp file, keep the previous file as .bak, then rename: a crash or power cut mid-write never leaves a half-written file.
function saveDb() {
  const tmp = DATA_FILE + '.tmp';
  const fd = fs.openSync(tmp, 'w');
  try { fs.writeSync(fd, JSON.stringify(db)); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  if (fs.existsSync(DATA_FILE)) { try { fs.copyFileSync(DATA_FILE, DATA_FILE + '.bak'); } catch {} }
  fs.renameSync(tmp, DATA_FILE);
}
const APP_VERSION = String(process.env.APP_VERSION || 'dev').replace(/[^0-9A-Za-z._-]/g, '').slice(0, 20) || 'dev';
// ---------- family PIN (optional): without it the server gives out no players, games, photos or pictures, and no phone can join a room ----------
const PIN = String(process.env.DARTS_PIN || '').trim();
if (PIN && PIN.length < 6) console.error('The PIN is short. Use 6 digits or more.');
let secret = null;
if (PIN) {
  const f = path.join(DATA_DIR, 'darts-secret');
  try { secret = fs.readFileSync(f); } catch {}
  if (!secret || secret.length !== 32) { secret = crypto.randomBytes(32); try { fs.writeFileSync(f, secret, { mode: 0o600 }); } catch (e) { console.error('Could not keep the sign-in key:', e.message); } }
}
const sign = v => crypto.createHmac('sha256', secret).update('pin:' + v).digest('hex');
const TOKEN = PIN ? sign(PIN) : ''; // changing the PIN signs every device out
const same = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y); };
function allowed(req) {
  if (!PIN) return true;
  const m = /(?:^|;\s*)darts=([0-9a-f]{64})(?:;|$)/.exec(req.headers.cookie || '');
  return !!m && same(m[1], TOKEN);
}
// Wrong guesses are counted for everyone together, because behind the tunnel all visitors look alike. Devices already signed in are not affected.
const TRIES = 10, TRY_TIME = 15 * 60 * 1000;
let wrong = [];
function enterPin(req, res, out) {
  if (req.method !== 'POST') { req.resume(); return out(405, { error: 'not allowed' }); }
  if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) { req.resume(); return out(415, { error: 'send JSON' }); }
  let text = '', tooBig = false;
  req.on('data', c => { if (tooBig) return; text += c; if (text.length > 500) { tooBig = true; out(413, { error: 'too large' }); req.destroy(); } });
  req.on('error', () => {});
  req.on('end', () => {
    if (tooBig) return;
    if (!PIN) return out(200, { ok: true });
    let pin; try { pin = String(JSON.parse(text).pin ?? '').trim(); } catch { return out(400, { error: 'bad request' }); }
    wrong = wrong.filter(t => t > Date.now() - TRY_TIME);
    if (wrong.length >= TRIES) return out(429, { error: 'too many tries' });
    if (!same(sign(pin), TOKEN)) { wrong.push(Date.now()); return out(403, { error: 'wrong PIN' }); }
    const safe = req.socket.encrypted || /^https\b/i.test(req.headers['x-forwarded-proto'] || '');
    res.setHeader('Set-Cookie', `darts=${TOKEN}; Path=/; Max-Age=34560000; HttpOnly; SameSite=Strict${safe ? '; Secure' : ''}`);
    out(200, { ok: true });
  });
}
const MAX_PLAYERS = 2000, MAX_GAMES = 100000, MAX_BODY = 10 * 1024 * 1024;
const ID = /^[A-Za-z0-9_-]{4,40}$/;
const str = (v, n) => String(v ?? '').slice(0, n);
function cleanPlayer(p) {
  if (!p || !ID.test(p.id) || !str(p.name, 40).trim()) return null;
  return { id: p.id, name: str(p.name, 40).trim(), created: str(p.created, 30), hidden: !!p.hidden, upd: +p.upd || 0, color: /^#[0-9a-fA-F]{6}$/.test(p.color) ? p.color : '', avatar: typeof p.avatar === 'string' && /^[^\x00-\x7f]{1,8}$/.test(p.avatar) ? p.avatar : '', photo: typeof p.photo === 'string' && p.photo.length < 30000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(p.photo) ? p.photo : '', merged: p.merged && ID.test(p.merged) ? p.merged : '' };
}
const NUMS = ['pts', 'darts', 'f9p', 'f9d', 'datt', 'dhit', 'hco', 'best', 't100', 't140', 't180', 'lw'];
function cleanGame(g) {
  if (!g || !ID.test(g.id) || !Array.isArray(g.players) || !g.players.length || g.players.length > 8) return null;
  return {
    id: g.id, date: str(g.date, 30), mode: str(g.mode, 20), title: str(g.title, 120), done: !!g.done, deleted: !!g.deleted, upd: +g.upd || 0,
    turns: Array.isArray(g.turns) ? g.turns.slice(0, 800).map(t => ({ p: Math.max(0, Math.min(7, (t && t.p) | 0)), d: Array.isArray(t && t.d) ? t.d.slice(0, 3).map(x => str(x, 12)) : [], t: Math.max(-999, Math.min(999, (t && t.t) | 0)), r: t && Number.isFinite(+t.r) && t.r !== null ? Math.max(-1, Math.min(99999, +t.r)) : null, b: !!(t && t.b), l: Math.max(0, Math.min(999, (t && t.l) | 0)) })) : [],
    players: g.players.map(p => {
      const o = { pid: p && ID.test(p.pid) ? p.pid : null, name: str(p && p.name, 40), won: !!(p && p.won), bot: Math.round(Math.max(0, Math.min(12, +(p && p.bot) || 0)) * 10) / 10 };
      if (p && ID.test(p.form)) o.form = p.form; // the player whose recent form this computer opponent copied
      if (p && (p.team === 0 || p.team === 1)) o.team = p.team;
      if (p && Array.isArray(p.pos)) o.pos = p.pos.slice(0, 600).filter(q => Array.isArray(q) && Math.abs(q[0]) < 300 && Math.abs(q[1]) < 300).map(q => [Math.round(q[0]), Math.round(q[1])]);
      for (const k of NUMS) if (p && Number.isFinite(+p[k])) o[k] = Math.max(0, Math.min(1e7, +p[k]));
      return o;
    })
  };
}
// Merge what a phone sends (new or changed players, new games) and return everything.
function sync(body) {
  let changed = false;
  for (const raw of (body && body.players) || []) {
    const p = cleanPlayer(raw); if (!p) continue;
    const i = db.players.findIndex(q => q.id === p.id);
    if (i < 0) { if (db.players.length >= MAX_PLAYERS) continue; db.players.push(p); changed = true; }
    else if (p.upd > (db.players[i].upd || 0)) { db.players[i] = p; changed = true; }
  }
  const have = new Set(db.games.map(g => g.id));
  for (const raw of (body && body.games) || []) {
    const g = cleanGame(raw); if (!g) continue;
    if (!have.has(g.id)) { if (db.games.length >= MAX_GAMES) continue; db.games.push(g); have.add(g.id); changed = true; continue; }
    const i = db.games.findIndex(q => q.id === g.id);
    if (g.upd > (db.games[i].upd || 0)) { db.games[i] = g; changed = true; }
  }
  if (changed) saveDb();
  return db;
}
// ---------- pictures of darts: only the newest few are kept ----------
const PIC_DIR = path.join(DATA_DIR, 'pics'), MAX_PICS = +process.env.MAX_PICS || 300, PIC_AGE = 2 * 24 * 3600 * 1000, MAX_PIC = 400 * 1024;
const PIC_PATH = /^\/api\/pic\/([A-Za-z0-9_-]{8,40})$/;
let pics = []; // [name, time saved], oldest first
try { pics = fs.readdirSync(PIC_DIR).filter(f => /^[A-Za-z0-9_-]{8,40}\.jpg$/.test(f)).map(f => [f, fs.statSync(path.join(PIC_DIR, f)).mtimeMs]).sort((a, b) => a[1] - b[1]); } catch {}
function prunePics() {
  while (pics.length && (pics.length > MAX_PICS || pics[0][1] < Date.now() - PIC_AGE)) { const [f] = pics.shift(); try { fs.unlinkSync(path.join(PIC_DIR, f)); } catch {} }
}
prunePics(); setInterval(prunePics, 3600 * 1000);
function pic(req, res, id, out) {
  const name = id + '.jpg', file = path.join(PIC_DIR, name);
  if (req.method === 'GET') {
    return fs.readFile(file, (err, buf) => {
      if (err) return out(404, { error: 'not found' });
      res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex' }); res.end(buf);
    });
  }
  if (req.method !== 'POST') { req.resume(); return out(405, { error: 'not allowed' }); }
  if (!/^image\/jpeg\b/i.test(req.headers['content-type'] || '')) { req.resume(); return out(415, { error: 'send a JPEG' }); }
  const parts = []; let size = 0, tooBig = false;
  req.on('data', c => { if (tooBig) return; size += c.length; if (size > MAX_PIC) { tooBig = true; out(413, { error: 'too large' }); req.destroy(); return; } parts.push(c); });
  req.on('error', () => {});
  req.on('end', () => {
    if (tooBig) return;
    const buf = Buffer.concat(parts);
    if (buf.length < 100 || buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) return out(400, { error: 'not a JPEG' });
    if (pics.some(q => q[0] === name)) return out(200, { ok: true }); // sent twice: keep the first
    try { fs.mkdirSync(PIC_DIR, { recursive: true }); fs.writeFileSync(file, buf); pics.push([name, Date.now()]); prunePics(); out(200, { ok: true }); }
    catch (e) { console.error('Saving a picture failed:', e.message); out(500, { error: 'could not save' }); }
  });
}
// ---------- games with someone elsewhere: an invite opens one game and nothing else ----------
// id goes in the invite link; host is only known to the device that made it. No PIN is needed to join, but making an invite needs it.
const MATCH_FILE = path.join(DATA_DIR, 'darts-invites.json'), MATCH_TIME = 24 * 3600 * 1000, MAX_MATCHES = 20, MATCH_PICS = 300;
let matches = new Map(); // id -> { id, host, exp, pics }
try { for (const m of JSON.parse(fs.readFileSync(MATCH_FILE, 'utf8'))) if (m && m.id && m.host && m.exp > Date.now()) matches.set(m.id, { ...m, pics: Array.isArray(m.pics) ? m.pics : [] }); } catch {}
function saveMatches() { try { fs.writeFileSync(MATCH_FILE + '.tmp', JSON.stringify([...matches.values()]), { mode: 0o600 }); fs.renameSync(MATCH_FILE + '.tmp', MATCH_FILE); } catch (e) { console.error('Could not keep the invites:', e.message); } }
function getMatch(id) { const m = matches.get(String(id || '')); if (m && m.exp < Date.now()) { endMatch(m); return null; } return m || null; }
function endMatch(m) { matches.delete(m.id); saveMatches(); for (const c of rooms.get('match:' + m.id) || []) c.sock.end(frame('', 8)); }
setInterval(() => { for (const m of matches.values()) getMatch(m.id); }, 3600 * 1000);
function matchApi(req, res, p, out) {
  if (req.method !== 'POST') { req.resume(); return out(405, { error: 'not allowed' }); }
  if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) { req.resume(); return out(415, { error: 'send JSON' }); }
  let text = '', tooBig = false;
  req.on('data', c => { if (tooBig) return; text += c; if (text.length > 500) { tooBig = true; out(413, { error: 'too large' }); req.destroy(); } });
  req.on('error', () => {});
  req.on('end', () => {
    if (tooBig) return;
    let b; try { b = JSON.parse(text || '{}') || {}; } catch { return out(400, { error: 'bad request' }); }
    if (p === '/api/match/check') return out(getMatch(b.id) ? 200 : 404, { ok: !!getMatch(b.id) });
    if (!allowed(req)) return out(401, { error: 'PIN needed' });
    if (p === '/api/match/end') { const m = getMatch(b.id); if (!m || !same(String(b.host || ''), m.host)) return out(404, { error: 'not found' }); endMatch(m); return out(200, { ok: true }); }
    while (matches.size >= MAX_MATCHES) endMatch([...matches.values()].sort((x, y) => x.exp - y.exp)[0]);
    const m = { id: crypto.randomBytes(18).toString('base64url'), host: crypto.randomBytes(18).toString('base64url'), exp: Date.now() + MATCH_TIME, pics: [] };
    matches.set(m.id, m); saveMatches(); out(200, { id: m.id, host: m.host });
  });
}
function api(req, res, p) {
  const out = (code, obj) => { if (res.headersSent) return; res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(JSON.stringify(obj)); };
  if (p === '/api/version' && req.method === 'GET') return out(200, { version: APP_VERSION, pin: !!PIN, ok: allowed(req) });
  if (p === '/api/pin') return enterPin(req, res, out);
  if (/^\/api\/match(\/check|\/end)?$/.test(p)) return matchApi(req, res, p, out);
  const pm = PIC_PATH.exec(p);
  if (pm) { // someone playing by invite can send pictures to their own game, and see that game's pictures only
    const m = getMatch(new URL(req.url, 'http://x').searchParams.get('m')), post = req.method === 'POST';
    if (allowed(req) || (m && (post ? m.pics.length < MATCH_PICS : m.pics.includes(pm[1])))) {
      if (m && post && !m.pics.includes(pm[1]) && !pics.some(q => q[0] === pm[1] + '.jpg')) { m.pics.push(pm[1]); if (m.pics.length > MATCH_PICS) m.pics.shift(); saveMatches(); }
      return pic(req, res, pm[1], out);
    }
  }
  if (!allowed(req)) { req.resume(); return out(401, { error: 'PIN needed' }); } // everything below here is private
  if (p === '/api/data' && req.method === 'GET') return out(200, db);
  if (p === '/api/sync' && req.method === 'POST') {
    // Only JSON: a web page on another site cannot send this without the browser asking first, and we never say yes.
    if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) { req.resume(); return out(415, { error: 'send JSON' }); }
    const parts = []; let size = 0, tooBig = false;
    req.on('data', c => { if (tooBig) return; size += c.length; if (size > MAX_BODY) { tooBig = true; out(413, { error: 'too large' }); req.destroy(); return; } parts.push(c); });
    req.on('error', () => {});
    req.on('end', () => {
      if (tooBig) return;
      let body;
      // Join the raw bytes before decoding, so a name like "José" split across two network packets stays intact.
      try { body = JSON.parse(Buffer.concat(parts).toString('utf8') || '{}'); } catch { return out(400, { error: 'bad request' }); }
      try { out(200, sync(body)); } catch (e) { console.error('Saving failed:', e.message); out(500, { error: 'could not save' }); }
    });
    return;
  }
  out(404, { error: 'not found' });
}

const WEB = { '/manifest.webmanifest': 'application/manifest+json', '/sw.js': 'text/javascript; charset=utf-8', '/icon-192.png': 'image/png', '/icon-512.png': 'image/png', '/icon-maskable.png': 'image/png' };
const rooms = new Map(); // room -> Set of clients

function page(req, res) {
  const p = new URL(req.url, 'http://x').pathname;
  if (p.startsWith('/api/')) return api(req, res, p);
  if (p === '/darts.crt' && useTls) { // public certificate, so phones can be told to trust it
    res.writeHead(200, { 'Content-Type': 'application/x-x509-ca-cert', 'Content-Disposition': 'attachment; filename="darts.crt"' });
    return res.end(fs.readFileSync(CERT));
  }
  const file = Object.hasOwn(WEB, p) && WEB[p];
  if (file) { // what a phone needs to put the app on its home screen
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { Allow: 'GET, HEAD' }); return res.end(); }
    return fs.readFile(path.join(DIR, 'web', p.slice(1)), (err, buf) => {
      if (err) { res.writeHead(404); return res.end('Not found'); }
      res.writeHead(200, { 'Content-Type': file, 'Cache-Control': p === '/sw.js' ? 'no-store' : 'max-age=86400', 'X-Content-Type-Options': 'nosniff' });
      res.end(req.method === 'HEAD' ? undefined : buf);
    });
  }
  // Only the page itself and the files listed in WEB are served, so no path can reach any other file.
  if (p !== '/' && p !== '/index.html') { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { Allow: 'GET, HEAD' }); return res.end(); }
  fs.readFile(path.join(DIR, 'index.html'), (err, buf) => {
    if (err) { res.writeHead(500); return res.end('index.html missing'); }
    // Stamp the version into the page, and tell browsers and Cloudflare never to keep an old copy.
    const html = buf.toString('utf8').replace(/__APP_VERSION__/g, APP_VERSION);
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store, max-age=0', 'CDN-Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' });
    res.end(req.method === 'HEAD' ? undefined : html);
  });
}

const servers = [];
if (useTls) servers.push([https.createServer({ cert: fs.readFileSync(CERT), key: fs.readFileSync(KEY) }, page), HTTPS_PORT, 'https']);
if (HTTP_PORT) servers.push([http.createServer(page), HTTP_PORT, 'http']);

function frame(text, opcode = 1) {
  const data = Buffer.from(text);
  const len = data.length;
  let head;
  if (len < 126) head = Buffer.from([0x80 | opcode, len]);
  else if (len < 65536) { head = Buffer.alloc(4); head[0] = 0x80 | opcode; head[1] = 126; head.writeUInt16BE(len, 2); }
  else { head = Buffer.alloc(10); head[0] = 0x80 | opcode; head[1] = 127; head.writeBigUInt64BE(BigInt(len), 2); }
  return Buffer.concat([head, data]);
}
function send(c, text) { if (!c.sock.destroyed && c.sock.writable) c.sock.write(frame(text)); }
function peers(room) {
  const set = rooms.get(room); if (!set) return;
  if (room.startsWith('match:')) { const host = [...set].some(c => c.role === 'host'); for (const c of set) send(c, JSON.stringify({ type: 'peers', host })); return; }
  const count = r => [...set].filter(c => c.role === r).length;
  const msg = JSON.stringify({ type: 'peers', n: set.size, board: count('board'), cam: count('cam') });
  for (const c of set) send(c, msg);
}
function leave(c) {
  const set = rooms.get(c.room);
  if (!set || !set.delete(c)) return;
  if (!set.size) rooms.delete(c.room); else peers(c.room);
}

function upgrade(req, sock) {
  const u = new URL(req.url, 'http://x');
  const key = req.headers['sec-websocket-key'];
  if (u.pathname !== '/ws' || !key) { sock.destroy(); return; }
  const mid = u.searchParams.get('match'), match = mid && getMatch(mid), hosting = u.searchParams.get('host');
  const okMatch = match && (hosting ? same(hosting, match.host) : (rooms.get('match:' + match.id)?.size || 0) < 12);
  if (mid ? !okMatch : !allowed(req)) { sock.on('error', () => {}); sock.end('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\nContent-Length: 0\r\n\r\n'); return; }
  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
  sock.setNoDelay(true);
  const room = match ? 'match:' + match.id : (u.searchParams.get('room') || 'HOME').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12) || 'HOME';
  const role = match ? (hosting ? 'host' : 'guest') : u.searchParams.get('role') === 'cam' ? 'cam' : 'board';
  if (role === 'host') { match.exp = Date.now() + MATCH_TIME; saveMatches(); for (const o of rooms.get(room) || []) if (o.role === 'host') { o.sock.destroy(); leave(o); } }
  const c = { sock, room, role, buf: Buffer.alloc(0), alive: true, n: 0, since: 0 };
  if (!rooms.has(room)) rooms.set(room, new Set());
  rooms.get(room).add(c);
  peers(room);

  sock.on('data', chunk => { try { onData(chunk); } catch (e) { console.error('WebSocket error:', e.message); sock.destroy(); } });
  function onData(chunk) {
    c.buf = Buffer.concat([c.buf, chunk]);
    while (c.buf.length >= 2) {
      const b0 = c.buf[0], b1 = c.buf[1], op = b0 & 15, masked = b1 & 128;
      let len = b1 & 127, off = 2;
      if (len === 126) { if (c.buf.length < 4) return; len = c.buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (c.buf.length < 10) return; len = Number(c.buf.readBigUInt64BE(2)); off = 10; }
      if (len > (role === 'guest' ? 16 * 1024 : MAX_MSG) || !masked) { sock.destroy(); return; } // browsers always mask; anything else is not a phone
      const need = off + (masked ? 4 : 0) + len;
      if (c.buf.length < need) return;
      let data = c.buf.subarray(off + (masked ? 4 : 0), need);
      if (masked) { const m = c.buf.subarray(off, off + 4); data = Buffer.from(data); for (let i = 0; i < data.length; i++) data[i] ^= m[i & 3]; }
      c.buf = c.buf.subarray(need);
      if (op === 8) { sock.end(frame('', 8)); return; }
      if (op === 9) { sock.write(frame(data, 10)); continue; }
      if (op === 10) { c.alive = true; continue; }
      if (op === 1) {
        const text = data.toString('utf8');
        if (text === '{"type":"ping"}') { c.alive = true; send(c, '{"type":"pong"}'); continue; } // a phone checking its connection
        if (role === 'guest') { const t = Date.now(); if (t - c.since > 5000) { c.since = t; c.n = 0; } if (++c.n > 200) { sock.destroy(); return; } }
        // in a game by invite, guests only ever talk to the host, so nobody can pose as the host
        for (const o of rooms.get(room) || []) if (o !== c && (!match || (role === 'host') !== (o.role === 'host'))) send(o, text);
      }
    }
  }
  sock.on('close', () => leave(c));
  sock.on('error', () => leave(c));
}

// Drop connections that stop answering pings (phone locked, wifi lost).
setInterval(() => {
  for (const set of rooms.values()) for (const c of set) {
    if (!c.alive) { c.sock.destroy(); leave(c); continue; }
    c.alive = false; if (c.sock.writable) c.sock.write(frame('', 9));
  }
}, 25000);

for (const [srv, port, proto] of servers) {
  srv.on('upgrade', upgrade);
  srv.listen(port, () => console.log(`Darts scorer on ${proto}://0.0.0.0:${port}`));
}
