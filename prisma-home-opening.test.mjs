import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const bootstrap = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const script = readFileSync(new URL('./prisma-home-opening.js', import.meta.url), 'utf8');

function page({ reduced = false, images = [], navType = "navigate", referrer = "", cardCount = 1 } = {}) {
  const attrs = new Set();
  const timers = new Map();
  const events = new Map();
  const interactions = new Map();
  const animated = [];
  let id = 0;
  const root = { dataset: {}, setAttribute: name => attrs.add(name), removeAttribute: name => attrs.delete(name) };
  const card = { classList: { contains: () => true }, animate: (frames, options) => {
    const animation = { frames, options, cancelled: false, cancel() { this.cancelled = true; } };
    animated.push(animation);
    return animation;
  } };
  const context = vm.createContext({
    document: { documentElement: root, hidden: false, referrer,
      querySelectorAll: selector => selector.includes('img') ? images : Array.from({length:cardCount},()=>card),
      addEventListener: (name, callback) => interactions.set(name, callback) },
    localStorage: { getItem: () => 'dark' },
    performance: { now: () => 0, getEntriesByType: () => [{type:navType}] },
    location: {href:"https://prisma.test/index.html",origin:"https://prisma.test",pathname:"/index.html"},URL, innerHeight: 800,
    matchMedia: () => ({ matches: reduced, addEventListener() {} }),
    Element: { prototype: { animate() {} } },
    addEventListener: (name, callback) => events.set(name, [...(events.get(name) || []), callback]),
    setTimeout: (callback, delay) => { timers.set(++id, { callback, delay }); return id; },
    clearTimeout: timer => timers.delete(timer)
  });
  context.window = context;
  vm.runInContext(bootstrap, context);
  return { attrs, timers, events, interactions, animated, root, context,
    start: () => vm.runInContext(script, context),
    fire: (name, event = {}) => events.get(name)?.forEach(callback => callback(event)),
    tick: delay => {
      for (const [key, timer] of [...timers]) if (timer.delay === delay) { timers.delete(key); timer.callback(); }
    } };
}

test('libera a home se o script externo não carregar', () => {
  const p = page();
  assert.ok(p.attrs.has('data-home-loading'));
  assert.equal(p.root.dataset.theme, 'dark');
  p.tick(2000);
  assert.equal(p.attrs.has('data-home-loading'), false);
});

test('capas que falham não impedem a entrada e interação encerra efeitos', async () => {
  const p = page({ images: [{ getBoundingClientRect: () => ({ top: 200, bottom: 320 }), decode: () => Promise.reject(new Error('offline')) }] });
  p.start();
  await new Promise(setImmediate);
  p.tick(450);
  assert.equal(p.attrs.size, 0);
  assert.equal(p.animated.length, 1);
  p.interactions.get('pointerdown')();
  assert.equal(p.animated[0].cancelled, true);
});

test('movimento reduzido libera imediatamente sem efeitos', () => {
  const p = page({ reduced: true });
  p.start();
  assert.equal(p.attrs.size, 0);
  assert.equal(p.animated.length, 0);
});

test('capas pendentes não prendem a página além do prazo', () => {
  const p = page({ images: [{ getBoundingClientRect: () => ({ top: 200, bottom: 320 }), decode: () => new Promise(() => {}) }] });
  p.start();
  p.tick(2000);
  assert.equal(p.attrs.size, 0);
});

test('restaurar pelo cache não repete abertura nem deixa efeitos pendentes', async () => {
  const p = page();
  p.start();
  await new Promise(setImmediate);
  p.tick(450);
  p.fire('pagehide');
  p.fire('pageshow', { persisted: true });
  assert.equal(p.attrs.size, 0);
  assert.equal(p.animated.length, 1);
  assert.equal(p.animated[0].cancelled, true);
  assert.equal(p.timers.size, 0);
});

test('volta interna e histórico liberam a home sem repetir splash nem entrada', () => {
  for(const options of [{referrer:'https://prisma.test/forca/index.html'},{navType:'back_forward'}]){
    const p=page(options);p.start();assert.equal(p.attrs.size,0);assert.equal(p.animated.length,0);assert.equal(p.timers.size,0);
  }
});
test('link externo, acesso direto e recarga preservam abertura inicial', () => {
  for(const options of [{},{referrer:'https://outro.test/'},{navType:'reload',referrer:'https://prisma.test/forca/index.html'}]){
    const p=page(options);assert.equal(p.attrs.has('data-home-loading'),true);
  }
});
test('cards entram com acomodação perceptível e cascata limitada, sem apagar texto', async () => {
  const p=page({cardCount:13});p.start();await new Promise(setImmediate);p.tick(450);
  assert.equal(p.animated.length,13);
  for(const animation of p.animated){
    assert.ok(animation.options.duration>=650&&animation.options.duration<=850);
    assert.ok(animation.options.delay<=400);
    assert.ok(animation.frames.length>=3);
    assert.ok(animation.frames.every(frame=>frame.opacity===undefined||frame.opacity===1));
  }
  assert.notEqual(p.animated[0].frames[0].transform,p.animated[1].frames[0].transform,'cards alternam a inclinação suavemente');
  assert.equal(p.attrs.size,0,'a animação não mantém o loader bloqueando a página');
});

test('interação durante o loader libera a página e evita uma animação tardia', async () => {
  const p=page();p.start();p.interactions.get('keydown')();
  assert.equal(p.attrs.size,0);
  await new Promise(setImmediate);p.tick(450);
  assert.equal(p.animated.length,0);
});
