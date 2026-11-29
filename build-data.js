// 把作品清單和小房間資料打包成 site/js/data.js
// 這樣直接雙擊開 html（file://）也能用：瀏覽器不准 file:// 頁面 fetch 本機檔案，也不准讀取本機圖片的像素
// 用法：node build-data.js（換了 site/assets/room 或 works.json 之後跑一次）
const fs = require('fs');
const path = require('path');
const SITE = path.join(__dirname, 'site');
const A = (p) => path.join(SITE, 'assets', p);
const dataUri = (f) => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64');

const works = JSON.parse(fs.readFileSync(A('works.json'), 'utf8'));
const room = {
  theme: JSON.parse(fs.readFileSync(A('room/theme.json'), 'utf8')),
  map: JSON.parse(fs.readFileSync(A('room/map.json'), 'utf8')),
  images: {
    room: dataUri(A('room/room.png')),
    player: dataUri(A('room/player.png')),
    foreground: fs.existsSync(A('room/foreground.png')) ? dataUri(A('room/foreground.png')) : null,
    extra: {},
  },
};
// 家具互動用到的圖（例如睡覺圖）
for (const h of room.theme.hotspots || []) {
  if (h.sleepImage) room.images.extra[h.sleepImage] = dataUri(A('room/' + h.sleepImage));
}
const out = '// 自動產生，請勿手改：node build-data.js\n'
  + 'window.SITE_DATA = ' + JSON.stringify({ works: works.works, room }) + ';\n';
fs.writeFileSync(path.join(SITE, 'js', 'data.js'), out);
console.log('site/js/data.js', (out.length / 1024).toFixed(0) + 'KB');
