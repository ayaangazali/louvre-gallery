import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export async function createGuide(host, size) {
  const [W, H] = size;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(W, H);
  host.prepend(renderer.domElement);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xfff4e6, 0x40362c, 2.4));
  const key = new THREE.DirectionalLight(0xfff1de, 2.6);
  key.position.set(3, 6, 6);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xd6b06a, 1.6);
  rim.position.set(-4, 3, -4);
  scene.add(rim);

  const g = await new GLTFLoader().loadAsync('guide/robot.glb');
  const bot = g.scene;
  scene.add(bot);
  const box = new THREE.Box3().setFromObject(bot);
  const h = box.max.y - box.min.y;
  const cam = new THREE.PerspectiveCamera(26, W / H, 0.1, 100);
  const look = new THREE.Vector3(0, box.min.y + h * 0.56, 0);
  cam.position.set(h * 0.4, look.y + h * 0.02, h * 2.9);
  cam.lookAt(look);
  bot.rotation.y = 0.25;

  const faces = [];
  bot.traverse((o) => { if (o.morphTargetDictionary?.Surprised !== undefined) faces.push(o); });
  let head = null;
  bot.traverse((o) => { if (o.isBone && o.name === 'Head') head = o; });

  const mixer = new THREE.AnimationMixer(bot);
  const act = Object.fromEntries(g.animations.map((c) => [c.name, mixer.clipAction(c)]));
  const idle = act.Idle;
  idle.play();
  let current = idle, mouth = 0, talking = false, nextGesture = 0, raf = 0;
  const clock = new THREE.Clock();

  function play(name) {
    const a = act[name];
    if (!a || a === current) return;
    a.reset();
    a.setLoop(THREE.LoopOnce, 1);
    a.clampWhenFinished = true;
    a.crossFadeFrom(current, 0.3, false).play();
    current = a;
  }
  mixer.addEventListener('finished', (e) => {
    if (e.action !== current) return;
    idle.reset().crossFadeFrom(current, 0.4, false).play();
    current = idle;
  });

  function loop() {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
    if (talking && t > nextGesture && current === idle) {
      play(Math.random() < 0.75 ? 'Yes' : 'Wave');
      nextGesture = t + 4 + Math.random() * 4;
    }
    mixer.update(dt);
    mouth = Math.max(0, mouth - dt * 3.2);
    if (talking) mouth = Math.max(mouth, 0.2 + 0.35 * Math.abs(Math.sin(t * 8.5) * Math.sin(t * 3.1)));
    for (const f of faces) f.morphTargetInfluences[f.morphTargetDictionary.Surprised] = talking ? mouth * 0.55 : 0;
    if (head && talking) head.rotation.x += Math.sin(t * 7) * 0.02 * mouth;
    bot.rotation.y = 0.25 + Math.sin(t * 0.6) * 0.06;
    renderer.render(scene, cam);
  }

  return {
    show() { host.hidden = false; if (!raf) { clock.getDelta(); loop(); } },
    hide() { host.hidden = true; cancelAnimationFrame(raf); raf = 0; talking = false; },
    start() { talking = true; nextGesture = clock.elapsedTime + 3; play('Wave'); },
    word() { mouth = 1; },
    end() { talking = false; play('ThumbsUp'); },
  };
}
