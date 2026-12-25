(() => {
'use strict';
const $ = s => document.querySelector(s), V = THREE.Vector3, KEY = 'winterCraft.v1';
const canvas = $('#game'), mobile = matchMedia('(pointer: coarse)').matches;

/* ---------- save data ---------- */
let store = {};
try { store = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) {}
const opt = Object.assign({camera:'third', music:true, sfx:true, muted:false, sens:1, shadows:true}, store.opt);
let run = store.run || null, best = store.best || null;
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify({opt, run, best})); } catch (e) {} };

/* ---------- scene ---------- */
const renderer = new THREE.WebGLRenderer({canvas, antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 2));
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xa9cdea);
scene.fog = new THREE.Fog(0xa9cdea, 45, 190);
const camera = new THREE.PerspectiveCamera(72, 1, 0.1, 400);
const resize = () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth/innerHeight; camera.updateProjectionMatrix(); };
addEventListener('resize', resize); resize();
scene.add(new THREE.HemisphereLight(0xdff1ff, 0x52698c, 0.75));
const sun = new THREE.DirectionalLight(0xfff0d8, 0.7);
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, {left:-28, right:28, top:28, bottom:-28, far:90});
sun.shadow.bias = -0.001;
scene.add(sun, sun.target);

/* ---------- block textures and meshes ---------- */
const cv = document.createElement('canvas'); cv.width = cv.height = 16;
const g = cv.getContext('2d');
for (let x=0; x<16; x++) for (let y=0; y<16; y++) {
  const v = (x===0||y===0) ? 215 : 232 + Math.random()*23 | 0;
  g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, y, 1, 1);
}
const tex = new THREE.CanvasTexture(cv); tex.magFilter = THREE.NearestFilter;
const cube = new THREE.BoxGeometry(1,1,1), mats = {};
const mat = c => mats[c] || (mats[c] = new THREE.MeshLambertMaterial({color:c, map:tex}));
function box(parent, x,y,z, w,h,d, c) {
  const m = new THREE.Mesh(cube, mat(c));
  m.position.set(x,y,z); m.scale.set(w,h,d);
  m.castShadow = m.receiveShadow = true; parent.add(m); return m;
}
const batch = {};
const deco = (x,y,z,w,h,d,c) => (batch[c] = batch[c] || []).push([x,y,z,w,h,d]);
const solids = [];
const solid = (x,y,z,w,h,d,extra) => { const s = Object.assign({x,y,z,w,h,d}, extra); solids.push(s); return s; };

/* ---------- world ---------- */
let seed = 7;
const rnd = () => (seed = (seed*16807) % 2147483647) / 2147483647;
const SNOW = 0xf4f9ff, ICE = 0x8fd6f5, STONE = 0x718096, WOOD = 0x8a5a3b, LEAF = 0x245e52, GOLD = 0xffcc45;

function tree(x,y,z) {
  deco(x,y+1,z, .6,2,.6, WOOD);
  [3,2.2,1.4].forEach((s,i) => { deco(x,y+2+i,z, s,.8,s, LEAF); deco(x,y+2.45+i,z, s*.85,.15,s*.85, SNOW); });
}
function house(x,z,c) {
  deco(x,1.6,z, 5,3.2,4, c); solid(x,1.6,z, 5,3.2,4);
  for (let i=0; i<4; i++) deco(x,3.45+i*.45,z, 6-i*1.4,.5,4.8, i%2 ? SNOW : 0xdcecf8);
  deco(x,.95,z+2.03, 1,1.9,.1, 0x4a2f22);
  [-1.6,1.6].forEach(o => deco(x+o,1.9,z+2.03, .9,.9,.1, 0xffdc7a));
  deco(x+1.5,4.6,z-1, .6,1.6,.6, STONE);
}
// village plateau, houses, lamps and trees
solid(0,-11,0, 32,22,32); deco(0,-.5,0, 32,1,32, SNOW); deco(0,-11.5,0, 31.8,21,31.8, STONE);
house(-9,-6,0x9c6b48); house(9,-5,0x8b4a46); house(-10,7,0x6d7f95); house(10,8,0x9c6b48);
for (let z=-13; z<12; z+=2) deco(0,.02,z, 2.5,.05,1.9, 0xb9c5d3);
[-3,3].forEach(x => [-10,0,9].forEach(z => { deco(x,1.2,z, .2,2.4,.2, WOOD); deco(x,2.6,z, .5,.5,.5, 0xffd56b); }));
for (let i=-14; i<=14; i+=4) { tree(-14.5,0,i); tree(14.5,0,i); tree(i,0,14.5); }
// valley floor, forests and stepped mountains
deco(0,-23,-130, 360,2,460, 0xdbeafa);
for (let i=0; i<130; i++) tree((rnd()<.5?-1:1)*(19+rnd()*48), -22, 30-rnd()*310);
for (let i=0; i<22; i++) {
  const x = (i%2?1:-1)*(75+rnd()*35), z = 50-i*17, h = 6+rnd()*5|0;
  for (let k=0; k<h; k++) deco(x, -22+k*5+2.5, z, (h-k)*7,5,(h-k)*7, k>h*.55 ? SNOW : STONE);
}

