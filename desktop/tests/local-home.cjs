const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/chromium'});
 try{
 for(const status of [503,401,403]){
 const page=await browser.newPage({viewport:{width:420,height:800},locale:'ru-RU'});
 await page.addInitScript(status=>{
  window.calls=[];
  window.InsellersNative={getToken:()=> 'fixture',getVersion:()=> '1',getPlatform:()=> 'desktop',isApp:()=>true,
    getVpnState:()=> 'disconnected',hasVpn:()=>true,connect:()=>calls.push('connect'),log:()=>{}};
  window.__TAURI_INTERNALS__={invoke:async cmd=>{
   calls.push(cmd);
   if(cmd==='server_ok')return false;
   if(cmd==='home_available')return true;
   if(cmd==='home_account')return [status,'{}'];
  }};
 },status);
 await page.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(u.hostname!=='test.invalid'||u.pathname.startsWith('/api/'))return r.abort();
  if(!require('fs').existsSync(path.resolve(__dirname,'../target/local-home/ui','.'+u.pathname)))return r.abort();
  return r.fulfill({path:path.resolve(__dirname,'../target/local-home/ui','.'+u.pathname)});
 });
 await page.goto('https://test.invalid/index.html');
 await page.waitForURL('**/home.html?app=desktop',{timeout:5000});
 await page.waitForFunction(()=>calls.includes('home_account'),null,{timeout:3000});
 await page.waitForTimeout(600);
 assert.equal(await page.evaluate(()=>calls.includes('connect')),false);
 if(!await page.locator('.login-ov').isVisible())await page.locator('#btn-connect').click({timeout:2500});
 assert.equal(await page.evaluate(()=>calls.filter(c=>c==='connect').length),status===503?1:0);
 await page.close();
 }
 console.log('PASS local startup, explicit connect, 401/403 stop');
 }finally{await browser.close()}
})();
