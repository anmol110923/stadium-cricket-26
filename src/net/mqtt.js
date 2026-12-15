// Minimal MQTT 3.1.1 client over WebSocket (QoS 0 only): enough to exchange connection
// details through a public broker, and to relay game data when a direct link can't be made.

const enc = new TextEncoder();
const dec = new TextDecoder();

export const BROKERS = [
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://broker.emqx.io:8084/mqtt',
];

function str(s) {
  const b = enc.encode(s);
  return [b.length >> 8, b.length & 255, ...b];
}

function varLen(n) {
  const out = [];
  do {
    let byte = n % 128;
    n = Math.floor(n / 128);
    if (n > 0) byte |= 128;
    out.push(byte);
  } while (n > 0);
  return out;
}

function packet(type, body) {
  const head = [type, ...varLen(body.length)];
  const out = new Uint8Array(head.length + body.length);
  out.set(head, 0);
  out.set(body, head.length);
  return out;
}

export class Mqtt {
  constructor(url) {
    this.url = url;
    this.handlers = new Map(); // topic -> fn(string)
    this.buf = new Uint8Array(0);
    this.pid = 1;
    this.closed = false;
    this.onclose = null;
  }

  connect(timeoutMs = 5000) {
    return new Promise((resolve, reject) => {
      let ws;
      try { ws = new WebSocket(this.url, 'mqtt'); } catch (e) { reject(e); return; }
      this.ws = ws;
      ws.binaryType = 'arraybuffer';
      const to = setTimeout(() => { ws.close(); reject(new Error('timeout')); }, timeoutMs);
      ws.onopen = () => {
        const id = `sc26-${Math.random().toString(36).slice(2, 12)}`;
        ws.send(packet(0x10, new Uint8Array([...str('MQTT'), 4, 0x02, 0, 60, ...str(id)])));
      };
      ws.onmessage = (e) => this.feed(new Uint8Array(e.data), () => { clearTimeout(to); resolve(this); });
      ws.onerror = () => { clearTimeout(to); reject(new Error('socket error')); };
      ws.onclose = () => {
        clearTimeout(to);
        clearInterval(this.ping);
        if (!this.closed) { this.closed = true; this.onclose?.(); }
      };
      this.ping = setInterval(() => { if (ws.readyState === 1) ws.send(new Uint8Array([0xc0, 0])); }, 25000);
    });
  }

  feed(chunk, onConnack) {
    const merged = new Uint8Array(this.buf.length + chunk.length);
    merged.set(this.buf, 0); merged.set(chunk, this.buf.length);
    let buf = merged;
    for (;;) {
      if (buf.length < 2) break;
      let len = 0; let mul = 1; let i = 1; let byte;
      do {
        if (i >= buf.length) { this.buf = buf; return; }
        byte = buf[i++];
        len += (byte & 127) * mul; mul *= 128;
      } while (byte & 128);
      if (buf.length < i + len) break;
      const type = buf[0] >> 4;
      const body = buf.subarray(i, i + len);
      if (type === 2) onConnack?.();
      else if (type === 3) {
        const tl = (body[0] << 8) | body[1];
        const topic = dec.decode(body.subarray(2, 2 + tl));
        const qos = (buf[0] >> 1) & 3;
        const payload = dec.decode(body.subarray(2 + tl + (qos ? 2 : 0)));
        const h = this.handlers.get(topic);
        if (h) { try { h(payload); } catch (err) { console.warn('mqtt handler', err); } }
      }
      buf = buf.subarray(i + len);
    }
    this.buf = buf.slice();
  }

  subscribe(topic, fn) {
    this.handlers.set(topic, fn);
    const id = this.pid++ & 0xffff;
    this.ws.send(packet(0x82, new Uint8Array([id >> 8, id & 255, ...str(topic), 0])));
  }

  publish(topic, message) {
    if (this.ws?.readyState !== 1) return;
    const payload = enc.encode(message);
    const t = str(topic);
    const body = new Uint8Array(t.length + payload.length);
    body.set(t, 0); body.set(payload, t.length);
    this.ws.send(packet(0x30, body));
  }

  close() {
    this.closed = true;
    clearInterval(this.ping);
    try { if (this.ws?.readyState === 1) this.ws.send(new Uint8Array([0xe0, 0])); this.ws?.close(); } catch { /* already closed */ }
  }
}

// Connect to the first broker that answers.
export async function connectAny(urls = BROKERS) {
  let lastErr;
  for (const url of urls) {
    try { return await new Mqtt(url).connect(); } catch (e) { lastErr = e; }
  }
  throw lastErr || new Error('no broker');
}