/* ---------- parkour course ---------- */
const COUNT = 45, checkpoints = [{p:new V(0,0,8), idx:0}], crystals = [], course = [];
let px = 0, py = 0, edge = -16, finish;
for (let i=1; i<=COUNT; i++) {
  const cp = i%9===0 && i<COUNT, end = i===COUNT;
  const size = end ? 10 : cp ? 5 : i<15 ? 3.2 : i<30 ? 2.7 : 2.4;
  const gap = 1.8 + rnd()*(i<15 ? .5 : 1.1);
  px += (rnd()-.5)*(i<10 ? 2 : 3.6); px = Math.max(-10, Math.min(10, px));
  py += i<6 ? .25 : rnd()*1.1-.45;
  const z = edge-gap-size/2; edge = z-size/2;
  const ice = !cp && !end && i>4 && i%4!==0;
  const moving = i>27 && i%3===1 && !cp && !end;
  const s = solid(px, py-.5, z, size,1,size, {ice, moving, base:px, phase:i});
  s.mesh = new THREE.Group(); s.mesh.position.set(px,py-.5,z); scene.add(s.mesh);
  box(s.mesh, 0,0,0, size,1,size, end ? GOLD : ice ? (moving ? 0x5cb4ee : ICE) : STONE);
  if (!ice) box(s.mesh, 0,.45,0, size+.04,.12,size+.04, end ? GOLD : SNOW);
  [-.3,.3].forEach(o => box(s.mesh, o*size,-.8,o*size*.5, .25,.7,.25, ICE));
  course.push(s);
  if (cp) {
    const n = checkpoints.length;
    box(s.mesh, -2,1.9,-2, .18,2.8,.18, WOOD);
    s.flag = box(s.mesh, -1.4,2.85,-2, 1.1,.7,.1, 0xe4525b); s.cp = n;
    checkpoints.push({p:new V(px,py,z), idx:n});
  }
  if (i%2===0) {
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(.4), new THREE.MeshPhongMaterial({color:0x55f2ff, emissive:0x1787a8, shininess:100}));
    m.scale.y = 1.5; scene.add(m); crystals.push({m, s, id:crystals.length});
  }
  if (end) {
    finish = s;
    [-4,4].forEach(o => box(s.mesh, o,3,-2, .8,5,.8, GOLD));
    box(s.mesh, 0,5.6,-2, 9,.8,.8, 0xe4525b);
  }
}
const dummy = new THREE.Object3D();
for (const c in batch) {
  const m = new THREE.InstancedMesh(cube, mat(+c), batch[c].length);
  batch[c].forEach((b,i) => { dummy.position.set(b[0],b[1],b[2]); dummy.scale.set(b[3],b[4],b[5]); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); });
  m.receiveShadow = true; m.castShadow = +c !== STONE; m.frustumCulled = false; scene.add(m);
}

/* ---------- player and snow ---------- */
const hero = new THREE.Group(); scene.add(hero);
box(hero, 0,1.05,0, .6,.75,.32, 0xd9444f); box(hero, 0,1.67,0, .5,.5,.5, 0xf0bd96);
box(hero, 0,1.96,0, .56,.18,.56, 0x2766b0); box(hero, 0,2.1,0, .18,.14,.18, SNOW);
[-.12,.12].forEach(x => box(hero, x,1.7,-.26, .08,.08,.02, 0x17304d));
const limb = (x,y,c,w) => { const p = new THREE.Group(); p.position.set(x,y,0); hero.add(p); box(p, 0,-.33,0, w,.68,w, c); return p; };
const legs = [limb(-.15,.68,0x263b60,.26), limb(.15,.68,0x263b60,.26)];
const arms = [limb(-.41,1.4,0xb8343f,.2), limb(.41,1.4,0xb8343f,.2)];

