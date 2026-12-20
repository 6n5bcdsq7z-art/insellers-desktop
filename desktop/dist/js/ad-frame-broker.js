(function () {
  'use strict';
  // Candidate for a separately provisioned advertising origin. Not loaded by
  // index.html: vendor/device compatibility must precede per-provider rollout.
  var CHANNEL = 'ins-ad-isolated-v1';
  var PROVIDERS = { gigapub:['app'], onclicka:['spot'], monetag:['zone'], bitvex:['app'] };
  function record(value) { return value && typeof value === 'object' && !Array.isArray(value); }
  function origin(value) {
    try { var u=new URL(value);return u.protocol==='https:'&&u.origin===value&&!u.username&&!u.password?value:''; }
    catch (_) { return ''; }
  }
  function cleanProvider(value) {
    if(!record(value)||!Object.prototype.hasOwnProperty.call(PROVIDERS,value.id))throw new Error('unsupported_provider');
    var out={id:value.id};
    PROVIDERS[value.id].forEach(function(key){
      var text=String(value[key] == null?'':value[key]);
      if(!/^[a-zA-Z0-9_-]{1,120}$/.test(text))throw new Error('invalid_provider');out[key]=text;
    });
    // Only GigaPub's existing one-view postback tag is needed by its SDK. The
    // application token, signed Telegram initData and client-view ticket stay out.
    if(value.id==='gigapub'&&value.pb===true){
      if(typeof value._tok!=='string'||!/^[a-zA-Z0-9_.:-]{1,512}$/.test(value._tok))throw new Error('invalid_postback_tag');
      out.pb=true;out._tok=value._tok;
    }
    return out;
  }
  function exact(value,keys) { return record(value)&&Object.keys(value).every(function(k){return keys.indexOf(k)>=0;}); }
  function session() { var a=new Uint8Array(24);crypto.getRandomValues(a);return Array.from(a,function(v){return v.toString(16).padStart(2,'0');}).join(''); }
  window.INS_ISOLATED_AD_CONTEXT=function(provider,started,settings){
    var host=origin(settings&&settings.origin), own=origin(location.origin), p=cleanProvider(provider);
    if(!host||!own||new URL(host).hostname===new URL(own).hostname)throw new Error('separate_https_origin_required');
    var nonce=session(),frame=document.createElement('iframe'),settled=false,launched=false,shown=false,resolve,reject;
    var timer,loads=0,expectedHow=p.id==='gigapub'&&p.pb?'server':'client';
    frame.src=host+'/ad-isolated-frame.html#'+new URLSearchParams({parent:own,session:nonce}).toString();
    frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-forms allow-popups');
    frame.allow='autoplay; fullscreen';frame.referrerPolicy='no-referrer';frame.title='Рекламный ролик';
    frame.style.cssText='position:fixed;inset:0;width:100%;height:100%;border:0;z-index:2147482500;background:transparent;opacity:0;pointer-events:none';
    frame.setAttribute('aria-hidden','true');
    function finish(error,how){
      if(settled)return;settled=true;clearTimeout(timer);window.removeEventListener('message',receive);frame.remove();
      if(error)reject(error);else resolve(how);
    }
    function receive(e){
      var d=e.data;
      if(settled||e.origin!==host||e.source!==frame.contentWindow||!record(d)||d.channel!==CHANNEL||d.session!==nonce)return;
      if(d.kind==='ready'&&!launched&&exact(d,['channel','session','kind'])){
        launched=true;frame.contentWindow.postMessage({channel:CHANNEL,session:nonce,kind:'run',provider:p},host);
      }else if(d.kind==='started'&&launched&&!shown&&exact(d,['channel','session','kind'])){
        shown=true;frame.style.opacity='1';frame.style.pointerEvents='auto';frame.removeAttribute('aria-hidden');
        try{if(started)started();}catch(_){finish({nofill:true,error:true});}
      }else if(d.kind==='done'&&launched&&exact(d,['channel','session','kind','how'])&&d.how===expectedHow){
        finish(null,d.how);
      }else if(d.kind==='error'&&launched&&exact(d,['channel','session','kind','reason'])&&['closed','nofill','network','error'].indexOf(d.reason)>=0){
        finish(d.reason==='closed'?{closed:true}:d.reason==='error'?{error:true}:
          d.reason==='network'?{nofill:true,timeout:'network'}:{nofill:true});
      }
    }
    frame.addEventListener('load',function(){if(++loads>1)finish({nofill:true,timeout:'navigation'});});
    var promise=new Promise(function(res,rej){resolve=res;reject=rej;});
    timer=setTimeout(function(){finish({nofill:true,timeout:'show'});},65000);
    window.addEventListener('message',receive);document.body.appendChild(frame);
    return {promise:promise,stop:function(){finish({cancelled:true,closed:true});}};
  };

  // On the dedicated origin, bootstrap before ads.js and before any vendor code.
  // No bridge/auth/Telegram objects are copied from the parent.
  window.INS_ISOLATED_AD_BOOTSTRAP=function(){
    if(window.top===window.self)throw new Error('frame_required');
    var args=new URLSearchParams(location.hash.slice(1)),peer=origin(args.get('parent')),nonce=args.get('session');
    if(peer!=='https://vpn.insellers.su'||new URL(peer).hostname===location.hostname||!/^[a-f0-9]{48}$/.test(nonce||''))throw new Error('invalid_parent');
    var run=null,launched=false,ready=false,finished=false,expectedHow='client';
    function signal(kind,data){
      if(finished||!ready)return;
      var out={channel:CHANNEL,session:nonce,kind:kind};
      if(kind==='done'){if(!launched||!data||data.how!==expectedHow)return;out.how=data.how;finished=true;}
      else if(kind==='error'){
        if(!launched)return;var e=data&&data.error;
        out.reason=e&&e.closed?'closed':e&&e.timeout?'network':e&&e.nofill===true&&!e.error?'nofill':'error';finished=true;
      }
      else if(kind!=='ready'&&!(kind==='started'&&launched))return;
      parent.postMessage(out,peer);
    }
    window.addEventListener('message',function(e){
      var d=e.data;
      if(finished||launched||!ready||e.origin!==peer||e.source!==parent||!exact(d,['channel','session','kind','provider'])
          ||d.channel!==CHANNEL||d.session!==nonce||d.kind!=='run')return;
      var p;try{p=cleanProvider(d.provider);}catch(_){return;}
      launched=true;expectedHow=p.id==='gigapub'&&p.pb?'server':'client';run(p);
    });
    window.__INS_AD_FRAME=true;
    window.__INS_ISOLATED_AD={signal:signal,ready:function(callback){if(ready)return;run=callback;ready=true;signal('ready');}};
  };
})();
