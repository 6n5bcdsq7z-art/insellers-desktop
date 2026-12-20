(function () {
  'use strict';
  var KEY = 'ins-house-completed-attempt';
  var ACTIVE = 'ins-house-started-attempt';
  function uuid() { return crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g,function(c){return(c^crypto.getRandomValues(new Uint8Array(1))[0]&15>>c/4).toString(16);}); }
  function request(action, id, headers) {
    var ctl = new AbortController(), timer;
    var timeout=new Promise(function(_,reject){timer=setTimeout(function(){ctl.abort();reject({house:true,timeout:true});},4000);});
    var job=fetch('/api/ads/house/' + action, {method:'POST',headers:Object.assign({'Content-Type':'application/json'},headers),
      body:JSON.stringify({request_id:id}),signal:ctl.signal}).then(async function (r) {
        var d;
        try { d = await r.json(); }
        catch (error) {
          if (r.ok) throw {house:true, invalidResponse:true};
        }
        if (!r.ok) throw { house:true, status:r.status, message:d && d.detail };
        return d;
      });
    return Promise.race([job,timeout]).finally(function () { clearTimeout(timer); });
  }
  function saved(id) { try { if (id) sessionStorage.setItem(KEY,id); else sessionStorage.removeItem(KEY); } catch (e) {} }
  window.INS_HOUSE_VIDEO = function (config, headers, hooks) {
    var sharedLoading = hooks && hooks.sharedLoading;
    var connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    // effectiveType includes RTT, so a fast VPN may still be labelled "3g".
    // Preserve HD unless the user requests savings or bandwidth is truly low.
    var lowData = connection && (connection.saveData || /^(slow-2g|2g)$/.test(connection.effectiveType || '') ||
      (connection.downlink > 0 && connection.downlink < 1.5));
    var mediaUrl = lowData && config.low_url ? config.low_url : config.url;
    var id = uuid(), pending = null;
    try { pending = sessionStorage.getItem(KEY);id=sessionStorage.getItem(ACTIVE)||id; } catch (e) {}
    if (pending && /^[0-9a-f-]{36}$/.test(pending)) id = pending;
    var box = document.createElement('div'), video = document.createElement('video');
    if (config.low_url && video.canPlayType && !video.canPlayType('video/mp4; codecs="avc1.64001f"')) mediaUrl=config.low_url;
    var stop, cancelled = false, completing = false, resolved = false, finished = !!pending;
    box.style.cssText='position:fixed;inset:0;z-index:2147482600;background:#000;display:flex;align-items:center;justify-content:center;color:#f3d58a;font:inherit';
    if (sharedLoading) box.style.visibility = 'hidden';
    // The same compact gold toolbar as the commercial player; reward text is server-confirmed.
    var BTN='box-sizing:border-box;height:36px;min-width:36px;display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:0 11px;border-radius:18px;background:rgba(0,0,0,.6);border:1px solid rgba(243,213,138,.45);color:#f3d58a;font:600 12.5px/1 system-ui,-apple-system,Roboto,sans-serif;white-space:nowrap;flex:none;cursor:pointer;-webkit-tap-highlight-color:transparent';
    var SV='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" stroke="none"/>';
    var ICO_OFF=SV+'<path d="M17 9l5 6M22 9l-5 6"/></svg>',ICO_ON=SV+'<path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>';
    var bar=document.createElement('div');bar.style.cssText='position:absolute;top:0;left:0;right:0;padding:calc(env(safe-area-inset-top,0px) + 10px) 12px 14px;display:flex;align-items:center;gap:6px;background:linear-gradient(rgba(0,0,0,.7),rgba(0,0,0,0))';
    var label=document.createElement('span');label.textContent=sharedLoading?'':'Загружаем ролик…';label.style.cssText=BTN+';flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;justify-content:flex-start;cursor:default;margin-right:auto';
    var sound=document.createElement('button');sound.type='button';sound.style.cssText=BTN+';padding:0';sound.innerHTML=ICO_OFF;sound.setAttribute('aria-label','Включить звук');sound.setAttribute('aria-pressed','false');
    var close=document.createElement('button');close.type='button';close.textContent='✕';close.setAttribute('aria-label','Закрыть');close.style.cssText=BTN+';padding:0;color:#ddd;border-color:rgba(255,255,255,.35);font-size:16px';
    var progress=document.createElement('div');progress.style.cssText='position:absolute;left:12px;right:12px;bottom:6px;height:2px;border-radius:1px;background:rgba(243,213,138,.18);overflow:hidden';
    var fill=document.createElement('div');fill.style.cssText='height:100%;width:0;background:#f3d58a;transition:width .3s linear';progress.appendChild(fill);
    var play=document.createElement('button');play.type='button';play.textContent='Воспроизвести';play.style.cssText=BTN+';display:none;position:absolute;bottom:calc(env(safe-area-inset-bottom,0px) + 24px);height:auto;min-height:44px;white-space:normal;max-width:calc(100% - 24px);padding:12px 24px';
    video.style.cssText='width:100%;height:100%;object-fit:contain';
    video.muted=true;video.defaultMuted=true;video.setAttribute('muted','');video.playsInline=true;video.setAttribute('playsinline','');video.preload='metadata';video.controls=false;video.disablePictureInPicture=true;
    sound.onclick=function(){video.muted=!video.muted;sound.innerHTML=video.muted?ICO_OFF:ICO_ON;sound.setAttribute('aria-label',video.muted?'Включить звук':'Отключить звук');sound.setAttribute('aria-pressed',String(!video.muted));};
    bar.appendChild(label);bar.appendChild(sound);bar.appendChild(close);bar.appendChild(progress);box.appendChild(video);box.appendChild(bar);box.appendChild(play);document.body.appendChild(box);
    var startTime=0,lastWall=0,lastVideo=0,watched=0,furthest=0,ready=null,loadTimer=null,grant=null;
    var promise = new Promise(function (resolve,reject) {
      function cleanup() { resolved=true;clearTimeout(loadTimer);video.pause();video.removeAttribute('src');video.load();document.removeEventListener('visibilitychange',visibility);box.remove(); }
      function finishGrant(){if(resolved)return;cleanup();resolve(grant);}
      function forgetActive(forId) {try{if(sessionStorage.getItem(ACTIVE)===(forId||id))sessionStorage.removeItem(ACTIVE);}catch(e){}}
      function cancelAttempt() {var cancelledId=id;request('cancel',cancelledId,headers).then(function(){forgetActive(cancelledId);},function(){});}
      function fail(e) { if (resolved) return;if(!finished && !(e&&e.startRetry))cancelAttempt();cleanup();reject(e); }
      function visibility() {
        if (!document.hidden || finished || completing) return;
        clearTimeout(loadTimer);
        video.pause();
        box.style.visibility='';
        play.style.display='';
        label.textContent='Вернитесь к ролику, чтобы завершить просмотр';
      }
      stop=function () { if (resolved) return;if(grant){finishGrant();return;}cancelled=true;fail({closed:true,cancelled:true}); };
      close.onclick=stop;
      document.addEventListener('visibilitychange',visibility);
      function tick() {
        var now=performance.now(), at=video.currentTime;
        if (lastWall && (!video.paused || video.ended) && !document.hidden) {
          var dt=(now-lastWall)/1000, dv=at-lastVideo;
          if (dv>dt+0.75 || video.playbackRate!==1) { stop();return; }
          if (dv>0) {watched+=Math.min(dt,dv);furthest=Math.max(furthest,at);}
        }
        lastWall=now;lastVideo=at;
        if(!resolved&&!completing&&!document.hidden&&Number.isFinite(video.duration)&&video.duration>0){label.textContent='Награда через '+Math.max(1,Math.ceil(video.duration-watched))+' с';fill.style.width=Math.min(100,watched/video.duration*100)+'%';}
      }
      video.ontimeupdate=tick;
      video.onseeking=function(){ if (video.currentTime>furthest+0.75) stop(); };
      video.onratechange=function(){ if(video.playbackRate!==1) stop(); };
      function startPlayback() {
        if (resolved || document.hidden || !ready || ready.state !== 'started') return;
        var source = mediaUrl;
        loadDeadline(8000);
        video.play().catch(function (err) {
          if (resolved || mediaUrl !== source || (err && err.name === 'AbortError')) return;
          if (err && err.name !== 'NotAllowedError') return; // media errors arrive through onerror or the deadline
          clearTimeout(loadTimer);box.style.visibility='';play.style.display='';label.textContent='Нажмите, чтобы посмотреть наш ролик';
        });
      }
      function mediaFailure() {
        if (resolved || completing || finished) return;
        clearTimeout(loadTimer);
        if (loading && config.low_url && mediaUrl !== config.low_url) {
          mediaUrl=config.low_url;
          video.src=mediaUrl;video.load();
          startPlayback();
          return;
        }
        fail({house:true,tech:true,message:'Наш ролик не загрузился. Проверьте связь и попробуйте ещё раз.'});
      }
      video.onerror=mediaFailure;
      var loading=true;
      function loadPct(){try{var d=video.duration||0,b=video.buffered;if(!Number.isFinite(d)||d<=0||!b.length)return null;return Math.max(0,Math.min(99,Math.round(b.end(b.length-1)/d*100)));}catch(e){return null;}}
      video.onprogress=function(){if(sharedLoading||!loading||document.hidden)return;var p=loadPct();if(p!=null)label.textContent='Загружаем ролик… '+p+'%';};
      function loadDeadline(ms){clearTimeout(loadTimer);loadTimer=setTimeout(mediaFailure,ms);}
      video.onwaiting=function(){if(!document.hidden)loadDeadline(15000);};
      video.onplaying=function(){if(document.hidden){visibility();return;}loading=false;box.style.visibility='';clearTimeout(loadTimer);lastWall=performance.now();lastVideo=video.currentTime;play.style.display='none';label.textContent='Награда после досмотра · +30 минут';};
      play.onclick=function(){if(document.hidden){visibility();return;}startPlayback();};
      async function complete() {
        if(resolved || cancelled)return;
        completing=true;close.disabled=true;label.textContent='Подтверждаем просмотр…';play.style.display='none';
        if(hooks && hooks.checking)hooks.checking();
        saved(id);
        try {
          var d;
          try { d=await request('complete',id,headers); }
          catch(error) {
            if(resolved || cancelled || (error.status && error.status < 500))throw error;
            // The completed receipt is idempotent; retry this ID, never start another view.
            d=await request('complete',id,headers);
          }
          if(!d.granted)throw {house:true,message:'Просмотр ещё не подтверждён'};
          saved(null);forgetActive();if(resolved){document.dispatchEvent(new CustomEvent('ins:me-reload'));return;}
          grant=d;finishGrant();
        } catch(e) {
          if(resolved)return;
          box.style.visibility='';close.disabled=false;completing=false;
          if(e.status===404 || e.status===400 || (e.status===403 && e.message!=='watch_too_short')) {
            saved(null);forgetActive();finished=false;
            label.textContent='Срок подтверждения этого просмотра истёк. Закройте окно и начните новый ролик.';
            return;
          }
          label.textContent='Просмотр завершён. Не удалось подтвердить награду — повторите подтверждение.';
          play.textContent='Повторить подтверждение';play.style.display='';play.onclick=complete;
        }
      }
      video.onended=async function(){
        tick();
        if(window.INS_LOG)window.INS_LOG('ads.house_end',{watched_ms:Math.round(watched*1000),position_ms:Math.round(furthest*1000),duration_ms:Math.round(video.duration*1000),hidden:document.hidden});
        if(!Number.isFinite(video.duration)||watched<video.duration-0.65||furthest<video.duration-0.3){stop();return;}
        finished=true;
        var remaining=Math.max(0,startTime+(ready.watch_seconds*1000)-Date.now());
        if(remaining)await new Promise(function(r){setTimeout(r,remaining);});
        complete();
      };
      function logStart(e, retry) {
        var detail = ['daily_cap', 'attempt_in_progress', 'paid_watch_disabled'].includes(e.message) ? e.message : '';
        var reason = detail || (e.timeout ? 'timeout' : e.invalidResponse ? 'response' : e.status ? 'http' : 'network');
        if (window.INS_LOG) window.INS_LOG('ads.house_start_fail', {reason:reason, status:e.status || 0, retry:retry});
      }
      async function startReceipt() {
        try { return await request('start',id,headers); }
        catch (e) {
          if (resolved || cancelled || (e.status && e.status < 500)) throw e;
          logStart(e,true);
          return request('start',id,headers);
        }
      }
      (async function(){
        if(pending){completing=true;complete();return;}
        try {
          // This player was explicitly selected. Fetch only its metadata while
          // authorization is pending, but never play before the server accepts it.
          video.src=mediaUrl;video.load();
          try{sessionStorage.setItem(ACTIVE,id);}catch(e){}
          ready=await startReceipt();startTime=Date.now();
          if(cancelled || resolved){cancelAttempt();return;}
          if(ready.state==='completed'){saved(null);forgetActive();cleanup();resolve(ready);return;}
          if(ready.state==='cancelled'||ready.state==='expired'){
            forgetActive();id=uuid();try{sessionStorage.setItem(ACTIVE,id);}catch(e){}
            ready=await startReceipt();startTime=Date.now();
            if(cancelled||resolved){cancelAttempt();return;}
          }
          if(ready.state!=='started'){forgetActive();throw {house:true,status:403,message:'Этот просмотр уже закрыт'};}
          video.preload='auto';
          if(document.hidden){visibility();return;}
          startPlayback();
        } catch (e) {
          if (resolved || cancelled) { cancelAttempt(); return; }
          logStart(e,false);
          var temporary = !e.status || e.status >= 500;
          if (!temporary) forgetActive();
          var message = e.status === 401 ? 'Войдите в приложение и попробуйте ещё раз.' :
            e.message === 'daily_cap' ? 'Сегодня достигнут лимит просмотров.' :
            e.message === 'attempt_in_progress' ? 'Другой просмотр уже начат. Завершите его или попробуйте позже.' :
            'Не удалось начать наш ролик. Попробуйте ещё раз.';
          fail({house:true,tech:true,startRetry:temporary,message:message});
        }
      })();
    });
    return {promise:promise,stop:function(){if(stop)stop();}};
  };
})();