const FLAKES = mobile ? 900 : 2200, flakes = new Float32Array(FLAKES*3);
for (let i=0; i<flakes.length; i++) flakes[i] = Math.random()*50;
const snowGeo = new THREE.BufferGeometry();
snowGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(FLAKES*3), 3));
const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({color:0xffffff, size:.13, transparent:true, opacity:.85}));
snow.frustumCulled = false; scene.add(snow);
const burst = [];
function sparkle(p, color, n) {
  for (let i=0; i<n; i++) {
    const m = box(scene, p.x,p.y,p.z, .14,.14,.14, color); m.castShadow = false;
    burst.push({m, v:new V(Math.random()-.5, Math.random(), Math.random()-.5).multiplyScalar(6), life:.7});
  }
}

/* ---------- audio ---------- */
let ac, noteTime = 0, note = 0;
function audio() {
  try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch (e) {}
}
function tone(f, dur, vol, type='sine', when=0, to=f) {
  if (!ac || opt.muted) return;
  const t = ac.currentTime+when, o = ac.createOscillator(), a = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f,t); o.frequency.exponentialRampToValueAtTime(to,t+dur);
  a.gain.setValueAtTime(.0001,t); a.gain.exponentialRampToValueAtTime(vol,t+.02); a.gain.exponentialRampToValueAtTime(.0001,t+dur);
  o.connect(a).connect(ac.destination); o.start(t); o.stop(t+dur);
}
const sfx = {
  jump: () => tone(260,.16,.08,'square',0,420),
  crystal: () => [880,1175,1568].forEach((f,i) => tone(f,.25,.1,'sine',i*.07)),
  check: () => [523,659,784,1047].forEach((f,i) => tone(f,.35,.12,'triangle',i*.11)),
  fall: () => tone(400,.5,.12,'sawtooth',0,80),
  land: () => tone(110,.08,.1,'triangle',0,60),
  win: () => [523,659,784,1047,784,1047,1319].forEach((f,i) => tone(f,.4,.13,'triangle',i*.16))
};
const play_ = n => opt.sfx && sfx[n]();
const melody = [76,79,83,79,74,78,81,78,72,76,79,83,71,74,78,74];
setInterval(() => {
  if (!ac || opt.muted || !opt.music || ac.state !== 'running' || document.hidden) return;
  const hz = n => 440*2**((n-69)/12);
  if (noteTime < ac.currentTime) noteTime = ac.currentTime;
  while (noteTime < ac.currentTime+.6) {
    const d = noteTime-ac.currentTime;
    tone(hz(melody[note%16]), 1.1, .045, 'sine', d);
    if (note%4===0) [-24,-17].forEach(o => tone(hz(melody[note%16]+o), 1.9, .035, 'triangle', d));
    note++; noteTime += .46;
  }
}, 200);

