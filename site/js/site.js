// 各頁共用
(() => {
'use strict';
// 聯絡方式：之後填入，例如 { label: 'Email', url: 'mailto:...' }、{ label: 'X', url: 'https://x.com/...' }
const ICONS = {
  // 信封（通用圖示）
  mail: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3 5h18a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm1 2.3V17h16V7.3l-8 5.4-8-5.4ZM5.2 7 12 11.6 18.8 7H5.2Z"/></svg>',
  // X 標誌
  x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M17.75 3h3.07l-6.7 7.66L22 21h-6.17l-4.83-6.32L5.47 21H2.4l7.17-8.2L2 3h6.33l4.37 5.77L17.75 3Zm-1.08 16.2h1.7L7.4 4.73H5.58L16.67 19.2Z"/></svg>',
};
const CONTACTS = [
  { icon: 'mail', label: 'Gmail', sub: 'ruru100285@gmail.com', url: 'mailto:ruru100285@gmail.com' },
  { icon: 'x', label: '本帳', sub: 'X @y_ruru100285', url: 'https://x.com/y_ruru100285' },
  { icon: 'x', label: 'VTuber 互動帳', sub: 'X @ArteVorona', url: 'https://x.com/ArteVorona' },
];
document.querySelectorAll('.contact-links').forEach((box) => {
  if (!CONTACTS.length) box.innerHTML = '<span class="todo">聯絡方式準備中</span>';
  for (const c of CONTACTS) {
    const a = document.createElement('a');
    a.href = c.url;
    a.innerHTML = '<i class="ico">' + (ICONS[c.icon] || '') + '</i><span class="txt"><b></b><small></small></span>';
    a.querySelector('b').textContent = c.label;
    a.querySelector('small').textContent = c.sub || '';
    if (/^https?:/.test(c.url)) { a.target = '_blank'; a.rel = 'noopener'; }
    box.appendChild(a);
  }
});

// 頁首按鈕固定大小：抵銷瀏覽器的放大縮小（Ctrl + 滾輪）
const STEPS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5];
const bar = document.querySelector('.topbar');
function keepBar() {
  if (!bar || !innerWidth || innerWidth < 760 || matchMedia('(pointer: coarse)').matches) { if (bar) bar.style.zoom = ''; return; }
  const raw = outerWidth / innerWidth;
  const z = STEPS.reduce((a, b) => (Math.abs(b - raw) < Math.abs(a - raw) ? b : a), 1);
  bar.style.zoom = z === 1 ? '' : String(1 / z);
}
keepBar();
addEventListener('resize', keepBar);
})();
