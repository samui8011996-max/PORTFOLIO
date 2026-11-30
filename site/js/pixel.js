(() => {
'use strict';
const $ = (s) => document.querySelector(s);
const DATA = window.SITE_DATA;

// ---------- 像素 V 皮短片（看得到才播，省電） ----------
const VSKINS = [
  ['bipu', 'BIPU'], ['cynia', 'CYNIA'], ['dubi', 'DUBI'], ['mimiri', 'MIMIRI'],
  ['katsucoco', 'KATSUCOCO'], ['omu', 'OMU'], ['lililu', 'LILILU'], ['xiaoe', 'XIAOE'],
  ['matsuri', 'MATSURI'], ['plusone', 'PLUSONE'], ['healing', 'HEALING'], ['sabina', 'SABINA'],
];
{
  const box = $('#vskins');
  const io = new IntersectionObserver((en) => en.forEach((e) => {
    if (e.isIntersecting) e.target.play().catch(() => {}); else e.target.pause();
  }), { threshold: 0.2 });
  for (const [key, title] of VSKINS) {
    const card = document.createElement('div');
    card.className = 'win vskin';
    card.innerHTML = '<div class="win-bar"><span></span><i></i><i></i><i></i></div><div class="win-body"><video class="px" muted loop playsinline preload="metadata"></video></div>';
    card.querySelector('span').textContent = title;
    const v = card.querySelector('video');
    v.src = 'assets/pixel-vids/' + key + '.mp4';
    v.setAttribute('aria-label', title + ' 像素 V 皮動態展示');
    v.addEventListener('error', () => card.remove()); // 沒有這支影片就不顯示
    box.appendChild(card);
    io.observe(v);
  }
}

// ---------- V 皮主介紹：BIPU 在房間裡（透明背景的動作格子圖），可以拖曳、切換表情 ----------
{
  const stage = $('#vhStage'), ch = $('#vhChar'), btns = document.querySelectorAll('#vhBtns button');
  if (stage && ch) {
    const N = 100, FPS = 10, COLS = 10, ROWS = 10, DIR = 'assets/pixel-vids/bipu-room/';
    const urls = {};
    btns.forEach((b) => { const u = DIR + b.dataset.v + '.webp'; urls[b.dataset.v] = u; new Image().src = u; }); // 先載好，切換不會閃
    ch.style.backgroundImage = 'url(' + urls.base + ')';
    let f = 0, last = 0;
    const tick = (now) => {
      if (now - last >= 1000 / FPS) {
        last = now; f = (f + 1) % N;
        ch.style.backgroundPosition = ((f % COLS) / (COLS - 1) * 100) + '% ' + (Math.floor(f / COLS) / (ROWS - 1) * 100) + '%';
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    // 切換表情：換格子圖，動作接著同一格繼續
    btns.forEach((b) => b.addEventListener('click', () => {
      btns.forEach((x) => x.classList.toggle('is-on', x === b));
      ch.style.backgroundImage = 'url(' + urls[b.dataset.v] + ')';
      // 換表情時整隻大動作晃一下（模型本身轉頭幅度很小，用這個補）
      ch.classList.remove('jolt-' + ch.dataset.j); void ch.offsetWidth;
      ch.dataset.j = b.dataset.v; ch.classList.add('jolt-' + b.dataset.v);
    }));
    ch.addEventListener('animationend', () => { ch.classList.remove('jolt-' + ch.dataset.j); });
    // 拖曳
    let on = false, sx, sy, ox, oy;
    ch.addEventListener('pointerdown', (e) => {
      e.preventDefault(); on = true; ch.setPointerCapture(e.pointerId); ch.classList.add('is-drag');
      sx = e.clientX; sy = e.clientY; ox = ch.offsetLeft; oy = ch.offsetTop;
    });
    ch.addEventListener('pointermove', (e) => {
      if (!on) return;
      const W = stage.clientWidth, H = stage.clientHeight;
      const nx = Math.max(0, Math.min(W - ch.offsetWidth, ox + e.clientX - sx));
      const ny = Math.max(0, Math.min(H - ch.offsetHeight, oy + e.clientY - sy));
      ch.style.left = (nx / W * 100) + '%'; ch.style.top = (ny / H * 100) + '%';
    });
    const end = () => { on = false; ch.classList.remove('is-drag'); };
    ch.addEventListener('pointerup', end); ch.addEventListener('pointercancel', end);
  }
}

// ---------- 直播房間作品牆 ----------
let shown = [], lbIndex = 0;
const gallery = $('#gallery'), lb = $('#lightbox');
function renderGallery(filter) {
  shown = DATA.works.filter((w) => filter === 'all' || w.tag.startsWith(filter));
  gallery.innerHTML = '';
  shown.forEach((w, i) => {
    const b = document.createElement('button');
    b.className = 'card';
    b.innerHTML = '<div class="thumb"><span class="room-wrap"><img class="px" loading="lazy" alt=""></span></div><div class="cap"><b></b><small></small></div>';
    const img = b.querySelector('img'), wrap = b.querySelector('.room-wrap');
    img.src = 'assets/works/' + w.file; img.alt = w.title; img.width = w.w; img.height = w.h;
    // 同一個像素比例：寬度依原始像素寬換算（寬的場景佔兩格）
    const wide = w.src[0] > 400 && innerWidth > 600;
    if (wide) b.classList.add('wide');
    wrap.style.width = Math.min(100, w.src[0] / (wide ? 626 : 313) * 100) + '%';
    b.querySelector('b').textContent = w.title;
    b.querySelector('small').textContent = w.tag;
    b.onclick = () => openLb(i);
    gallery.appendChild(b);
  });
}
function openLb(i) {
  lbIndex = (i + shown.length) % shown.length;
  const w = shown[lbIndex];
  $('#lbImg').src = 'assets/works/' + w.file; $('#lbImg').alt = w.title;
  $('#lbCap').textContent = `${w.title}　·　${w.tag}　·　原尺寸 ${w.src[0]}×${w.src[1]}`;
  if (!lb.open) lb.showModal();
}
$('#lbPrev').onclick = () => openLb(lbIndex - 1);
$('#lbNext').onclick = () => openLb(lbIndex + 1);
$('#lbClose').onclick = () => lb.close();
lb.addEventListener('click', (e) => { if (e.target === lb || e.target.tagName === 'FIGURE') lb.close(); });
lb.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') openLb(lbIndex - 1); if (e.key === 'ArrowRight') openLb(lbIndex + 1); });
document.querySelectorAll('.filters .pbtn').forEach((b) => {
  b.onclick = () => {
    document.querySelectorAll('.filters .pbtn').forEach((x) => x.classList.toggle('is-on', x === b));
    renderGallery(b.dataset.f);
  };
});
renderGallery('all');

})();