/* ---------- game state ---------- */
const P = {pos:new V(0,0,8), vel:new V(), ground:null, coyote:0, buffer:0};
let state = 'menu', returnTo = 'menu', yaw = 0, pitch = -.2, clock = 0, walk = 0, toastT = 0;
const keys = {}, stick = {x:0, y:0}; let sprintOn = false, jumpHeld = false;
const toast = t => { $('#toast').textContent = t; toastT = 2; };
const score = () => run.got.length*100 + run.cp*250 + (run.done ? 1000+Math.max(0, 600-Math.floor(run.time))*5 : 0);
const fmt = t => `${t/60|0}:${String(t%60|0).padStart(2,'0')}`;
function hud() { $('#stats').textContent = `Score ${score()}\nCrystals ${run.got.length}/${crystals.length}\nCheckpoint ${run.cp}/${checkpoints.length-1}\nTime ${fmt(run.time)}  Falls ${run.falls}`; }
function respawn() {
  P.pos.copy(checkpoints[run.cp].p); P.pos.y += .05; P.vel.set(0,0,0); P.ground = null;
  P.coyote = P.buffer = 0; yaw = 0; pitch = -.2;
}
function show(name) {
  ['menu','pause','settings','finish'].forEach(id => $('#'+id).hidden = id !== name);
  $('#screen').hidden = !name;
  $('#hud').hidden = !(state === 'play' || state === 'pause');
  $('#touch').hidden = !(mobile && state === 'play');
  $('#continue').hidden = !run || run.done;
  $('#best').textContent = best ? `Best score ${best.score}, best time ${fmt(best.time)}` : '';
}
function clearInput() { for (const k in keys) delete keys[k]; stick.x = stick.y = 0; jumpHeld = false; $('#stick i').style.transform = ''; }
const lock = () => { if (!mobile && canvas.requestPointerLock) { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } };
function start() { state = 'play'; clearInput(); show(null); lock(); hud(); }
function pause() { if (state !== 'play') return; state = 'pause'; clearInput(); persist(); show('pause'); if (document.pointerLockElement) document.exitPointerLock(); }
function syncMute() { document.querySelectorAll('.mute').forEach(b => b.textContent = opt.muted ? 'Sound off' : 'Sound on'); persist(); }
const actions = {
  new() { toastT = 0; $('#toast').textContent = ''; run = {cp:0, got:[], time:0, falls:0, done:false}; respawn(); persist(); start(); },
  continue() { respawn(); start(); },
  resume: start,
  respawn() { respawn(); start(); },
  pause,
  menu() { state = 'menu'; persist(); show('menu'); },
  settings() { returnTo = state === 'pause' ? 'pause' : 'menu'; show('settings'); },
  back() { show(returnTo); },
  mute() { opt.muted = !opt.muted; syncMute(); }
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]');
  if (b) { audio(); b.blur(); actions[b.dataset.a](); }
});
['camera','music','sfx','sens','shadows'].forEach(id => {
  const el = $('#'+id), prop = el.type === 'checkbox' ? 'checked' : 'value';
  el[prop] = opt[id];
  el.addEventListener('input', () => { opt[id] = id === 'sens' ? +el.value : el[prop]; applyShadows(); persist(); });
});
function applyShadows() { renderer.shadowMap.enabled = opt.shadows; sun.castShadow = opt.shadows; Object.values(mats).forEach(m => m.needsUpdate = true); }
applyShadows(); syncMute();

/* ---------- input ---------- */
addEventListener('keydown', e => {
  if (e.code === 'KeyM' && !e.repeat) actions.mute();
  if (state === 'pause' && e.code === 'Escape' && !$('#pause').hidden) return start();
  if (state !== 'play') return;
  if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
  keys[e.code] = true;
  if (e.code === 'Space' && !e.repeat) P.buffer = .13;
  if (e.code === 'KeyV' && !e.repeat) { opt.camera = opt.camera === 'first' ? 'third' : 'first'; $('#camera').value = opt.camera; persist(); }
  if (e.code === 'Escape' || e.code === 'KeyP') pause();
});
addEventListener('keyup', e => keys[e.code] = false);
const look = (dx,dy) => { yaw -= dx*.0025*opt.sens; pitch = Math.max(-1.3, Math.min(1.2, pitch-dy*.0025*opt.sens)); };
let drag = null;
canvas.addEventListener('pointerdown', e => { if (state !== 'play') return; drag = {id:e.pointerId, x:e.clientX, y:e.clientY}; canvas.setPointerCapture(e.pointerId); if (e.pointerType === 'mouse') lock(); });
canvas.addEventListener('pointermove', e => {
  if (state !== 'play' || document.pointerLockElement || !drag || drag.id !== e.pointerId) return;
  look((e.clientX-drag.x)*1.8, (e.clientY-drag.y)*1.8); drag.x = e.clientX; drag.y = e.clientY;
});
['pointerup','pointercancel'].forEach(n => canvas.addEventListener(n, () => drag = null));
document.addEventListener('mousemove', e => { if (state === 'play' && document.pointerLockElement === canvas) look(e.movementX, e.movementY); });
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement) pause(); });
addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => document.hidden && pause());
addEventListener('pagehide', persist);

