// The local go-between: it sits on this computer between the AI tool and the AI service. Requests leave with stand-ins, replies come back with the real details.
// A request it cannot read stops here and is never sent on. The record file gets counts by kind, never a value.
'use strict';
const http = require('http');
const https = require('https');
const fs = require('fs');
const zlib = require('zlib');
const crypto = require('crypto');
const { createMasker } = require('./mask.js');

const PARTIAL_TAIL = /\[(?:\[(?:[A-Za-z]{1,7}(?:-(?:\d{1,9}(?:\.\d{0,6})?\]?)?)?)?)?$/; // the start of something that may still become a stand-in
const MAX_TAIL = 32,
  MAX_DEPTH = 4000;

// A lookup on the web is another destination: a real detail is never put back into one. A browser counts as the web. Any other tool gets the real detail,
// because opening the right chart needs the right name: mcp__pms__fetch_patient is not a web lookup.
const WEB_TOOL =
  /web_?(?:search|fetch)|(?:^|_)fetch$|fetch_(?:url|page|html|markdown|txt|json|website)|(?:^|_)navigate$|navigate_page|scrape|crawl|browser|playwright|puppeteer|chrome|tavily|(?:^|_)exa(?:_|$)|brave|perplexity|google_search/i;
const CHAT = /\/(?:messages|responses|completions)(?:[/?]|$)/; // the addresses a chat message goes to
const webCall = (v) =>
  (typeof v.name === 'string' &&
    WEB_TOOL.test(v.name) &&
    (v.type === 'tool_use' || v.type === 'server_tool_use' || v.type === 'function_call' || typeof v.arguments === 'string')) ||
  (v.function && typeof v.function.name === 'string' && WEB_TOOL.test(v.function.name));
// Outbound: every string is read except the parts that belong to the API or the client itself (model, ids, tool definitions) and the model's private thinking, which must come back exactly as it was sent.
const SKIP_KEYS = new Set([
  'model',
  'role',
  'type',
  'id',
  'name',
  'tool_use_id',
  'tool_call_id',
  'call_id',
  'tools',
  'functions',
  'tool_choice',
  'metadata',
  'signature',
  'cache_control',
  'response_format',
  'encrypted_content',
  'media_type',
  'url',
]);
const PRIVATE = (v) => v.type === 'thinking' || v.type === 'redacted_thinking' || v.type === 'reasoning';
// ctx.tool: the AI tool's own instructions. Listed patients are hidden there; a word the helper took for a name is not.
// ctx.own: inside the model's own earlier turn. ctx.free: inside a tool call's input, where every field and key is ordinary text. ctx.keep: a web lookup, whose stand-ins were never put back.
function maskBody(v, m, counts, depth, ctx) {
  const c = ctx || {};
  if (depth > MAX_DEPTH) throw new Error('nested too deep to read');
  if (typeof v === 'string') return m.mask(v, counts, c);
  if (Array.isArray(v)) {
    for (let i = 0; i < v.length; i++) v[i] = maskBody(v[i], m, counts, depth + 1, c);
    return v;
  }
  if (!v || typeof v !== 'object' || isRaw(v)) return v;
  if (c.free) {
    const out = {};
    for (const k of Object.keys(v))
      Object.defineProperty(out, m.mask(k, counts, { own: true, keep: c.keep }), {
        value: maskBody(v[k], m, counts, depth + 1, { ...c, key: k }),
        enumerable: true,
        writable: true,
        configurable: true,
      });
    return out;
  }
  if (PRIVATE(v)) return v;
  const own = c.own || v.role === 'assistant' || (typeof v.type === 'string' && v.type.endsWith('_call')),
    call = { own: true, free: true, keep: webCall(v) };
  for (const k of Object.keys(v)) {
    if (k === 'input' && /tool_use$/.test(v.type || '')) v[k] = maskBody(v[k], m, counts, depth + 1, call);
    else if (k === 'arguments' && typeof v[k] === 'string') v[k] = maskArguments(v[k], m, counts, depth + 1, call);
    else if (!SKIP_KEYS.has(k) && !(k === 'data' && v.type !== 'text')) v[k] = maskBody(v[k], m, counts, depth + 1, own ? { own } : c.tool || k === 'system' || k === 'instructions' || /^(?:system|developer)$/.test(v.role) ? { tool: true } : {}); // `data` is a picture or a file unless its holder says it is text
  }
  return v;
}
// A whole number too long for JavaScript keeps its digits.
const LONG_NUMBER = /[:\[,]\s*-?\d{16,}/;
const parse = (t) =>
  typeof JSON.rawJSON === 'function' && LONG_NUMBER.test(t)
    ? JSON.parse(t, (k, v, x) =>
        typeof v === 'number' && x && /^-?\d{16,}$/.test(x.source) && !Number.isSafeInteger(v) ? JSON.rawJSON(x.source) : v,
      )
    : JSON.parse(t);
const isRaw = (v) => typeof JSON.isRawJSON === 'function' && JSON.isRawJSON(v);
function maskArguments(s, m, counts, depth, call) {
  let o;
  try {
    o = parse(s);
  } catch (e) {
    return m.mask(s, counts, { own: true, keep: call.keep });
  }
  const before = m.hits();
  o = maskBody(o, m, counts, depth, call);
  return m.hits() === before ? s : JSON.stringify(o);
}
// A detail can be named only late in a request and stand bare earlier in it, so a request that taught the guard something new is read once more.
function maskRequest(text, m, counts) {
  for (let i = 0; ; i++) {
    m.begin();
    const c = {},
      before = m.learned(),
      out = maskBody(parse(text), m, c, 0);
    if (m.learned() === before || i >= 2) {
      Object.assign(counts, c);
      return JSON.stringify(out);
    }
  }
}
// The helper reads what people and tools wrote, not the AI tool's own instructions. Each text is read once: what was seen is kept under the text's fingerprint, so the text itself is not kept.
const KEEP = 20000;
const print = (t) => crypto.createHash('sha256').update(t).digest('base64');
async function askHelper(text, now, helper, seen, alive) {
  const body = parse(text),
    todo = [];
  delete body.system;
  delete body.instructions;
  for (const k of ['messages', 'input']) if (Array.isArray(body[k])) body[k] = body[k].filter((x) => !x || !/^(?:system|developer)$/.test(x.role));
  const reader = {
    hits: () => 0,
    mask: (t) => {
      if (typeof t === 'string' && !now.has(t) && /\p{L}{2}|\d{4}/u.test(t)) {
        const key = print(t),
          had = seen.get(key);
        if (had) {
          seen.delete(key); // put back at the end, so the oldest unused one is dropped first
          seen.set(key, had);
        } else todo.push([t, key]);
        now.set(t, had);
      }
      return t;
    },
  };
  maskBody(body, reader, {}, 0);
  let broke = null;
  try {
    for (const [t, key] of todo) {
      let saw;
      try {
        saw = await helper.find(t, alive);
      } catch (e) {
        broke = e; // this text only: the others are still read
        continue;
      }
      if (!saw) return; // nobody is waiting any more
      now.set(t, saw);
      seen.set(key, saw);
      if (seen.size > KEEP) seen.delete(seen.keys().next().value);
    }
  } finally {
    for (const [k, v] of now) if (!v) now.delete(k);
  }
  if (broke) throw broke;
}
function restoreAll(v, m, depth) {
  if (depth > MAX_DEPTH) return v;
  if (typeof v === 'string') return m.restore(v);
  if (Array.isArray(v)) {
    for (let i = 0; i < v.length; i++) v[i] = restoreAll(v[i], m, depth + 1);
    return v;
  }
  if (!v || typeof v !== 'object' || isRaw(v) || PRIVATE(v) || webCall(v)) return v;
  for (const k of Object.keys(v)) {
    if (k === 'signature' || k === 'thinking' || k === 'encrypted_content') continue;
    const val = (k === 'arguments' || k === 'partial_json') && typeof v[k] === 'string' ? m.restore(v[k], true) : restoreAll(v[k], m, depth + 1),
      nk = m.restore(k);
    if (nk === k) v[k] = val;
    else {
      delete v[k];
      v[nk] = val;
    }
  }
  return v;
}

// Streamed replies: a stand-in can arrive in two pieces. Each stream of text keeps back a tail that may still become a stand-in and hands it over with the next piece.
function streamRestorer(m) {
  const held = new Map(),
    make = new Map(),
    web = new Set(),
    json = new Set();
  // feed: text for one stream of pieces; `mk(rest)` builds the event that carries a kept-back tail if the stream ends before its next piece
  const feed = (ch, piece, mk, inJson) => {
    if (inJson) json.add(ch);
    const s = (held.get(ch) || '') + piece,
      t = s.match(PARTIAL_TAIL),
      cut = t && t[0].length <= MAX_TAIL ? s.length - t[0].length : s.length;
    held.set(ch, s.slice(cut));
    make.set(ch, mk);
    return m.restore(s.slice(0, cut), json.has(ch));
  };
  const take = (ch) => {
    const h = held.get(ch) || '';
    held.delete(ch);
    return m.restore(h, json.has(ch));
  };
  const tail = (ch) => {
    const mk = make.get(ch),
      rest = take(ch);
    make.delete(ch);
    return rest && mk ? [mk(rest)] : [];
  };
  const flush = (prefix) => [...held.keys()].filter((k) => !prefix || k.startsWith(prefix)).flatMap(tail);
  // returns the events to send in place of this one
  function event(ev) {
    if (!ev || typeof ev !== 'object') return [ev];
    if (ev.type === 'content_block_start' && ev.content_block && webCall(ev.content_block)) {
      web.add('a' + ev.index + '|');
      return [ev];
    }
    if (ev.type === 'response.output_item.added' && ev.item && webCall(ev.item)) {
      web.add('r' + (ev.item.id || ''));
      return [ev];
    }
    if (typeof ev.type === 'string' && /reasoning/.test(ev.type)) return [ev]; // the model's own reasoning is never rewritten, in either direction
    if (typeof ev.type === 'string' && /function_call_arguments/.test(ev.type) && web.has('r' + (ev.item_id || ''))) return [ev];
    if (ev.type === 'content_block_delta' && ev.delta) {
      // Anthropic
      const d = ev.delta,
        ch = 'a' + ev.index + '|',
        i = ev.index;
      if (typeof d.text === 'string')
        d.text = feed(ch + 't', d.text, (r) => ({ type: 'content_block_delta', index: i, delta: { type: 'text_delta', text: r } }));
      else if (typeof d.partial_json === 'string' && !web.has(ch))
        d.partial_json = feed(
          ch + 'j',
          d.partial_json,
          (r) => ({ type: 'content_block_delta', index: i, delta: { type: 'input_json_delta', partial_json: r } }),
          true,
        );
      return [ev];
    }
    if (ev.type === 'content_block_stop') {
      const out = flush('a' + ev.index + '|');
      web.delete('a' + ev.index + '|');
      out.push(ev);
      return out;
    }
    if (Array.isArray(ev.choices)) {
      // OpenAI chat
      const out = [],
        shell = (ci, delta) => {
          const e = {};
          for (const k of ['id', 'object', 'created', 'model']) if (ev[k] !== undefined) e[k] = ev[k];
          e.choices = [{ index: ci, delta }];
          return e;
        };
      for (const c of ev.choices) {
        const d = c && c.delta,
          n = (c && c.index) || 0,
          ci = 'o' + n + '|';
        if (!d) continue;
        if (typeof d.content === 'string') d.content = feed(ci + 'c', d.content, (r) => shell(n, { content: r }));
        if (Array.isArray(d.tool_calls))
          d.tool_calls.forEach((tc, ti) => {
            if (!tc || !tc.function) return;
            const k = tc.index !== undefined ? tc.index : ti,
              ch = ci + 't' + k;
            if (webCall(tc)) web.add(ch);
            if (typeof tc.function.arguments === 'string' && !web.has(ch))
              tc.function.arguments = feed(
                ch,
                tc.function.arguments,
                (r) => shell(n, { tool_calls: [{ index: k, function: { arguments: r } }] }),
                true,
              );
          });
        if (c.finish_reason) {
          // the reply ends here: what was kept back joins this piece, in order
          if (typeof d.content === 'string') d.content += take(ci + 'c');
          if (Array.isArray(d.tool_calls))
            d.tool_calls.forEach((tc, ti) => {
              const ch = ci + 't' + (tc && tc.index !== undefined ? tc.index : ti);
              if (tc && tc.function && typeof tc.function.arguments === 'string' && !web.has(ch)) tc.function.arguments += take(ch);
            });
          out.push(...flush(ci));
        }
      }
      out.push(ev);
      return out;
    }
    if (typeof ev.type === 'string' && typeof ev.delta === 'string' && ev.type.endsWith('.delta')) {
      // OpenAI responses
      const base = ev.type.slice(0, -6),
        keep = { item_id: ev.item_id, output_index: ev.output_index, content_index: ev.content_index };
      ev.delta = feed(
        'r' + base + '|' + (ev.item_id || '') + '|' + (ev.content_index || 0),
        ev.delta,
        (r) => Object.assign({ type: base + '.delta' }, keep, { delta: r }),
        /arguments/.test(base),
      );
      return [ev];
    }
    if (typeof ev.type === 'string' && ev.type.endsWith('.done')) {
      const out = tail('r' + ev.type.slice(0, -5) + '|' + (ev.item_id || '') + '|' + (ev.content_index || 0));
      out.push(restoreAll(ev, m, 0));
      return out;
    }
    return [restoreAll(ev, m, 0)];
  }
  return { event, flush: () => flush('') };
}

const HOP = /^(?:host|content-length|connection|keep-alive|transfer-encoding|accept-encoding|proxy-.*|upgrade|te|trailer|x-phi-.*)$/i;
function createChatGateway(opts) {
  const up = new URL(opts.upstream),
    lib = up.protocol === 'https:' ? https : http;
  // opts.list.fresh() gives the patient list again if its file changed since the last request, otherwise nothing.
  const masker = createMasker(opts.list ? opts.list.first : opts.roster),
    stats = { requests: 0, unread: 0, updates: 0, unhelped: 0 };
  const seen = new Map();
  const refresh = () => {
    try {
      const r = opts.list && opts.list.fresh();
      if (r) {
        masker.update(r);
        stats.updates++;
      }
    } catch (e) {
      /* the list already in use stays in use */
    }
  };
  const hosts = new Set(['127.0.0.1', 'localhost', '[::1]']);
  const record = (rec) => {
    if (!opts.recordFile) return;
    rec.at = new Date().toISOString();
    try {
      fs.appendFileSync(opts.recordFile, JSON.stringify(rec) + '\n', { mode: 0o600 });
    } catch (e) {
      /* the record must never stop a chat */
    }
  };
  const server = http.createServer((req, res) => {
    const hostName = String(req.headers.host || '').replace(/:\d+$/, '');
    if (!hosts.has(hostName)) {
      req.resume();
      res.writeHead(403);
      return res.end();
    } // a web page cannot use this as a relay
    if (req.headers.origin) {
      req.resume();
      res.writeHead(403);
      return res.end();
    } // only a browser says where a request comes from, and the guard is not for browsers
    if (req.method === 'GET' && String(req.url).split('?')[0] === '/phi/health') {
      req.resume();
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify(opts.tag ? { phi_guard: 'chat', tag: opts.tag } : { phi_guard: 'chat' }));
    }
    if (req.headers['x-phi-hop']) {
      req.resume();
      res.writeHead(508, { 'content-type': 'application/json' });
      return res.end(
        JSON.stringify({ error: { type: 'phi_gateway', message: 'The guard is pointed at itself. Its --upstream must be the AI service.' } }),
      );
    }
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', async () => {
      let out = Buffer.concat(chunks);
      const counts = {};
      let note = 'passed';
      const enc = String(req.headers['content-encoding'] || '')
        .trim()
        .toLowerCase();
      let opened = !enc || enc === 'identity';
      if (!opened && out.length) {
        try {
          const un = {
            gzip: zlib.gunzipSync,
            'x-gzip': zlib.gunzipSync,
            deflate: zlib.inflateSync,
            br: zlib.brotliDecompressSync,
            zstd: zlib.zstdDecompressSync,
          }[enc];
          if (un) {
            out = un(out);
            opened = true;
          }
        } catch (e) {
          /* stays packed, so it is stopped below */
        }
      }
      refresh();
      if (out.length && CHAT.test(req.url)) stats.requests++;
      if (out.length) {
        try {
          if (!opened) throw new Error('packed in a way the guard cannot open');
          const text = new TextDecoder('utf-8', { fatal: true }).decode(out).trimStart(); // read by what it is, not by what its label says
          if (!/^[{[]/.test(text)) throw new Error('not JSON');
          const saw = new Map(); // text -> what the helper saw in it
          if (opts.helper && CHAT.test(req.url)) {
            try {
              await askHelper(text, saw, opts.helper, seen, () => !res.destroyed);
              if (res.destroyed) return; // the chat gave up while the helper was reading
            } catch (e) {
              if (!stats.unhelped++ && opts.say) opts.say('PHI Guard: the helper could not read something, so people who are not on your list may NOT be covered. The list still is.');
            }
          }
          masker.expect(saw); // set and used in one go, so two chats at once never mix
          out = Buffer.from(maskRequest(text, masker, counts));
          note = 'masked';
        } catch (e) {
          stats.unread++;
          record({ status: 400, sent: 'stopped' });
          res.writeHead(400, { 'content-type': 'application/json' });
          return res.end(JSON.stringify({ type: 'error', error: { type: 'phi_gateway', message: 'PHI Guard could not read this request, so it was stopped on this computer. Nothing in it was sent.' } }));
        }
      }
      const h = {};
      for (const k of Object.keys(req.headers)) if (!HOP.test(k) && !(opened && k === 'content-encoding')) h[k] = req.headers[k];
      h['content-length'] = out.length;
      h['accept-encoding'] = 'identity';
      if (hosts.has(up.hostname)) h['x-phi-hop'] = '1';
      const base = up.pathname.replace(/\/$/, '');
      const ureq = lib.request(
        {
          protocol: up.protocol,
          hostname: up.hostname,
          port: up.port || (up.protocol === 'https:' ? 443 : 80),
          path: base + req.url,
          method: req.method,
          headers: h,
        },
        (ures) => {
          if (ures.statusCode >= 300 && ures.statusCode < 400 && ures.headers.location) {
            // following it would send the chat again, straight past the guard
            ures.resume();
            record({ status: 502, sent: note, masks: counts });
            res.writeHead(502, { 'content-type': 'application/json' });
            return res.end(JSON.stringify({ type: 'error', error: { type: 'phi_gateway', message: 'PHI Guard: the AI service pointed to another address, so the guard stopped there.' } }));
          }
          const type = String(ures.headers['content-type'] || '');
          const rh = {};
          for (const k of Object.keys(ures.headers))
            if (!/^(?:content-length|transfer-encoding|connection|keep-alive|content-encoding)$/i.test(k)) rh[k] = ures.headers[k];
          record({ status: ures.statusCode, sent: note, stream: /event-stream/.test(type), bytes: out.length, masks: counts });
          const packed = { gzip: zlib.createGunzip, 'x-gzip': zlib.createGunzip, deflate: zlib.createInflate, br: zlib.createBrotliDecompress }[
            String(ures.headers['content-encoding'] || '').toLowerCase()
          ];
          const body = packed ? ures.pipe(packed()) : ures;
          // The provider stopped halfway: the chat must see a failure, never a reply that looks finished.
          let cut = false;
          const broken = () => {
            if (cut || res.writableEnded) return;
            cut = true;
            if (res.headersSent) res.destroy();
            else {
              res.writeHead(502, { 'content-type': 'application/json' });
              res.end(JSON.stringify({ error: { type: 'phi_gateway', message: 'The AI service stopped in the middle of its reply.' } }));
            }
          };
          ures.on('aborted', broken);
          ures.on('error', broken);
          if (packed) body.on('error', broken);
          if (/event-stream/.test(type)) {
            res.writeHead(ures.statusCode, rh);
            const sr = streamRestorer(masker);
            let buf = '';
            const fmt = (evs) => evs.map((e) => (e.type ? 'event: ' + e.type + '\n' : '') + 'data: ' + JSON.stringify(e) + '\n\n').join('');
            const block = (b) => {
              // one server-sent event: its lines pass through, with the JSON in "data:" rewritten
              const lines = b.split('\n'),
                di = lines.findIndex((l) => l.startsWith('data:'));
              if (di < 0) return b + '\n\n';
              const payload = lines
                .filter((l) => l.startsWith('data:'))
                .map((l) => l.slice(5).replace(/^ /, ''))
                .join('\n');
              if (payload.trim() === '[DONE]') return fmt(sr.flush()) + b + '\n\n';
              let ev;
              try {
                ev = JSON.parse(payload);
              } catch (e) {
                return b + '\n\n';
              }
              const others = lines.filter((l) => !l.startsWith('data:') && !l.startsWith('event:'));
              return sr
                .event(ev)
                .map((e) => {
                  const el = lines.find((l) => l.startsWith('event:'));
                  const name = el && e && e.type && el.slice(6).trim() !== e.type && /^[\w.]+$/.test(e.type) ? 'event: ' + e.type : el;
                  return (name ? name + '\n' : '') + others.map((l) => l + '\n').join('') + 'data: ' + JSON.stringify(e) + '\n\n';
                })
                .join('');
            };
            body.setEncoding('utf8');
            body.on('data', (c) => {
              buf = (buf + c).replace(/\r\n/g, '\n');
              let i;
              while ((i = buf.indexOf('\n\n')) >= 0) {
                const b = buf.slice(0, i);
                buf = buf.slice(i + 2);
                res.write(block(b));
              }
            });
            body.on('end', () => {
              if (cut) return;
              if (buf.trim()) res.write(block(buf.replace(/\n+$/, '')));
              res.write(fmt(sr.flush()));
              res.end();
            });
          } else if (/json/i.test(type)) {
            const parts = [];
            body.on('data', (c) => parts.push(c));
            body.on('end', () => {
              if (cut) return;
              let whole = Buffer.concat(parts);
              try {
                whole = Buffer.from(JSON.stringify(restoreAll(parse(whole.toString('utf8')), masker, 0)));
              } catch (e) {
                /* not JSON after all: as received */
              }
              res.writeHead(ures.statusCode, rh);
              res.end(whole);
            });
          } else {
            res.writeHead(ures.statusCode, rh);
            body.pipe(res);
          }
        },
      );
      ureq.on('error', () => {
        record({ status: 502, sent: note, masks: counts });
        if (!res.headersSent) {
          res.writeHead(502, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ error: { type: 'phi_gateway', message: 'The AI service could not be reached.' } }));
        } else res.end();
      });
      res.on('close', () => {
        if (!res.writableEnded) ureq.destroy();
      });
      ureq.end(out);
    });
  });
  return { server, masker, stats, helped: !!opts.helper, listen: (port, cb) => server.listen(port || 0, '127.0.0.1', cb), close: (cb) => server.close(cb) };
}
module.exports = { createChatGateway, maskRequest, maskBody, restoreAll, streamRestorer };
