'use strict';
// Exercise the bundled local page with synthetic, label-gated IPC responses.
// Real routing and native checks live in the Rust and Go suites.
const fs = require('node:fs'), path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const src = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const labels = Object.fromEntries([...src('src-tauri/src/route_editor.rs').matchAll(/"(\w+)"\s*:\s*t\("([^"]+)"\)/g)].map(m=>[m[1],m[2]]));
assert.equal(Object.keys(labels).length,15);
(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME_BIN || '/usr/bin/chromium', headless:true});
  try {
    for (const lang of ['ru','zh','en','tg','uz','hi','fa']) {
      const dict = lang === 'ru' ? {} : JSON.parse(src('src-tauri/i18n/'+lang+'.json'));
      const text = Object.fromEntries(Object.entries(labels).map(([id,s])=>[id,lang==='ru'?s:dict[s]]));
      for (const [id,label] of Object.entries(text)) assert(label,lang+' missing '+id);
      const page = await browser.newPage({viewport:{width:320,height:420}});
      const errors = [], external = [];
      page.on('pageerror',err=>errors.push(err.message));
      await page.route('**/*', route=>{
        const url = route.request().url();
        if (url === 'https://tauri.localhost/routes.html') return route.fulfill({contentType:'text/html',body:src('dist/routes.html')});
        if (url === 'https://tauri.localhost/routes.js') return route.fulfill({contentType:'application/javascript',body:src('dist/routes.js')});
        external.push(url); return route.abort();
      });
      const supported = lang !== 'uz';
      await page.addInitScript(model=>{
        const calls = window.calls = [];
        window.__TAURI_INTERNALS__ = {invoke:async (cmd,{action,data})=>{
          if (cmd !== 'edit_routes') throw Error('unexpected command');
          calls.push({action,data});
          if (action==='load') return model;
          if (action==='domain') return data==='EXAMPLE.COM' ? 'example.com' : null;
          if (action==='apps') return ['/Applications/Synthetic.app/Contents/MacOS/Synthetic'];
          if (action==='save') { if (window.fail) throw Error('write'); return true; }
          if (action==='close') return;
          throw Error('unexpected action');
        }};
      },{lang,light:lang==='tg',supported,text,sites:['old.example.org'],apps:[],maxApps:32,maxSites:100});
      await page.goto('https://tauri.localhost/routes.html');
      await page.waitForSelector('#sites',{timeout:3000});
      const noOverflow = async () => assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,lang+' overflow');
      await noOverflow();
      assert.equal(await page.getAttribute('html','dir'),lang==='fa'?'rtl':'ltr');
      assert.deepEqual(await page.evaluate(()=>calls.map(c=>c.action)),['load']);
      await page.locator('#host').fill('*.test');
      await page.click('#save');
      assert.equal(await page.textContent('#status'),text.invalid);
      await page.locator('#host').fill('EXAMPLE.COM');
      await page.press('#host','Enter');
      await page.getByText('example.com',{exact:true}).waitFor();
      await page.locator('input[type=checkbox]').first().uncheck();
      await page.click('#apps');
      await noOverflow();
      if (supported) await page.locator('input[type=checkbox]').check();
      else {
        assert.equal(await page.textContent('#status'),text.unavailable);
        assert.equal(await page.evaluate(()=>calls.some(c=>c.action==='apps')),false);
      }
      await page.evaluate(()=>{window.fail=true;});
      await page.click('#save');
      assert.equal(await page.textContent('#status'),text.failure);
      await page.evaluate(()=>{window.fail=false;});
      await page.click('#save');
      assert.equal(await page.textContent('#status'),text.done);
      await noOverflow();
      assert.deepEqual(await page.evaluate(()=>calls.at(-1).data),{sites:['example.com'],apps:supported?['/Applications/Synthetic.app/Contents/MacOS/Synthetic']:[]});
      await page.keyboard.press('Escape');
      assert.equal(await page.evaluate(()=>calls.at(-1).action),'close');
      await page.reload();
      await page.waitForSelector('#cancel');
      if (lang==='en') await page.keyboard.press('Alt+ArrowLeft');
      else await page.click('#cancel');
      assert.deepEqual(await page.evaluate(()=>calls.map(c=>c.action)),['load','close']);
      assert.deepEqual(await page.evaluate(()=>[localStorage.length,sessionStorage.length]),[0,0]);
      assert.deepEqual(errors,[]); assert.deepEqual(external,[]);
      await page.close();
      console.log(lang+' local-only editor, 320px, input, removal, save/retry, Escape and cancel PASS');
    }
  } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