const pad = $('#stick'); let padId = null;
function steer(e) {
  if (e.pointerId !== padId) return;
  const r = pad.getBoundingClientRect();
  let x = (e.clientX-r.left-r.width/2)/50, y = (e.clientY-r.top-r.height/2)/50, l = Math.hypot(x,y);
  if (l > 1) { x /= l; y /= l; }
  stick.x = x; stick.y = y; pad.firstChild.style.transform = `translate(${x*40}px,${y*40}px)`;
}
pad.addEventListener('pointerdown', e => { padId = e.pointerId; pad.setPointerCapture(padId); steer(e); });
pad.addEventListener('pointermove', steer);
['pointerup','pointercancel'].forEach(n => pad.addEventListener(n, () => { padId = null; stick.x = stick.y = 0; pad.firstChild.style.transform = ''; }));
$('#jump').addEventListener('pointerdown', () => { jumpHeld = true; P.buffer = .13; });
['pointerup','pointercancel','pointerleave'].forEach(n => $('#jump').addEventListener(n, () => jumpHeld = false));
$('#sprint').addEventListener('pointerdown', e => { sprintOn = !sprintOn; e.target.classList.toggle('on', sprintOn); });

/* ---------- physics ---------- */
const R = .3, H = 1.8;
const hits = (s,p) => Math.abs(p.x-s.x) < s.w/2+R && Math.abs(p.z-s.z) < s.d/2+R && p.y < s.y+s.h/2 && p.y+H > s.y-s.h/2;
function update(dt) {
  clock += dt;
  for (const s of course) if (s.moving) {
    const x = s.base + Math.sin(clock*1.1+s.phase)*1.5, dx = x-s.x;
    s.x = s.mesh.position.x = x;
    if (P.ground === s && state === 'play') P.pos.x += dx;
  }
  if (state !== 'play') return;
  run.time += dt;
  let f = (keys.KeyW||keys.ArrowUp?1:0) - (keys.KeyS||keys.ArrowDown?1:0) - stick.y;
  let r = (keys.KeyD?1:0) - (keys.KeyA?1:0) + stick.x;
  yaw += ((keys.ArrowLeft?1:0) - (keys.ArrowRight?1:0))*2.4*dt;
  const len = Math.max(1, Math.hypot(f,r)); f /= len; r /= len;
  const speed = keys.ShiftLeft || keys.ShiftRight || sprintOn ? 8.4 : 5.4;
  const tx = (-Math.sin(yaw)*f + Math.cos(yaw)*r)*speed, tz = (-Math.cos(yaw)*f - Math.sin(yaw)*r)*speed;
  const grip = 1-Math.exp(-dt*(P.ground ? (P.ground.ice ? 3.5 : 14) : 7));
  P.vel.x += (tx-P.vel.x)*grip; P.vel.z += (tz-P.vel.z)*grip;
  P.coyote = P.ground ? .12 : P.coyote-dt; P.buffer -= dt;
  if (jumpHeld || keys.Space) P.buffer = Math.max(P.buffer, P.ground ? .01 : 0);
  if (P.buffer > 0 && P.coyote > 0) { P.vel.y = 9.2; P.buffer = P.coyote = 0; P.ground = null; play_('jump'); }
  P.vel.y = Math.max(-30, P.vel.y-24*dt);
  for (const a of ['x','z']) {
    P.pos[a] += P.vel[a]*dt;
    const size = a === 'x' ? 'w' : 'd';
    for (const s of solids) if (hits(s,P.pos)) {
      P.pos[a] = s[a] + (P.pos[a] < s[a] ? -1 : 1)*(s[size]/2+R+.001); P.vel[a] = 0;
    }
  }
  const was = P.ground, fallSpeed = P.vel.y; P.ground = null; P.pos.y += P.vel.y*dt;
  for (const s of solids) if (hits(s,P.pos)) {
    if (P.vel.y <= 0) { P.pos.y = s.y+s.h/2; P.ground = s; } else P.pos.y = s.y-s.h/2-H;
    P.vel.y = 0;
  }
  if (P.ground && !was && fallSpeed < -5) play_('land');
  const on = P.ground;
  if (on && on.cp > run.cp) { run.cp = on.cp; persist(); toast('Checkpoint saved'); play_('check'); sparkle(P.pos, 0xff6b73, 30); }
  for (const c of crystals) if (c.m.visible && !run.got.includes(c.id) && Math.hypot(c.m.position.x-P.pos.x, c.m.position.y-P.pos.y-1, c.m.position.z-P.pos.z) < 1.2) {
    run.got.push(c.id); persist(); play_('crystal'); sparkle(c.m.position, 0x55f2ff, 14);
  }
  if (on === finish) {
    run.done = true; state = 'finish'; const sc = score();
    best = {score:Math.max(sc, best ? best.score : 0), time:Math.min(run.time, best ? best.time : Infinity)};
    persist(); play_('win'); sparkle(P.pos, GOLD, 80);
    $('#result').textContent = `Score ${sc}. Time ${fmt(run.time)}. Crystals ${run.got.length}/${crystals.length}. Falls ${run.falls}.`;
    show('finish'); if (document.pointerLockElement) document.exitPointerLock();
  }
  if (P.pos.y < checkpoints[run.cp].p.y-10) { run.falls++; play_('fall'); toast('You fell. Try again!'); respawn(); persist(); }
  walk += Math.hypot(P.vel.x,P.vel.z)*dt*1.8;
}

