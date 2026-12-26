// Peer-to-peer rooms. The player who opens the room is the hub; everyone else connects to them.
// PeerJS' public broker only introduces the browsers to each other: game data never passes through it
// (unless a strict network forces a relay). A different broker can be set with ?broker=host:port.
const PREFIX = 'emberwick2-', ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', MAX = 4;
export const cleanCode = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
const newCode = () => [...crypto.getRandomValues(new Uint8Array(5))].map(v => ABC[v % ABC.length]).join('');
const script = () => window.Peer ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = './lib/peerjs.min.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
function options() { const b = new URLSearchParams(location.search).get('broker'); if (!b) return {}; const [host, port] = b.split(':'); return { host, port: +port || 443, path: '/', secure: !/^(localhost|127\.)/.test(host) }; }

export class Room {
  constructor(on) { this.on = on; this.id = 0; this.host = false; this.open = false; this.conns = new Map(); this.code = ''; }
  #drop(id, c) { if (this.conns.get(id) != c) return; this.conns.delete(id); this.on({ k: 'bye' }, id); this.send({ k: 'bye', who: id }); }
  #lost() { if (!this.open) return; this.open = false; this.on({ k: 'lost' }, 0); this.leave(); }
  async create() {
    await script(); this.host = true;
    for (let i = 0; i < 4; i++) { const code = newCode(); try { await this.#peer(PREFIX + code); this.code = code; break; } catch (e) { if (e.type != 'unavailable-id' || i == 3) throw e; } }
    this.ready?.(); this.open = true; this.peer.on('connection', c => this.#accept(c)); this.#beat();
  }
  async join(code) {
    await script(); this.code = code; await this.#peer(); this.ready?.();
    await new Promise((ok, no) => { const c = this.peer.connect(PREFIX + code, { reliable: true, serialization: 'json' }), t = setTimeout(() => no({ type: 'timeout' }), 20000);
      this.peer.on('error', e => { clearTimeout(t); no(e); });
      c.on('open', () => { this.conns.set(0, c); }); c.on('data', m => { c.seen = Date.now(); if (!m || typeof m != 'object') return; if (m.k == 'full') { clearTimeout(t); return no({ type: 'full' }); } if (m.k == 'id' && !this.open) { clearTimeout(t); this.id = m.id; this.open = true; ok(); } else if (this.open) this.on(m, m.f | 0); });
      c.on('close', () => { clearTimeout(t); no({ type: 'closed' }); this.#lost(); }); });
    this.#beat();
  }
  #peer(id) { return new Promise((ok, no) => { const p = id ? new window.Peer(id, options()) : new window.Peer(options()), t = setTimeout(() => { p.destroy(); no({ type: 'timeout' }); }, 15000); this.peer = p; p.once('open', () => { clearTimeout(t); ok(); }); p.once('error', e => { clearTimeout(t); if (!this.open) p.destroy(); no(e); }); p.on('disconnected', () => { if (this.open && !p.destroyed) setTimeout(() => { try { p.reconnect(); } catch {} }, 3000); }); }); }
  #accept(c) {
    c.on('open', () => { let id = 1; while (this.conns.has(id)) id++; if (id >= MAX) { c.send({ k: 'full' }); setTimeout(() => c.close(), 800); return; }
      this.conns.set(id, c); c.send({ k: 'id', id });
      c.seen = Date.now(); c.on('data', m => { c.seen = Date.now(); if (!m || typeof m != 'object' || typeof m.k != 'string') return; m.f = id; if (m.to === undefined) { this.on(m, id); for (const [i, o] of this.conns) if (i != id && o.open) o.send(m); } else if (m.to === 0) this.on(m, id); else this.conns.get(m.to)?.send(m); });
      c.on('close', () => { this.#drop(id, c); }); });
  }
  #beat() { this.timer = setInterval(() => { this.send({ k: 'hb' }); const now = Date.now(), slept = now - this.tick > 8000; this.tick = now; // a browser that vanished never says goodbye
    for (const [id, c] of [...this.conns]) { if (slept) c.seen = now; if (now - c.seen > 15000) { if (this.host) { this.#drop(id, c); c.close(); } else this.#lost(); } } }, 2000); addEventListener('pagehide', this.bye = () => this.leave()); }
  send(m) { // no "to": everyone else in the room
    if (!this.open) return; m.f = this.id; if (this.host) { for (const [i, c] of this.conns) if ((m.to === undefined || m.to === i) && c.open) c.send(m); } else { const c = this.conns.get(0); if (c?.open) c.send(m); } }
  leave() { this.open = false; clearInterval(this.timer); removeEventListener('pagehide', this.bye); try { this.peer?.destroy(); } catch {} this.conns.clear(); }
}
