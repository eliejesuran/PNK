// SPDX-License-Identifier: AGPL-3.0-or-later
// Comportement du script du scanner (public/assets/scan.js), exécuté avec une fausse page, une fausse caméra
// et une horloge simulée. Lancé par Node (`node --test`), le runtime Workers de vitest ne permettant pas d'évaluer du script.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const SOURCE = readFileSync(new URL('../public/assets/scan.js', import.meta.url), 'utf8');

function element(extra = {}) {
  const handlers = {};
  const children = [];
  return {
    className: '',
    textContent: '',
    hidden: false,
    value: '',
    children,
    get firstChild() { return children[0]; },
    get lastChild() { return children[children.length - 1]; },
    insertBefore(node) { children.unshift(node); },
    removeChild(node) { children.splice(children.indexOf(node), 1); },
    addEventListener(name, fn) { handlers[name] = fn; },
    fire(name) { return handlers[name]?.({ preventDefault() {} }); },
    focus() {},
    ...extra,
  };
}

const flush = () => new Promise((r) => setImmediate(r));

/** Charge le scanner. `camera.qr` = ce que voit la caméra ; `api` = réponse du serveur (ou une erreur à lever). */
async function scanner() {
  let now = 1_000_000;
  let nextId = 1;
  const timers = new Map();
  const camera = { qr: null };
  const server = { calls: [], reply: () => ({ result: 'ok', code: 'AAAA', holder: 'Test', checkedIn: 1, total: 2 }) };
  const els = {
    '#event': element({ value: '1' }),
    '#video': element({ readyState: 4, play: () => Promise.resolve() }),
    '#result': element({ className: 'scan-result' }),
    '#result-title': element({ textContent: 'PRÊT' }),
    '#result-detail': element({ textContent: 'Scanne un billet ou tape son code.' }),
    '#count': element(),
    '#log': element(),
    '#cam': element(),
    '#manual': element(),
    '#code': element(),
    '#cam-msg': element(),
  };
  class FakeDate extends Date {
    constructor(...a) { super(...(a.length ? a : [now])); }
    static now() { return now; }
  }
  const window = { BarcodeDetector: class { detect() { return Promise.resolve(camera.qr ? [{ rawValue: camera.qr }] : []); } } };
  vm.runInNewContext(SOURCE, {
    window,
    Date: FakeDate,
    document: { querySelector: (s) => els[s], createElement: (t) => (t === 'canvas' ? { getContext: () => ({}) } : element()) },
    navigator: { mediaDevices: { getUserMedia: () => Promise.resolve({}) } },
    setTimeout: (fn, ms = 0) => { timers.set(nextId, { fn, at: now + ms }); return nextId++; },
    clearTimeout: (id) => { timers.delete(id); },
    setInterval: () => 0,
    fetch: (url, opts) => {
      if (!opts) return Promise.resolve({ json: () => Promise.resolve({}) });
      server.calls.push(JSON.parse(opts.body).code);
      try {
        const body = server.reply();
        return Promise.resolve({ json: () => Promise.resolve(body) });
      } catch (e) {
        return Promise.reject(e);
      }
    },
  });

  /** Avance l'horloge en exécutant les minuteurs dans l'ordre. */
  async function advance(ms) {
    const end = now + ms;
    for (;;) {
      await flush();
      const due = [...timers].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      timers.delete(due[0]);
      now = due[1].at;
      due[1].fn();
    }
    now = end;
    await flush();
  }
  async function type(code) {
    els['#code'].value = code;
    els['#manual'].fire('submit');
    await flush();
  }
  async function startCamera() {
    els['#cam'].fire('click');
    await flush();
  }
  return { els, camera, server, advance, type, startCamera, title: () => els['#result-title'].textContent };
}

test('le résultat disparaît au bout de 10 secondes', async () => {
  const s = await scanner();
  await s.type('AAAA');
  assert.equal(s.title(), 'OK');
  await s.advance(9_900);
  assert.equal(s.title(), 'OK');
  await s.advance(200);
  assert.equal(s.title(), 'PRÊT');
  assert.equal(s.els['#result'].className, 'scan-result');
  assert.equal(s.els['#result-detail'].textContent, 'Scanne un billet ou tape son code.');
  assert.equal(s.els['#log'].children.length, 1, 'l’historique, lui, reste');
});

test('un nouveau résultat repart pour 10 secondes complètes', async () => {
  const s = await scanner();
  await s.type('AAAA');
  await s.advance(8_000);
  s.server.reply = () => ({ result: 'unknown' });
  await s.type('BBBB');
  await s.advance(9_000);
  assert.equal(s.title(), 'INCONNU');
  await s.advance(1_100);
  assert.equal(s.title(), 'PRÊT');
});

test('un billet laissé devant la caméra n’est lu qu’une fois et son message disparaît', async () => {
  const s = await scanner();
  await s.startCamera();
  s.camera.qr = 'AAAA';
  await s.advance(5_000);
  assert.equal(s.server.calls.length, 1);
  assert.equal(s.title(), 'OK');
  await s.advance(10_000);
  assert.equal(s.server.calls.length, 1);
  assert.equal(s.title(), 'PRÊT');
});

test('le même billet représenté après avoir quitté la caméra est vérifié à nouveau', async () => {
  const s = await scanner();
  await s.startCamera();
  s.camera.qr = 'AAAA';
  await s.advance(1_000);
  s.camera.qr = null;
  await s.advance(2_500);
  s.server.reply = () => ({ result: 'already' });
  s.camera.qr = 'AAAA';
  await s.advance(500);
  assert.equal(s.server.calls.length, 2);
  assert.equal(s.title(), 'DÉJÀ ENTRÉ');
});

test('après un échec réseau, le billet resté devant la caméra est réessayé', async () => {
  const s = await scanner();
  await s.startCamera();
  s.server.reply = () => { throw new Error('réseau'); };
  s.camera.qr = 'AAAA';
  await s.advance(1_000);
  assert.equal(s.title(), 'ERREUR');
  assert.equal(s.server.calls.length, 1, 'pas de rafale d’essais');
  s.server.reply = () => ({ result: 'ok' });
  await s.advance(4_000);
  assert.equal(s.server.calls.length, 2);
  assert.equal(s.title(), 'OK');
});
