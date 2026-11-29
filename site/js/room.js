// 直播小房間（網頁版）：從 C# 版移植，主題檔（theme.json、map.json、圖片）完全相同
// 走路、自動找路、點家具互動、表情、打字說話、聊天室指令飄愛心、戳破愛心
(() => {
'use strict';

const FOOT_HALF = 5, GRID = 4, ARRIVE = 0.5;
const IDLE_WANDER = 8, BUBBLE_S = 4, EMOTE_S = 1.6, TALK_MIN = 30, TALK_MAX = 70;
const HEART = {
  life: 30, blink: 3, rise: 22, swayX: 6, swayY: 3, partS: 0.45, gravity: 90,
  hitMargin: 2, partCount: 10, maxLabel: 72, labelGap: -3,
  pattern: [
    '.OOO...OOO.', 'OHHRO.ORRRO', 'OHRRRORRRRO', 'ORRRRRRRRRO', 'ORRRRRRRRRO',
    '.ORRRRRRRO.', '..ORRRRRO..', '...ORRRO...', '....ORO....', '.....O.....',
  ],
  colors: { O: [158, 44, 74], R: [240, 92, 122], H: [255, 196, 206] },
};
const FONT = '11px Cubic11, "Microsoft JhengHei", sans-serif';
const INK = 'rgb(120,78,36)', PAPER = 'rgb(255,251,230)';
const rand = (a, b) => a + Math.floor(Math.random() * (b - a)); // [a, b)

function loadImage(src) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('讀不到 ' + src)); i.src = src; });
}
function pixelsOf(img) {
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0);
  return { canvas: c, ctx: g, data: g.getImageData(0, 0, img.width, img.height) };
}
const inRect = (r, x, y) => x >= r[0] && y >= r[1] && x < r[0] + r[2] && y < r[1] + r[3];

