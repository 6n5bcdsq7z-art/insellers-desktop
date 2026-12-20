const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
 try{
 const page=await browser.newPage({viewport:{width:420,height:760}});
 await page.addInitScript(()=>{
   let state='disconnected';
   window.calls=[];
   window.__TAURI_INTERNALS__={invoke:async cmd=>{
    calls.push(cmd);
    if(cmd==='server_ok')return false;
    if(cmd==='home_state')return state;
    if(cmd==='vpn_connect')state='connected';
    if(cmd==='vpn_disconnect')state='disconnected';
   }};
 });
 await page.route('https://**',r=>r.abort());
 await page.route('https://local.test/',r=>r.fulfill({contentType:'text/html',path:require('path').resolve(__dirname,'../dist/index.html')}));
 await page.goto('https://local.test/');
 const b=page.locator('#local-action');
 await b.waitFor({timeout:4000});
 if(process.argv[2])await page.screenshot({path:process.argv[2]});
 await b.click();
 await page.waitForFunction(()=>document.querySelector('#local-action').textContent==='Остановить',null,{timeout:2000});
 await b.click();
 assert.deepEqual(await page.evaluate(()=>calls.filter(x=>x.startsWith('vpn_'))),['vpn_connect','vpn_disconnect']);
 console.log('PASS offline desktop controls');
 }finally{await browser.close()}
})();
