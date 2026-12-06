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
const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((match) => match[1]);
const startup = blocks.find((script) => script.includes('function check()'));
const eye = blocks.find((script) => script.includes('splash.gaze'));
assert.ok(startup && eye);

async function startupFlow(reconnect, serviceReady) {
  let destination;
  let checks = 0;
  const timers = [];
  vm.runInNewContext(startup, {
    window: { addEventListener() {}, __TAURI_INTERNALS__: {
      invoke(name) { assert.equal(name, 'server_ok'); checks++; return Promise.resolve(serviceReady); }
    } },
    document: {
      getElementById() { return { classList: { add() {} }, addEventListener() {} }; },
      body: { classList: { toggle() {} } },
    },
    location: { search: reconnect ? '?reconnect=retry' : '', replace(value) { destination = value; } },
    navigator: { onLine: true },
    setTimeout(cb, delay) { timers.push({ cb, delay }); },
  });
  assert.equal(checks, reconnect ? 0 : 1);
  if (reconnect) {
    timers.find(({ delay }) => delay === 5000).cb();
    assert.equal(checks, 1);
  }
  await new Promise(setImmediate);
  if (serviceReady) assert.match(destination, /^https:\/\/vpn\.insellers\.su\/\?app=desktop&v=/);
  else {
    assert.equal(destination, undefined);
    assert.ok(timers.some((timer) => timer.delay === (reconnect ? 5000 : 1500)));
  }
}

function gazeFlow(reduced, previous) {
  let usedFrames, newFirst, reducedChange;
  let finish;
  const active = new Set();
  const iris = {
    closest() { return { classList: { add(s) { active.add(s); }, remove(s) { active.delete(s); } } }; },
    animate(frames) {
      usedFrames = frames;
      return { cancel() {}, set onfinish(value) { finish = value; } };
    },
  };
  vm.runInNewContext(eye, {
    document: { getElementById: () => iris },
    window: {
      matchMedia: () => ({ matches: reduced, addEventListener(_type, cb) { reducedChange = cb; } }),
      addEventListener() {},
    },
    sessionStorage: {
      getItem: () => String(previous),
      setItem(_key, value) { newFirst = Number(value); },
    },
    Math: Object.assign(Object.create(Math), { random: () => 0 }),
  });
  if (reduced) {
    assert.equal(usedFrames, undefined);
    assert.equal(active.size, 0);
  } else {
    assert.notEqual(newFirst, previous, 'do not repeat initial gaze across successive documents');
    assert.notEqual(usedFrames[0].transform, usedFrames[3].transform);
    assert.equal(usedFrames.at(-1).transform, 'translate(0px,0px)');
    assert.ok(active.has('has-gaze'));
    assert.equal(typeof finish, 'function');
    reducedChange({ matches: true });
    assert.equal(active.size, 0);
  }
}

(async () => {
  gazeFlow(true, 0);
  gazeFlow(false, 0);
  await startupFlow(false, true);
  await startupFlow(false, false);
  await startupFlow(true, true);
  await startupFlow(true, false);
  console.log('Desktop splash: readiness, reconnect, logo, gaze and reduced motion OK');
})().catch((error) => { console.error(error); process.exitCode = 1; });
