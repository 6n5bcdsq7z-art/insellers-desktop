const fs = require('node:fs');
const assert = require('node:assert/strict');
const hash = data => require('node:crypto').createHash('sha256').update(data).digest('hex');
process.chdir(require('node:path').resolve(__dirname, '..'));
const read = path => fs.readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
const html = read('dist/index.html');
const logo = html.match(/<svg class="splash-brand"[\s\S]*?<\/svg>/)[0];
const eye = html.split('<!-- android-eye -->')[1].split('<!-- end-eye -->')[0];
assert.equal(hash(fs.readFileSync('src-tauri/app-icon.png')), '2d81dbca93210aa2dd5154e33a7f493629a1a8203ea3cf5d1f0afe3ef2d2191a');
assert.equal(hash(logo + eye), '190506ceafa66be01277132b46512d6682f016d2e03bb83bf41c66c1ece2547f');
const source = '../android/app/src/main/assets/splash.html';
if (fs.existsSync(source)) {
  const android = read(source);
  assert(android.includes(logo) && android.includes(eye));
  const artwork = Buffer.from(logo.match(/data:image\/webp;base64,([^"]+)/)[1], 'base64');
  assert(artwork.equals(fs.readFileSync('../miniapp/static/img/shield.webp')));
}
assert.equal(hash(fs.readFileSync('src-tauri/tray.png')), 'c4225495bced6c3afa410ec6a507c1ded87e4e1cac71ef0b12dc5f52fd0365c1');
assert(read('src-tauri/src/main.rs').includes('include_bytes!("../tray.png")'));
