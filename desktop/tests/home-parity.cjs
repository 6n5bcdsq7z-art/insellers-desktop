const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:'/usr/bin/chromium'});
 try{
 let baseline;
 for(const mode of ['site','local','offline']){
 const page=await browser.newPage({locale:'ru-RU',viewport:{width:420,height:800}});
 const root=mode==='site'?'../../insellers-vpn-app/miniapp/static':'target/local-home/ui';
 const response=[mode==='offline'?503:200,JSON.stringify({subscription:{is_active:true,expires_ts:1924992000}})];
 await page.addInitScript(response=>{
 window.__TAURI_INTERNALS__={invoke:async()=>response};
 window.InsellersNative={getToken:()=> 'fixture',getPlatform:()=> 'desktop',isApp:()=>true,hasVpn:()=>true,getVpnState:()=> 'disconnected',getPref:()=>'',getVersion:()=> '1',log:()=>{}};
 },response);
 await page.route('**/*',r=>{
 const u=new URL(r.request().url());
 if(u.hostname!=='test.invalid')return r.abort();
 const file=path.join(root,u.pathname==='/'?'index.html':u.pathname);
 if(fs.existsSync(file)&&fs.statSync(file).isFile())return r.fulfill({path:file});
 if(u.pathname==='/api/me')return r.fulfill({status:response[0],body:response[1]});
 return r.fulfill({status:503,body:'{}'});
 });
 await page.goto('https://test.invalid/'+(mode==='site'?'':'home.html')+'?app=desktop');
 await page.waitForTimeout(1400);
 const boxes=[];
 for(const id of ['#home-protocol','#home-access','#btn-connect']){
 const el=page.locator(id);
 assert(await el.isVisible(),id);
 boxes.push(await el.boundingBox());
 }
 if(process.argv[2])await page.screenshot({path:process.argv[2]+'/'+mode+'.png',animations:'disabled'});
 if(mode==='site')baseline=boxes;
 if(mode==='local')assert.deepEqual(boxes,baseline);
 await page.locator('#home-protocol').click({timeout:2000});
 assert.equal(await page.locator('.sheet-proto.is-open').count(),1);
 console.log('PASS',mode);
 await page.close();
 }
 }finally{await browser.close()}
})();