/* ---------- render ---------- */
const eye = new V(), dir = new V(), probe = new V();
function draw(dt) {
  const moving = Math.min(1, Math.hypot(P.vel.x,P.vel.z)/5), swing = P.ground ? Math.sin(walk)*moving : .7;
  hero.position.copy(P.pos); hero.rotation.y = yaw;
  legs[0].rotation.x = swing; legs[1].rotation.x = -swing; arms[0].rotation.x = -swing; arms[1].rotation.x = swing;
  hero.visible = state === 'menu' || opt.camera === 'third';
  if (state === 'menu') {
    camera.position.set(Math.sin(clock*.08)*14, 18, 27); camera.lookAt(0,1,-12);
  } else {
    eye.copy(P.pos); eye.y += 1.65;
    dir.set(-Math.sin(yaw)*Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw)*Math.cos(pitch));
    if (opt.camera === 'first') camera.position.copy(eye);
    else {
      let dist = .4;
      for (; dist < 6; dist += .2) {
        probe.copy(eye).addScaledVector(dir, -dist);
        if (solids.some(s => Math.abs(probe.x-s.x) < s.w/2+.2 && Math.abs(probe.y-s.y) < s.h/2+.2 && Math.abs(probe.z-s.z) < s.d/2+.2)) break;
      }
      camera.position.copy(eye).addScaledVector(dir, -(dist-.2)); camera.position.y += .4;
      hero.visible = dist > 1.2;
    }
    camera.lookAt(probe.copy(eye).addScaledVector(dir, 8));
  }
  sun.position.set(P.pos.x+18, P.pos.y+32, P.pos.z+14); sun.target.position.copy(P.pos);
  for (const c of crystals) {
    c.m.visible = !(run && run.got.includes(c.id));
    c.m.position.set(c.s.x, c.s.y+1.7+Math.sin(clock*3+c.id)*.18, c.s.z); c.m.rotation.y += dt*2;
  }
  for (const s of course) if (s.flag) s.flag.material = mat(run && run.cp >= s.cp ? 0x55d98a : 0xe4525b);
  const a = snowGeo.attributes.position.array, c = camera.position;
  const wrap = (v,mid) => mid-25 + (((v-mid+25)%50)+50)%50;
  for (let i=0; i<a.length; i+=3) {
    flakes[i] += Math.sin(clock+i)*dt*.6; flakes[i+1] -= dt*(1.5+(i%7)*.2);
    a[i] = wrap(flakes[i],c.x); a[i+1] = wrap(flakes[i+1],c.y); a[i+2] = wrap(flakes[i+2],c.z);
  }
  snowGeo.attributes.position.needsUpdate = true;
  for (let i=burst.length-1; i>=0; i--) {
    const b = burst[i]; b.life -= dt; b.v.y -= 9*dt; b.m.position.addScaledVector(b.v, dt);
    if (b.life <= 0) { scene.remove(b.m); burst.splice(i,1); }
  }
  if (toastT > 0 && (toastT -= dt) <= 0) $('#toast').textContent = '';
  renderer.render(scene, camera);
}
let last = performance.now(), hudT = 0;
function loop(now) {
  let dt = Math.min(.1, (now-last)/1000); last = now;
  const frame = dt;
  while (dt > 0) { const step = Math.min(dt, 1/90); if (state !== 'pause') update(step); dt -= step; }
  if (state === 'play' && (hudT += frame) > .2) { hud(); hudT = 0; }
  draw(state === 'pause' ? 0 : frame);
  requestAnimationFrame(loop);
}
show('menu'); requestAnimationFrame(loop);
// used by automated tests and the browser console
window.WINTER = {P, course, opt, update, get run() { return run; }, get state() { return state; }, aim: a => yaw = a, key: (k,v) => keys[k] = v};
})();
