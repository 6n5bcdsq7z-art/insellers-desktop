'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('assert');
const source=fs.readFileSync(process.argv[2],'utf8');
function setup(origin,child=false){const timers=[],intervals=[],location={origin,host:new URL(origin).host,href:origin+'/app'};
 const document={visibilityState:'visible',readyState:'complete',title:'',body:{innerText:''},getElementById:()=>({}),addEventListener:()=>{}};
 const ctx={window:{},location,document,URL,navigator:{userActivation:{isActive:true}},sessionStorage:{getItem:()=>null,setItem:()=>{},removeItem:()=>{}},performance:{getEntriesByType:()=>[]},setTimeout:(f,ms)=>{if(ms===85)timers.push(f)},setInterval:f=>intervals.push(f),Date,JSON,encodeURIComponent,CustomEvent:class{constructor(type,options){this.type=type;this.detail=options.detail;}}};
 ctx.window.self=ctx.window;ctx.window.top=child?{}:ctx.window;
 const listeners = new Map();
 ctx.window.addEventListener=(name,fn)=>listeners.set(name,fn);
 ctx.window.dispatchEvent=event=>listeners.get(event.type)?.(event);ctx.window.open=()=>{};vm.createContext(ctx);vm.runInContext(source,ctx);return{ctx,location,intervals,drain:()=>{while(timers.length)timers.shift()()}};}
let n=0;
for(const origin of ['https://ads.example','http://vpn.insellers.su','https://vpn.insellers.su:444']){const s=setup(origin);assert.strictEqual(s.ctx.window.InsellersNative,undefined);assert.equal(s.intervals.length,0);n++;}
for(const origin of ['https://vpn.insellers.su','https://ads.example']){const s=setup(origin,true);assert.strictEqual(s.ctx.window.InsellersNative,undefined);assert.equal(s.intervals.length,0);n++;}
const s=setup('https://vpn.insellers.su'),bridge=s.ctx.window.InsellersNative;
assert(bridge);assert.equal(bridge.getToken(),'fixture.token.value');n++;
assert.equal(typeof bridge.getDiag,'function','Desktop must expose actual path_now to the shared protocol confirmation');n++;
bridge.openLocalRoutes({sites:['example.test'],apps:['not-a-local-input']}); s.drain();
assert.equal(new URL(s.location.href,'https://vpn.insellers.su').searchParams.get('a'),'{}');
assert.equal(bridge.saveLocalRoutes,undefined); assert.equal(bridge.getLocalRoutes,undefined);
const cases=[['openLocalRoutes','open_local_routes',[]],['disconnect','vpn_disconnect',[]],['connect','vpn_connect',[]],['login','login',[]],['setToken','set_token',['fixture.token.value']],['checkUpdate','check_update',[]],['setPref','set_pref',['reconnect',true]],['setTheme','set_theme',['light']],['setLang','set_lang',['en']],['probe','probe',[]],['probeFunnel','probe_funnel',[]],['probeVariants','probe_variants',[]],['probeVariantsBackground','probe_variants_background',[]]];
let nonce=null;
for(const [method,cmd,args]of cases){bridge[method](...args);s.drain();const u=new URL(s.location.href,'https://vpn.insellers.su');assert.equal(u.pathname,'/__native/'+cmd);assert(/^[0-9a-f]{64}$/.test(u.searchParams.get('n')));if(nonce===null)nonce=u.searchParams.get('n');assert.equal(u.searchParams.get('n'),nonce);assert.doesNotThrow(()=>JSON.parse(u.searchParams.get('a')));n++;}
s.intervals[0]();s.drain();assert.equal(new URL(s.location.href,'https://vpn.insellers.su').pathname,'/__native/page_alive');assert.equal(new URL(s.location.href,'https://vpn.insellers.su').searchParams.get('n'),nonce);n++;
const states=JSON.parse(fs.readFileSync(process.argv[2]+'.status.json','utf8'));
const expected=['','','naive','','tuic','','tuic\";window.pwned=1;//'];
assert.equal(states.length,expected.length);
for(let i=0;i<states.length;i++){vm.runInContext(states[i],s.ctx);const before=s.location.href;const diag=JSON.parse(bridge.getDiag());assert.deepEqual(Object.keys(diag),['path_now']);assert.equal(diag.path_now,expected[i]);assert.equal(s.location.href,before);assert.equal(s.ctx.window.pwned,undefined);n++;}
console.log(n+' actual-generated bridge/origin/watchdog checks PASS');

const device = setup('https://vpn.insellers.su').ctx.window;
const picker = device.InsellersNative;
const emit = (type,detail) => device.dispatchEvent({type,detail});
picker.probeVariants();
assert.equal(picker.getProbeStage(),'subscription');
emit('ins:probe-stage','sites');
emit('ins:device-samples',[{key:'tuic',complete:true,ok:true}]);
assert.equal(JSON.parse(picker.getProbeResults())[0].key,'tuic');
assert.equal(picker.getProbeStage(),'sites');
picker.probeVariants();
emit('ins:protocol-probe',{reason:'busy'});
assert.equal(JSON.parse(picker.getProbeResults()).length,1);
emit('ins:device-samples',[{key:'naive',complete:true,ok:false}]);
emit('ins:protocol-probe',{reason:'upload'});
assert.equal(picker.getProbeStage(),'');
assert.equal(JSON.parse(picker.getProbeResults()).length,2);
console.log('PASS streaming and report failure');
device.__INS_VPN = 'connected';
device.__INS_TRAFFIC = {at:Date.now(),data:[123,456,789]};
assert.deepEqual(JSON.parse(picker.getTunnelSessionTraffic()), [123,456,789]);
device.__INS_TRAFFIC.at -= 10000;
assert.equal(picker.getTunnelSessionTraffic(),'');
emit('ins:vpn',{state:'disconnected'});
assert.equal(device.__INS_TRAFFIC,null);
console.log('PASS desktop traffic bridge and stale session cleanup');

let backCount = 0;
s.ctx.history = {state:null, back(){backCount++;}};
const key = (k, options={}) => s.ctx.window.dispatchEvent({type:'keydown',isTrusted:true,key:k,preventDefault(){},...options});
key('BrowserBack');
assert.equal(backCount,0,'root never returns to splash/login');
s.ctx.history.state={insDialog:true}; key('BrowserBack');
s.ctx.history.state={insSheet:1}; key('ArrowLeft',{altKey:true});
s.ctx.history.state={insPage:'speed'}; key('[',{metaKey:true});
key('ArrowLeft'); key('BrowserBack',{repeat:true}); key('BrowserBack',{isTrusted:false});
assert.equal(backCount,3);
console.log('PASS desktop back shortcuts respect app history and root');
