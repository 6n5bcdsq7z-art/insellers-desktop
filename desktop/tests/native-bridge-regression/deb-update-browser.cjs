'use strict';
// Run with the main fixture path after generating the bridge scripts.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const web = path.resolve(__dirname, '../../../miniapp/static');
const settings = fs.readFileSync(path.join(web, 'index.html'), 'utf8')
  .match(/<main class="page page-settings">[\s\S]*?<\/main>/)[0];

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME_BIN || '/usr/bin/chromium'});
  try {
    const page = await browser.newPage({viewport:{width:320,height:420}});
    const errors = [], commands = [];
    page.setDefaultTimeout(2500);
    page.on('pageerror', err => errors.push(err.stack));
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/app') return route.fulfill({contentType:'text/html',body:'<!doctype html><body>' + settings + '</body>'});
      if (url.pathname === '/__native/check_update') {
        commands.push(JSON.parse(url.searchParams.get('a')).manual);
        return route.fulfill({status:204});
      }
      if (url.pathname.startsWith('/__native/')) return route.fulfill({status:204});
      if (url.pathname === '/app/desktop/latest.json') errors.push('generic Linux offer queried by page');
      return route.abort();
    });
    await page.goto('https://vpn.insellers.su/app');
    await page.addScriptTag({path:process.argv[2]+'.deb.js'});
    for (const script of ['dialog','settings','update']) {
      await page.addScriptTag({path:path.join(web, 'js', script+'.js')});
    }
    const emit = (name, detail) => page.evaluate(([name,detail]) =>
      window.dispatchEvent(new CustomEvent(name,{detail})), [name,detail]);
    const ask = async () => {
      const request = page.waitForRequest('**/__native/check_update?*');
      await page.locator('#st-check-update span').click();
      await request;
    };
    assert.equal(await page.evaluate(() => window.InsellersNative.getVersion()), '1.0.192');
    assert.equal(await page.locator('#upd-bar').count(),0);
    await ask();
    await emit('ins:update-progress', {stage:'error', msg:'unsupported'});
    assert.equal(await page.locator('#st-check-update small').textContent(), 'DEB · Недоступно');
    assert.equal(await page.locator('.dlg-ov').count(),0);
    await ask();
    await emit('ins:update', {version:'1.0.193'});
    assert.match(await page.locator('.dlg-t').textContent(), /1\.0\.193/);
    await page.keyboard.press('Alt+ArrowLeft');
    await page.locator('.dlg-ov').waitFor({state:'detached'});
    assert.deepEqual(commands,[false,false]);
    await ask();
    await emit('ins:update', {version:'1.0.194'});
    const install = page.waitForRequest('**/__native/check_update?*');
    await page.locator('.dlg-ok').click();
    await install;
    await emit('ins:update-progress',{stage:'download',pct:42});
    assert(await page.locator('#st-check-update').isDisabled());
    assert.equal(await page.evaluate(() => window.__INS_UPDATING), true);
    await emit('ins:update-progress',{stage:'error'});
    assert(await page.locator('#st-check-update').isEnabled());
    assert.equal(await page.evaluate(() => window.__INS_UPDATING), false);
    assert.deepEqual(commands,[false,false,false,true]);
    assert.deepEqual(errors,[]);
    console.log('DEB unsupported, compatible offer, Back, confirmation, progress and retry PASS');
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