async function createRoom(canvas, opts) {
  // opts.data：打包好的資料（圖片是 data URI），直接開 html 檔也能用；沒有才從 opts.base 讀檔
  const base = opts.base, D = opts.data;
  const [theme, map] = D ? [D.theme, D.map] : await Promise.all([
    fetch(base + 'theme.json').then((r) => r.json()),
    fetch(base + 'map.json').then((r) => r.json()).catch(() => null),
  ]);
  const [roomImg, playerImg, fgImg] = await Promise.all([
    loadImage(D ? D.images.room : base + (theme.room || 'room.png')),
    loadImage(D ? D.images.player : base + (theme.player || 'player.png')),
    (D ? (D.images.foreground ? loadImage(D.images.foreground) : Promise.reject()) : loadImage(base + 'foreground.png')).catch(() => null),
  ]);
  // 家具互動用的圖（例如床上的睡覺圖）
  const actionImgs = {};
  for (const h of theme.hotspots || []) {
    if (!h.sleepImage) continue;
    const src = D ? (D.images.extra || {})[h.sleepImage] : base + h.sleepImage;
    if (src) actionImgs[h.sleepImage] = await loadImage(src).catch(() => null);
  }
  await document.fonts.load(FONT).catch(() => {});

  const W = roomImg.width, H = roomImg.height;
  // ---- 房間：把四角和角落同色的外圍挖掉，變成圓角視窗 ----
  const room = pixelsOf(roomImg);
  {
    const d = room.data.data, key = [d[0], d[1], d[2], d[3]];
    const seen = new Uint8Array(W * H), st = [[0, 0], [W - 1, 0], [0, H - 1], [W - 1, H - 1]];
    while (st.length) {
      const [x, y] = st.pop();
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const i = y * W + x;
      if (seen[i]) continue;
      const o = i * 4;
      if (d[o] !== key[0] || d[o + 1] !== key[1] || d[o + 2] !== key[2] || d[o + 3] !== key[3]) continue;
      seen[i] = 1; d[o + 3] = 0;
      st.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
    room.ctx.putImageData(room.data, 0, 0);
  }

  // ---- 人物：量出實際有畫的範圍，腳底對齊 ----
  const cols = theme.sheetCols || 4, rows = theme.sheetRows || 3;
  const FW = playerImg.width / cols, FH = playerImg.height / rows;
  const pd = pixelsOf(playerImg).data.data;
  let bx0 = FW, by0 = FH, bx1 = -1, by1 = -1;
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++)
    for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++)
      if (pd[((r * FH + y) * playerImg.width + c * FW + x) * 4 + 3] > 10) {
        bx0 = Math.min(bx0, x); by0 = Math.min(by0, y); bx1 = Math.max(bx1, x); by1 = Math.max(by1, y);
      }
  const foot = { x: FW / 2, y: by1 };
  const body = { left: bx0 - foot.x, top: by0 - foot.y, w: bx1 - bx0 + 1, h: by1 - by0 + 1 };

  // ---- 可走範圍 ----
  const walkable = new Uint8Array(W * H);
  const walkAreas = (map && map.walkAreas) || [[0, 0, W, H]], blockAreas = (map && map.blockAreas) || [];
  const fill = (r, v) => {
    for (let y = Math.max(0, r[1]); y < Math.min(H, r[1] + r[3]); y++)
      for (let x = Math.max(0, r[0]); x < Math.min(W, r[0] + r[2]); x++) walkable[y * W + x] = v;
  };
  walkAreas.forEach((r) => fill(r, 1));
  blockAreas.forEach((r) => fill(r, 0));
  let wb = null;
  for (const r of walkAreas) {
    wb = wb ? [Math.min(wb[0], r[0]), Math.min(wb[1], r[1]), Math.max(wb[2], r[0] + r[2]), Math.max(wb[3], r[1] + r[3])] : [r[0], r[1], r[0] + r[2], r[1] + r[3]];
  }
  const walkBounds = [wb[0], wb[1], wb[2] - wb[0], wb[3] - wb[1]];
  const canStand = (fx, fy) => {
    const x = Math.round(fx), y = Math.round(fy);
    if (y < 0 || y >= H || x - FOOT_HALF < 0 || x + FOOT_HALF >= W) return false;
    return walkable[y * W + x - FOOT_HALF] && walkable[y * W + x] && walkable[y * W + x + FOOT_HALF];
  };

  const titleBar = theme.titleBar || [0, 0, W, 26];
  const buttons = { min: theme.buttonMin, zoom: theme.buttonZoom, close: theme.buttonClose };
  const emotes = theme.emotes || ['♥', '♪', '!', '?', '...'];
  const hotspots = theme.hotspots || [];
  const walkCycle = theme.walkCycle || [0, 1, 0, 2];
  const speed = theme.speed || 90;

  // ---- 畫布 ----
  const buf = document.createElement('canvas'); buf.width = W; buf.height = H;
  const g = buf.getContext('2d');
  const view = canvas.getContext('2d');
  // 依螢幕縮放（devicePixelRatio）用實體像素畫：每個房間像素剛好是整數個螢幕像素，才不會糊
  let zoom = 2, dev = 2;
  function applyZoom(z) {
    zoom = z;
    const dpr = window.devicePixelRatio || 1;
    dev = Math.max(1, Math.round(z * dpr));
    canvas.width = W * dev; canvas.height = H * dev;
    canvas.style.width = W * dev / dpr + 'px'; canvas.style.height = H * dev / dpr + 'px';
    view.imageSmoothingEnabled = false;
    if (opts.onZoom) opts.onZoom(z);
  }
  applyZoom(opts.zoom || 2);

  // ---- 人物狀態（Scene） ----
  const S = {
    px: (theme.start || [W / 2, H / 2])[0], py: (theme.start || [W / 2, H / 2])[1],
    facing: 0, moving: false, walkTime: 0, idle: 0, path: [], pending: null, pendingQuiet: false,
    bubble: null, bubbleLeft: 0, emote: null, emoteLeft: 0, talkWait: 12,
    autoWander: opts.autoWander !== false, lines: opts.lines || [],
  };
  const say = (t) => { S.bubble = t; S.bubbleLeft = BUBBLE_S + t.length * 0.12; S.emote = null; };
  const emote = (t) => { S.emote = t; S.emoteLeft = EMOTE_S; S.bubble = null; };
  // 睡覺：人物消失，床上換成睡覺圖、冒 Zzz；動一下或過一陣子就起床
  const SLEEP_S = 25;
  function sleepOn(h) {
    if (!actionImgs[h.sleepImage]) return false;
    S.sleep = { h, img: actionImgs[h.sleepImage], left: SLEEP_S, zzz: 0.4 };
    S.bubble = null; S.emote = null; S.path = []; S.pending = null;
    return true;
  }
  function wake() {
    if (!S.sleep) return;
    S.sleep = null; S.facing = 0; S.idle = 0;
    emote('!');
  }
  const trigger = (h, speak = true) => {
    if (h.action === 'sleep' && sleepOn(h)) { if (speak && h.lines && h.lines.length) say(h.lines[rand(0, h.lines.length)]); return; }
    if (speak && h.lines && h.lines.length) say(h.lines[rand(0, h.lines.length)]);
    else if (h.emote) emote(h.emote);
  };
  const hotspotAt = (x, y) => hotspots.find((h) => inRect(h.area, x, y));

  function lineClear(ax, ay, bx, by) {
    const len = Math.hypot(bx - ax, by - ay), steps = Math.max(1, Math.floor(len / 2));
    for (let i = 1; i <= steps; i++) if (!canStand(ax + (bx - ax) * i / steps, ay + (by - ay) * i / steps)) return false;
    return true;
  }
  // 從目前位置擴散找路，目標站不到就走到最接近的地方
  function findPath(tx, ty) {
    const sx = Math.round(S.px), sy = Math.round(S.py);
    const key = (x, y) => x * 100000 + y;
    const from = new Map([[key(sx, sy), -1]]);
    const open = [[sx, sy]];
    let head = 0, best = [sx, sy], bestD = Infinity;
    while (head < open.length) {
      const c = open[head++];
      const d = (c[0] - tx) ** 2 + (c[1] - ty) ** 2;
      if (d < bestD) { bestD = d; best = c; }
      if (d < GRID * GRID) break;
      for (let dy = -GRID; dy <= GRID; dy += GRID) for (let dx = -GRID; dx <= GRID; dx += GRID) {
        const nx = c[0] + dx, ny = c[1] + dy;
        if ((dx === 0 && dy === 0) || from.has(key(nx, ny)) || !canStand(nx, ny)) continue;
        if (dx !== 0 && dy !== 0 && !(canStand(c[0] + dx, c[1]) && canStand(c[0], c[1] + dy))) continue;
        from.set(key(nx, ny), key(c[0], c[1]));
        open.push([nx, ny]);
      }
    }
    if (best[0] === sx && best[1] === sy) return;
    const nodes = [];
    for (let k = key(best[0], best[1]); k !== -1; k = from.get(k)) nodes.push([Math.floor(k / 100000), k % 100000]);
    nodes.reverse();
    if (canStand(tx, ty) && bestD < GRID * GRID) nodes.push([tx, ty]);
    let cur = nodes[0];
    for (let i = 1; i < nodes.length;) {
      let far = i;
      for (let j = nodes.length - 1; j > i; j--) if (lineClear(cur[0], cur[1], nodes[j][0], nodes[j][1])) { far = j; break; }
      S.path.push(nodes[far]); cur = nodes[far]; i = far + 1;
    }
  }
  function walkTo(x, y, then, quiet = false) {
    wake();
    S.idle = 0; S.pending = then; S.pendingQuiet = quiet; S.path = [];
    if (!lineClear(S.px, S.py, x, y)) {
      findPath(x, y);
      if (!S.path.length && then) { S.pending = null; trigger(then, !quiet); }
    } else S.path.push([x, y]);
  }
  function reach(x, y, step, horizontal) {
    const size = Math.abs(step), sign = Math.sign(step);
    let best = 0;
    for (let d = Math.min(1, size); size > 0; d = Math.min(d + 1, size)) {
      const v = sign * d;
      if (!(horizontal ? canStand(x + v, y) : canStand(x, y + v))) break;
      best = v;
      if (d >= size) break;
    }
    return best;
  }
  function wander() {
    S.idle = 0;
    if (hotspots.length && rand(0, 3) === 0) { const h = hotspots[rand(0, hotspots.length)]; walkTo(h.stand[0], h.stand[1], h, true); return; }
    const b = walkBounds;
    for (let i = 0; i < 12; i++) {
      const x = rand(b[0], b[0] + b[2]), y = rand(b[1], b[1] + b[3]);
      if (canStand(x, y)) { walkTo(x, y, null); break; }
    }
  }
  function interactNearest() {
    let best = null, bestD = 48;
    for (const h of hotspots) { const d = Math.hypot(h.stand[0] - S.px, h.stand[1] - S.py); if (d < bestD) { best = h; bestD = d; } }
    if (best) trigger(best); else if (emotes.length) emote(emotes[0]);
    S.idle = 0;
  }

  function tickScene(dt, dx, dy) {
    let stepLen = speed * dt;
    if (dx || dy) { S.path = []; S.pending = null; S.idle = 0; wake(); }
    if (S.sleep) {
      S.idle = 0;
      if ((S.sleep.left -= dt) <= 0) wake();
      else if ((S.sleep.zzz -= dt) <= 0 && !S.bubble) { emote('Zzz'); S.sleep.zzz = 3.2; }
    }
    else {
      while (S.path.length) {
        const tx = S.path[0][0] - S.px, ty = S.path[0][1] - S.py, dist = Math.hypot(tx, ty);
        if (dist >= ARRIVE) { dx = tx / dist; dy = ty / dist; stepLen = Math.min(stepLen, dist); break; }
        S.path.shift();
        if (!S.path.length && S.pending) { S.facing = 3; trigger(S.pending, !S.pendingQuiet); S.pending = null; }
      }
    }
    S.moving = false;
    if (dx || dy) {
      const len = Math.hypot(dx, dy), sx = dx / len * stepLen, sy = dy / len * stepLen;
      S.facing = Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 1 : 2) : (dy < 0 ? 3 : 0);
      const free = !canStand(S.px, S.py);
      const mx = free ? sx : reach(S.px, S.py, sx, true); S.px += mx;
      const my = free ? sy : reach(S.px, S.py, sy, false); S.py += my;
      S.px = Math.max(0, Math.min(W - 1, S.px)); S.py = Math.max(0, Math.min(H - 1, S.py));
      S.moving = mx !== 0 || my !== 0;
      if (!S.moving && S.path.length) { S.path = []; if (S.pending) { trigger(S.pending, !S.pendingQuiet); S.pending = null; } }
    }
    S.walkTime = S.moving ? S.walkTime + dt : 0;
    S.idle = S.moving ? 0 : S.idle + dt;
    if (S.autoWander && !S.path.length && S.idle > IDLE_WANDER) wander();
    if (S.lines.length && (S.talkWait -= dt) <= 0) {
      S.talkWait = rand(TALK_MIN, TALK_MAX + 1);
      if (!S.bubble) say(S.lines[rand(0, S.lines.length)]);
    }
    if (S.bubble && (S.bubbleLeft -= dt) <= 0) S.bubble = null;
    if (S.emote && (S.emoteLeft -= dt) <= 0) S.emote = null;
  }

  // ---- 愛心 ----
  const heartSprite = (() => {
    const p = HEART.pattern, h = p.length, w = p[0].length;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const cx = c.getContext('2d'), im = cx.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const col = HEART.colors[p[y][x]]; if (!col) continue;
      const o = (y * w + x) * 4; im.data[o] = col[0]; im.data[o + 1] = col[1]; im.data[o + 2] = col[2]; im.data[o + 3] = 255;
    }
    cx.putImageData(im, 0, 0); return c;
  })();
  const area = [14, titleBar[1] + titleBar[3] + 12, W - 28, H - (titleBar[1] + titleBar[3] + 12) - 16];
  const hearts = [], particles = [];
  function makeLabel(name) {
    if (!name) return null;
    g.font = FONT;
    let text = name;
    while (text.length > 1 && g.measureText(text + (text === name ? '' : '…')).width > HEART.maxLabel) text = [...text].slice(0, -1).join('');
    if (text !== name) text += '…';
    // 名字最後才用螢幕解析度畫（見 texts），這裡只記內容和寬度
    return { text, width: Math.ceil(g.measureText(text).width) + 6, height: 15 };
  }
  function spawnHeart(name) {
    const sw = heartSprite.width, sh = heartSprite.height;
    const x = rand(area[0] + sw, area[0] + area[2] - sw);
    const target = rand(area[1] + sh, area[1] + Math.floor(area[3] * 3 / 4));
    hearts.push({ baseX: x, y: area[1] + area[3], target, age: 0, phase: Math.random() * Math.PI * 2, pos: [x, area[1] + area[3]], label: makeLabel(name) });
  }
  function updateHearts(dt) {
    for (let i = hearts.length - 1; i >= 0; i--) {
      const h = hearts[i]; h.age += dt;
      if (h.age >= HEART.life) { hearts.splice(i, 1); continue; }
      if (h.y > h.target) h.y = Math.max(h.target, h.y - HEART.rise * dt);
      const bob = h.y <= h.target ? Math.sin(h.age * 2 + h.phase) * HEART.swayY : 0;
      h.pos = [h.baseX + Math.sin(h.age * 1.3 + h.phase) * HEART.swayX, h.y + bob];
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i]; p.age += dt;
      if (p.age >= HEART.partS) { particles.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += HEART.gravity * dt;
    }
  }
  const heartBox = (h) => {
    const w = heartSprite.width, hh = heartSprite.height, m = HEART.hitMargin;
    return [Math.round(h.pos[0]) - w / 2 - m, Math.round(h.pos[1]) - hh / 2 - m, w + m * 2, hh + m * 2];
  };
  function popAt(x, y) {
    for (let i = hearts.length - 1; i >= 0; i--) {
      if (!inRect(heartBox(hearts[i]), x, y)) continue;
      const h = hearts[i];
      for (let k = 0; k < HEART.partCount; k++) {
        const a = Math.PI * 2 * k / HEART.partCount + Math.random() * 0.5, sp = 25 + Math.random() * 35;
        particles.push({ x: h.pos[0], y: h.pos[1], vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 15, age: 0, color: k % 3 === 0 ? 'rgb(255,196,206)' : 'rgb(240,92,122)' });
      }
      hearts.splice(i, 1);
      return true;
    }
    return false;
  }

  // ---- 聊天室指令 ----
  const cmd = opts.commands || { heart: '!愛心', replies: [['!打招呼', '哈囉 {id}！'], ['!加油', '謝謝 {id} 的加油！']] };
  const lastBy = new Map(), pendingNames = [], pendingLines = [];
  let gameTime = 0, spawnWait = 0;
  function handleChat(author, text, cooldown = 5) {
    const t = text.trim();
    const heart = t.includes(cmd.heart);
    const reply = heart ? null : cmd.replies.find(([c]) => t.includes(c));
    if (!heart && !reply) return false;
    const last = lastBy.get(author);
    if (last !== undefined && gameTime - last < cooldown) return false;
    lastBy.set(author, gameTime);
    if (heart) { if (pendingNames.length < 40) pendingNames.push(author); }
    else if (pendingLines.length < 5) {
      const name = [...author].length > 16 ? [...author].slice(0, 16).join('') + '…' : author;
      pendingLines.push(reply[1].replace('{id}', name));
    }
    return true;
  }

  // ---- 繪圖 ----
  function wrap(text, maxW) {
    g.font = FONT;
    const lines = [];
    let line = '';
    for (const ch of [...text]) {
      if (g.measureText(line + ch).width > maxW && line) { lines.push(line); line = ch; } else line += ch;
    }
    if (line) lines.push(line);
    return lines;
  }
  function drawBubble(text, cx, bottom, pad) {
    const wr = [6, titleBar[1] + titleBar[3] + 2, W - 6, H - 6];
    const maxInner = wr[2] - wr[0] - pad * 2 - 4;
    const lines = wrap(text, maxInner);
    const tw = Math.min(Math.ceil(Math.max(...lines.map((l) => g.measureText(l).width))) + 2, maxInner);
    const th = lines.length * 12 + 1;
    const bw = tw + pad * 2, bh = th + 6;
    const bx = Math.max(wr[0] + 2, Math.min(cx - Math.floor(bw / 2), wr[2] - bw - 2));
    const by = Math.max(wr[1] + 2, bottom - bh - 3);
    g.fillStyle = INK; g.fillRect(bx + 1, by, bw - 2, bh); g.fillRect(bx, by + 1, bw, bh - 2);
    g.fillStyle = PAPER; g.fillRect(bx + 1, by + 1, bw - 2, bh - 2);
    const tail = Math.max(bx + 3, Math.min(cx, bx + bw - 4));
    g.fillStyle = PAPER; g.fillRect(tail - 1, by + bh - 1, 3, 1);
    g.fillStyle = INK; g.fillRect(tail - 2, by + bh, 5, 1);
    g.fillStyle = PAPER; g.fillRect(tail - 1, by + bh, 3, 1);
    g.fillStyle = INK; g.fillRect(tail - 1, by + bh + 1, 3, 1);
    lines.forEach((l, i) => texts.push({ t: l, x: bx + pad, y: by + 3 + i * 12, c: INK }));
  }
  let mouse = [-1, -1], pressed = null;
  // 文字收集起來，最後用螢幕解析度畫：房間是像素圖，字則是清楚的俐方體
  const texts = [];
  function render() {
    texts.length = 0;
    g.clearRect(0, 0, W, H);
    g.drawImage(room.canvas, 0, 0);
    for (const k of ['min', 'zoom', 'close']) {
      const r = buttons[k];
      if (r && inRect(r, mouse[0], mouse[1])) { g.fillStyle = pressed === k ? 'rgba(0,0,0,0.27)' : 'rgba(255,255,255,0.35)'; g.fillRect(r[0], r[1], r[2], r[3]); }
    }
    let x = Math.round(S.px), y = Math.round(S.py), top = y + body.top;
    if (S.sleep) {
      // 睡覺圖畫在床上，對話框跟著頭
      const [sx, sy] = S.sleep.h.sleepAt, im = S.sleep.img;
      g.drawImage(im, sx, sy);
      x = sx + Math.floor(im.width / 2); top = sy + 2;
    } else {
      g.fillStyle = 'rgba(0,0,0,0.133)';
      g.beginPath(); g.ellipse(x + 0.5, y + 0.5, 9.5, 4.5, 0, 0, Math.PI * 2); g.fill();
      const row = S.moving ? walkCycle[Math.floor(S.walkTime * 12) % walkCycle.length] : 0;
      g.drawImage(playerImg, S.facing * FW, row * FH, FW, FH, x - foot.x, y - foot.y, FW, FH);
    }
    if (fgImg) g.drawImage(fgImg, 0, 0);
    if (S.emote) {
      const t = 1 - S.emoteLeft / EMOTE_S, rise = Math.floor(Math.min(t * 5, 1) * 8);
      drawBubble(S.emote, x, top - rise + 2, 4);
      top -= 20;
    }
    if (S.bubble) drawBubble(S.bubble, x, top + 2, 6);
    for (const h of hearts) {
      const left = HEART.life - h.age;
      if (left < HEART.blink && Math.floor(left * 6) % 2 === 0) continue;
      const hx = Math.round(h.pos[0]), ht = Math.round(h.pos[1]) - heartSprite.height / 2;
      g.drawImage(heartSprite, hx - Math.floor(heartSprite.width / 2), ht);
      if (h.label) {
        const lx = Math.max(area[0], Math.min(area[0] + area[2] - h.label.width, hx - Math.floor(h.label.width / 2)));
        texts.push({ t: h.label.text, x: lx + 2, y: ht - h.label.height - HEART.labelGap + 1, c: '#fff', edge: 'rgb(158,44,74)' });
      }
    }
    for (const p of particles) { g.fillStyle = p.color; g.fillRect(Math.floor(p.x), Math.floor(p.y), 2, 2); }
    view.clearRect(0, 0, canvas.width, canvas.height);
    view.drawImage(buf, 0, 0, W * dev, H * dev);
    view.font = `${11 * dev}px Cubic11, "Microsoft JhengHei", sans-serif`;
    view.textBaseline = 'top';
    const o = Math.max(1, Math.round(dev * 0.7));
    for (const t of texts) {
      const x = t.x * dev, y = t.y * dev;
      if (t.edge) {
        view.fillStyle = t.edge;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) view.fillText(t.t, x + dx * o, y + dy * o);
      }
      view.fillStyle = t.c;
      view.fillText(t.t, x, y);
    }
  }

  // ---- 輸入 ----
  const keys = new Set();
  let typing = false;
  const KEYMAP = { ArrowLeft: 'L', KeyA: 'L', ArrowRight: 'R', KeyD: 'R', ArrowUp: 'U', KeyW: 'U', ArrowDown: 'D', KeyS: 'D' };
  canvas.tabIndex = 0;
  canvas.addEventListener('keydown', (e) => {
    if (typing) return;
    if (KEYMAP[e.code]) { keys.add(KEYMAP[e.code]); e.preventDefault(); return; }
    if (e.code === 'Space') { if (S.sleep) wake(); else interactNearest(); e.preventDefault(); return; }
    if (e.code === 'Enter') { e.preventDefault(); if (opts.onEnter) opts.onEnter(); return; }
    const n = parseInt(e.key, 10);
  });
  canvas.addEventListener('keyup', (e) => { if (KEYMAP[e.code]) keys.delete(KEYMAP[e.code]); });
  canvas.addEventListener('blur', () => keys.clear());
  const toRoom = (e) => {
    const r = canvas.getBoundingClientRect();
    return [Math.floor((e.clientX - r.left) / r.width * W), Math.floor((e.clientY - r.top) / r.height * H)];
  };
  const buttonAt = (x, y) => Object.keys(buttons).find((k) => buttons[k] && inRect(buttons[k], x, y));
  const onCharacter = (x, y) => {
    const cx = Math.round(S.px), cy = Math.round(S.py);
    return inRect([cx + body.left, cy + body.top, body.w, body.h], x, y);
  };
  canvas.addEventListener('mousemove', (e) => {
    mouse = toRoom(e);
    const over = buttonAt(...mouse) || hearts.some((h) => inRect(heartBox(h), ...mouse)) || onCharacter(...mouse) || hotspotAt(...mouse);
    canvas.style.cursor = over ? 'pointer' : 'default';
  });
  canvas.addEventListener('mouseleave', () => { mouse = [-1, -1]; pressed = null; });
  canvas.addEventListener('pointerdown', (e) => {
    canvas.focus({ preventScroll: true });
    const [x, y] = toRoom(e);
    const b = buttonAt(x, y);
    if (b) { pressed = b; return; }
    if (popAt(x, y)) return;
    if (S.sleep) { const [sx, sy] = S.sleep.h.sleepAt; if (inRect([sx, sy, S.sleep.img.width, S.sleep.img.height], x, y)) { wake(); return; } }
    if (!S.sleep && onCharacter(x, y)) { emote(emotes[0]); S.idle = 0; if (opts.onCharacter) opts.onCharacter(); return; }
    const h = hotspotAt(x, y);
    if (h) { walkTo(h.stand[0], h.stand[1], h); return; }
    if (inRect(walkBounds, x, y)) walkTo(x, y, null);
  });
  canvas.addEventListener('pointerup', (e) => {
    const p = pressed; pressed = null;
    if (!p || buttonAt(...toRoom(e)) !== p) return;
    if (p === 'zoom' && opts.onZoomButton) opts.onZoomButton();
    else if (p === 'min' || p === 'close') say(p === 'close' ? '網頁版關不掉喔～' : '最小化就看不到我了！');
  });

  // ---- 主迴圈：看不到時暫停 ----
  let last = performance.now(), visible = true, running = true;
  new IntersectionObserver((en) => { visible = en[0].isIntersecting; }).observe(canvas);
  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.1); last = now;
    if (visible && running) {
      let dx = 0, dy = 0;
      if (!typing) {
        if (keys.has('L')) dx -= 1; if (keys.has('R')) dx += 1;
        if (keys.has('U')) dy -= 1; if (keys.has('D')) dy += 1;
      } else S.idle = 0;
      tickScene(dt, dx, dy);
      gameTime += dt;
      spawnWait -= dt;
      if (pendingNames.length && spawnWait <= 0 && hearts.length < 30) { spawnHeart(pendingNames.shift()); spawnWait = 0.35; }
      if (pendingLines.length && !S.bubble) say(pendingLines.shift());
      updateHearts(dt);
      render();
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  return {
    W, H, title: theme.title, emotes,
    get zoom() { return zoom; }, setZoom: applyZoom,
    say: (t) => { say(t); S.idle = 0; },
    emote: (i) => { if (emotes[i]) { wake(); emote(emotes[i]); S.idle = 0; } },
    handleChat, setTyping: (v) => { typing = v; if (v) keys.clear(); },
    focus: () => canvas.focus({ preventScroll: true }),
  };
}

window.createRoom = createRoom;
})();
