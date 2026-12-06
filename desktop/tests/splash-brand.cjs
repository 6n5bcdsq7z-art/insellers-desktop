const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const dir = path.resolve(__dirname, '../dist');
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
if (!process.env.SPLASH_STUB_ASSET) {
  const logo = fs.readFileSync(path.join(dir, 'splash-pyramid.png'));
  assert.ok(logo.equals(fs.readFileSync(path.join(dir, '../src-tauri/app-icon.png'))), 'same approved icon');
}
assert.ok(!html.includes('class="shield"'));
assert.match(html, /<image href="splash-pyramid\.png"[^>]+mask="url\(#splash-pyramid-mask\)"/);
assert.match(html, /id="splash-pyramid-face" d="M512 88 L929 826 H84 Z"/);
assert.match(html, /<feGaussianBlur stdDeviation="3"/);
const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((match) => match[1]);
const startup = blocks.find((script) => script.includes('function check()'));
const eye = blocks.find((script) => script.includes('splash.gaze'));
assert.ok(startup && eye);

function boot({ reconnect=false, reduced=false, online=true } = {}) {
  let destination, checks = 0, time = 0, seq = 0, motionChanged;
  const timers = new Map(), pending = [], listeners = {};
  const classes = new Set();
  const navigator = { onLine: online };
  vm.runInNewContext(startup, {
    window: {
      addEventListener(name, cb) { listeners[name] = cb; },
      matchMedia: () => ({ matches: reduced, addEventListener(_type, cb) { motionChanged = cb; } }),
      __TAURI_INTERNALS__: {
        invoke(name) {
          assert.equal(name, 'server_ok');
          checks++;
          return new Promise((resolve) => pending.push(resolve));
        },
      },
    },
    document: {
      getElementById() { return { classList: { add() {} }, addEventListener() {} }; },
      body: { classList: { toggle() {}, add(c) { classes.add(c); } } },
    },
    location: { search: reconnect ? '?reconnect=retry' : '', replace(value) { destination = value; } },
    navigator,
    Date: { now: () => time },
    setTimeout(cb, delay) { const id = ++seq; timers.set(id, { cb, when: time + delay }); return id; },
    clearTimeout(id) { timers.delete(id); },
  });
  return {
    checks: () => checks,
    destination: () => destination,
    classes,
    async answer(ok) {
      assert.ok(pending.length, 'server check was initiated');
      pending.shift()(ok);
      await new Promise(setImmediate);
    },
    advance(target) {
      while (true) {
        const first = [...timers.entries()].sort((a,b) => a[1].when - b[1].when)[0];
        if (!first || first[1].when > target) break;
        timers.delete(first[0]);
        time = first[1].when;
        first[1].cb();
      }
      time = target;
    },
    motionOff: () => motionChanged({ matches: true }),
    comeOnline: () => { navigator.onLine = true; listeners.online(); },
  };
}

function gazeFlow(reduced, previous, random, blinkCount) {
  let newFirst, reducedChange;
  let cancelled = 0;
  const runs = {}, active = new Set();
  const make = (name) => ({
    closest() { return { classList: { add(s) { active.add(s); }, remove(s) { active.delete(s); } } }; },
    animate(frames, opts) {
      runs[name] = { frames, opts };
      return { cancel() { cancelled++; } };
    },
  });
  const iris = make('iris'), lid = make('lid');
  vm.runInNewContext(eye, {
    document: { getElementById: (id) => id === 'splash-iris' ? iris : lid },
    window: {
      matchMedia: () => ({ matches: reduced, addEventListener(_type, cb) { reducedChange = cb; } }),
      addEventListener() {},
    },
    sessionStorage: {
      getItem: () => String(previous),
      setItem(_key, value) { newFirst = Number(value); },
    },
    Math: Object.assign(Object.create(Math), { random: () => random }),
  });
  if (reduced) {
    assert.equal(runs.iris, undefined);
    assert.equal(runs.lid, undefined);
    assert.equal(active.size, 0);
  } else {
    assert.notEqual(newFirst, previous, 'do not repeat initial gaze across successive documents');
    assert.notEqual(runs.iris.frames[0].transform, runs.iris.frames[3].transform);
    assert.equal(runs.iris.frames.at(-1).transform, 'translate(0px,0px)');
    assert.equal(runs.lid.frames.filter((f) => f.transform === 'translateY(211px)').length, blinkCount * 2);
    assert.equal(runs.lid.opts.duration, 2000);
    assert.equal(runs.iris.opts.duration, 2000);
    assert.ok(active.has('has-gaze'));
    reducedChange({ matches: true });
    assert.equal(cancelled, 2);
    assert.equal(active.size, 0);
  }
}

const dest = /^https:\/\/vpn\.insellers\.su\/\?app=desktop&v=/;
(async () => {
  gazeFlow(true, 0, 0, 0);
  gazeFlow(false, 0, 0, 2);
  gazeFlow(false, 6, .99, 1);

  const first = boot();
  assert.equal(first.checks(), 1, 'server check runs immediately, not after intro');
  await first.answer(true);
  first.advance(1999);
  assert.equal(first.destination(), undefined);
  assert.ok(!first.classes.has('leave'));
  first.advance(2000);
  assert.ok(first.classes.has('leave') && !first.destination());
  first.advance(2180);
  assert.match(first.destination(), dest);

  const slow = boot();
  slow.advance(2500);
  await slow.answer(true);
  assert.ok(slow.classes.has('leave'));
  slow.advance(2680);
  assert.match(slow.destination(), dest);

  for (const reduced of [true, false]) {
    const b = boot({ reduced });
    await b.answer(true);
    if (!reduced) b.motionOff();
    assert.match(b.destination(), dest);
    assert.ok(!b.classes.has('leave'));
  }

  for (const reconnect of [false, true]) {
    const b = boot({ reconnect });
    assert.equal(b.checks(), reconnect ? 0 : 1);
    let time = 0;
    if (reconnect) { time += 5000; b.advance(time); }
    await b.answer(false);
    assert.equal(b.destination(), undefined);
    time += reconnect ? 5000 : 1500;
    b.advance(time);
    assert.equal(b.checks(), 2);
    await b.answer(true);
    assert.match(b.destination(), dest);
    assert.ok(!b.classes.has('leave'));
  }

  const reconnect = boot({ reconnect: true });
  reconnect.advance(5000);
  await reconnect.answer(true);
  assert.match(reconnect.destination(), dest);
  assert.ok(!reconnect.classes.has('leave'));

  const offline = boot({ online: false });
  await offline.answer(false);
  offline.comeOnline();
  await offline.answer(true);
  assert.match(offline.destination(), dest);
  assert.ok(!offline.classes.has('leave'));

  console.log('Desktop splash: triangle mask, 1–2 blinks, 2s intro, fade, accessibility and recovery OK');
})().catch((error) => { console.error(error); process.exitCode = 1; });
