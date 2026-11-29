(() => {
'use strict';
const $ = (s) => document.querySelector(s);
const DATA = window.SITE_DATA;

// ---------- 直播小房間 ----------
const canvas = $('#roomCanvas'), sayForm = $('#sayForm'), sayInput = $('#sayInput');
let room = null;
// 依畫面寬度選整數倍放大，像素才不會糊
function bestZoom() {
  const avail = $('.room-demo').clientWidth - (window.innerWidth > 960 ? 410 : 0);
  return Math.max(1, Math.min(3, Math.floor(avail / 266)));
}
function openSay() { sayForm.hidden = false; sayInput.value = ''; sayInput.focus(); if (room) room.setTyping(true); }
function closeSay() { sayForm.hidden = true; if (room) { room.setTyping(false); room.focus(); } }
sayForm.addEventListener('submit', (e) => { e.preventDefault(); const t = sayInput.value.trim(); if (t && room) room.say(t); closeSay(); });
sayInput.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSay(); });
sayInput.addEventListener('blur', () => { if (!sayForm.hidden) closeSay(); });

window.createRoom(canvas, {
  data: DATA.room,
  zoom: bestZoom(),
  lines: ['安安你好啊', '歡迎來到我的房間！', '今天要聊什麼呢？'],
  onEnter: openSay,
  onZoomButton: () => room.setZoom(room.zoom >= bestZoom() ? 1 : room.zoom + 1),
}).then((r) => {
  room = r;
  $('#roomLoading').remove();

  // 點一下才開始：讓大家知道這是可以玩的
  const cover = $('#playCover');
  cover.hidden = false;
  cover.addEventListener('click', () => {
    cover.remove();
    room.focus();
    room.say('歡迎光臨！用方向鍵走走看～');
  });
  // 視窗大小或瀏覽器縮放改變時重新對齊像素
  window.addEventListener('resize', () => room.setZoom(bestZoom()));
}).catch((err) => { $('#roomLoading').textContent = '小房間載入失敗：' + err.message; });

// ---------- 仿 YouTube 聊天室 ----------
const list = $('#chatList');
const VIEWERS = [
  { name: '小麥', color: '#ef6c00' }, { name: '布丁今天也很甜', color: '#8e24aa', role: 'member' },
  { name: '路過的貓', color: '#00897b' }, { name: 'Momo', color: '#d81b60', role: 'member' },
  { name: '夜貓子', color: '#3949ab' }, { name: '阿鴨', color: '#f9a825' }, { name: '草莓牛奶', color: '#e53935' },
  { name: 'Ken', color: '#43a047', role: 'mod' }, { name: '星星糖', color: '#5e35b1' }, { name: '小熊軟糖', color: '#6d4c41' },
];
const CHAT = ['晚安～', '房間好可愛', '是像素畫耶', '床看起來好好睡', '8888', '今天也來了！', '鋼琴可以彈嗎', '小熊好可愛',
  '這個房間好溫暖', '剛下班 來報到', 'www', '想要這種房間', '走路好可愛', '愛心好多 草'];
const CMDS = ['!愛心', '!愛心', '!愛心', '!打招呼', '!加油'];
const SC = [['blue', 'NT$30', '主播加油！'], ['yellow', 'NT$75', '房間太可愛了 !愛心'], ['pink', 'NT$150', '晚安～今天辛苦了 !加油']];
const initial = (n) => [...n][0].toUpperCase();
function addMsg(v, text) {
  const row = document.createElement('div');
  row.className = 'yt-msg';
  const av = document.createElement('span'); av.className = 'av'; av.style.background = v.color; av.textContent = initial(v.name);
  const body = document.createElement('div'); body.className = 'yt-body';
  const name = document.createElement('span');
  name.className = 'yt-name' + (v.role ? ' ' + v.role : '');
  name.textContent = v.name;
  body.appendChild(name);
  if (v.role === 'mod') { const b = document.createElement('span'); b.className = 'badge'; b.textContent = '🔧'; body.appendChild(b); }
  if (v.role === 'member') { const b = document.createElement('span'); b.className = 'badge'; b.textContent = '🌟'; body.appendChild(b); }
  const t = document.createElement('span'); t.className = 'yt-text' + (/^\s*!/.test(text) ? ' cmd' : ''); t.textContent = text;
  body.appendChild(t);
  row.append(av, body);
  push(row);
}
function addSuperChat(v, [cls, amount, text]) {
  const el = document.createElement('div');
  el.className = 'yt-sc ' + cls;
  el.innerHTML = '<div class="sc-top"><span class="av"></span><div><b></b><em></em></div></div><div class="sc-msg"></div>';
  el.querySelector('.av').style.background = v.color; el.querySelector('.av').textContent = initial(v.name);
  el.querySelector('b').textContent = v.name; el.querySelector('em').textContent = amount;
  el.querySelector('.sc-msg').textContent = text;
  push(el);
}
function push(el) {
  const atBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 40;
  list.appendChild(el);
  while (list.children.length > 100) list.firstChild.remove();
  if (atBottom) list.scrollTop = list.scrollHeight;
}
{
  const s = document.createElement('div'); s.className = 'yt-sys';
  s.textContent = '歡迎來到直播聊天室！這是模擬聊天室，觀眾的指令會讓左邊的小房間有反應。';
  list.appendChild(s);
}
let chatOn = false;
new IntersectionObserver((en) => { chatOn = en[0].isIntersecting; }).observe(list);
function fakeViewer() {
  if (chatOn && room) {
    const v = VIEWERS[Math.floor(Math.random() * VIEWERS.length)];
    if (Math.random() < 0.06) {
      const sc = SC[Math.floor(Math.random() * SC.length)];
      addSuperChat(v, sc); room.handleChat(v.name, sc[2]);
    } else {
      const text = Math.random() < 0.45 ? CMDS[Math.floor(Math.random() * CMDS.length)] : CHAT[Math.floor(Math.random() * CHAT.length)];
      addMsg(v, text); room.handleChat(v.name, text);
    }
  }
  setTimeout(fakeViewer, 1800 + Math.random() * 3400);
}
setTimeout(fakeViewer, 1200);
const ME = { name: '你', color: '#7e57c2', role: 'me' };
function send(text) {
  text = text.trim(); if (!text) return;
  addMsg(ME, text);
  list.scrollTop = list.scrollHeight;
  if (room) room.handleChat('你', text, 1);
}
const input = $('#chatInput');
input.addEventListener('input', () => { $('#chatCount').textContent = input.value.length + '/200'; });
$('#chatForm').addEventListener('submit', (e) => { e.preventDefault(); send(input.value); input.value = ''; $('#chatCount').textContent = '0/200'; });
document.querySelectorAll('.yt-chips button').forEach((b) => { b.onclick = () => send(b.dataset.cmd); });
})();
