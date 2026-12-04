import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
// 后续如需将圣诞树、沙发或梅菲斯特替换为自定义 Blender .glb 模型，取消下方注释：
// import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

import { AudioManager } from './audio/AudioManager.js';
import { CHRISTMAS_GIFTS, POLAROID_QUOTES, VOICE_LINES } from './config/voiceLines.js';
import { HeroChristmasTree } from './scene/HeroChristmasTree.js';
import { FireworkSystem } from './scene/FireworkSystem.js';
import { GothicLivingRoom } from './scene/GothicLivingRoom.js';
import { GiftShowcase3D } from './scene/GiftShowcase3D.js';

/* ============================================================================
 * 1. 全局状态与 DOM 引用
 * ============================================================================ */
const state = {
  affection: 20,
  selectedOrnament: 'ruby_orb',
  placedOrnamentsCount: 0,
  mood: 'warm', // 'warm' | 'midnight'
  autoRotate: false,
  voiceCycleCounters: {},
  latestPolaroidUrl: null,
};

const audioManager = new AudioManager();

const container = document.getElementById('scene-container');
const introOverlay = document.getElementById('intro-overlay');
const btnEnter = document.getElementById('btn-enter');
const uiLayer = document.getElementById('ui-layer');
const hoverTooltip = document.getElementById('hover-tooltip');
const affectionValueEl = document.getElementById('affection-value');
const affectionFillEl = document.getElementById('affection-fill');
const affectionDeltaEl = document.getElementById('affection-delta');
const btnBgmMute = document.getElementById('btn-bgm-mute');
const btnAmbientMute = document.getElementById('btn-ambient-mute');
const dialogueBubble = document.getElementById('dialogue-bubble');
const dialogueSpeaker = document.getElementById('dialogue-speaker');
const dialogueText = document.getElementById('dialogue-text');
const voiceIndicator = document.getElementById('voice-indicator');
const slotCounterEl = document.getElementById('slot-counter');
const btnAutoRotate = document.getElementById('btn-autorotate');
const autorotateLabelEl = document.getElementById('autorotate-label');
const btnScatterToggle = document.getElementById('btn-scatter-toggle');
const scatterIconEl = document.getElementById('scatter-icon');
const scatterLabelEl = document.getElementById('scatter-label');
const btnFirework = document.getElementById('btn-firework');
const btnOpenGift = document.getElementById('btn-open-gift');
const btnMoodToggle = document.getElementById('btn-mood-toggle');
const moodLabelEl = document.getElementById('mood-label');
const btnCamera = document.getElementById('btn-camera');
const polaroidModal = document.getElementById('polaroid-modal');
const polaroidPreviewImg = document.getElementById('polaroid-preview-img');
const btnPolaroidClose = document.getElementById('btn-polaroid-close');
const btnPolaroidDownload = document.getElementById('btn-polaroid-download');
const giftModal = document.getElementById('gift-modal');
const giftModalTag = document.getElementById('gift-modal-tag');
const giftModalTitle = document.getElementById('gift-modal-title');
const gift3dCanvas = document.getElementById('gift-3d-canvas');
const giftModalDesc = document.getElementById('gift-modal-desc');
const giftModalQuote = document.getElementById('gift-modal-quote');
const btnGiftNext = document.getElementById('btn-gift-next');
const btnGiftClose = document.getElementById('btn-gift-close');
const btnGiftCloseX = document.getElementById('btn-gift-close-x');

const giftShowcase = new GiftShowcase3D(gift3dCanvas);

/* ============================================================================
 * 2. Three.js 场景、RoomEnvironment PBR 反射与 UnrealBloomPass 后期
 * ============================================================================ */
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x09080d);
scene.fog = new THREE.FogExp2(0x09080d, 0.011);

const camera = new THREE.PerspectiveCamera(
  52,
  window.innerWidth / window.innerHeight,
  0.1,
  85,
);
const DEFAULT_CAM_POS = new THREE.Vector3(0, 3.4, 11.8);
const DEFAULT_CAM_TARGET = new THREE.Vector3(0, 3.45, 0);
camera.position.copy(DEFAULT_CAM_POS);

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  preserveDrawingBuffer: true, // 支持 360° 任意角度拍立得截图
  powerPreference: 'high-performance',
});
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
container.appendChild(renderer.domElement);

// IBL 环境反射贴图
const pmremGenerator = new THREE.PMREMGenerator(renderer);
scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.78;

// 真 360° OrbitControls：适配 34m × 34m 大厅尺度，无死角环绕
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.enablePan = false;
controls.enableRotate = true;
controls.rotateSpeed = 0.85;
controls.target.copy(DEFAULT_CAM_TARGET);
controls.minAzimuthAngle = -Infinity;
controls.maxAzimuthAngle = Infinity;
controls.minPolarAngle = 0.25;
controls.maxPolarAngle = Math.PI * 0.482;
controls.minDistance = 4.8;
controls.maxDistance = 15.6; // 始终位于 34m 大厅内侧 (halfSize = 17.0)
controls.autoRotate = false;
controls.autoRotateSpeed = 1.15;
controls.update();

// 后期泛光：校准 threshold=0.88，让 18,000 颗电子微尘光韵粒子散发通透璀璨光环
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.54, // strength
  0.46, // radius
  0.88, // threshold
);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

/* ============================================================================
 * 3. 基础照明与柔和粒子纹理
 * ============================================================================ */
const ambientLight = new THREE.AmbientLight(0x2c2434, 0.65);
scene.add(ambientLight);

const treeCoreLightLow = new THREE.PointLight(0xffad48, 4.8, 18, 1.45);
treeCoreLightLow.position.set(0, 2.1, 0);
scene.add(treeCoreLightLow);

const treeCoreLightHigh = new THREE.PointLight(0xffcc78, 3.6, 16, 1.45);
treeCoreLightHigh.position.set(0, 4.8, 0);
scene.add(treeCoreLightHigh);

const rimLightCool = new THREE.DirectionalLight(0x6c88c4, 0.78);
rimLightCool.position.set(-7, 10, 7);
scene.add(rimLightCool);

const interactiveRoots = [];

function registerInteractive(object3D, id, label) {
  object3D.userData.interactiveId = id;
  object3D.userData.label = label;
  interactiveRoots.push(object3D);
}

function createSoftBokehTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255, 255, 255, 1)');
  g.addColorStop(0.35, 'rgba(255, 240, 210, 0.75)');
  g.addColorStop(1, 'rgba(255, 220, 170, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const softBokehTex = createSoftBokehTexture();

// 点击星尘爆发
const sparkleBursts = [];
function spawnSparkleBurst(worldPos, colorHex = 0xffcf7a, count = 42) {
  const posArr = new Float32Array(count * 3);
  const vels = [];
  for (let i = 0; i < count; i += 1) {
    posArr[i * 3] = worldPos.x;
    posArr[i * 3 + 1] = worldPos.y;
    posArr[i * 3 + 2] = worldPos.z;
    vels.push(
      new THREE.Vector3(
        (Math.random() - 0.5) * 2.5,
        0.6 + Math.random() * 1.9,
        (Math.random() - 0.5) * 2.5,
      ),
    );
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  const mat = new THREE.PointsMaterial({
    map: softBokehTex,
    color: colorHex,
    size: 0.19,
    transparent: true,
    opacity: 1.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const pts = new THREE.Points(geo, mat);
  scene.add(pts);
  sparkleBursts.push({ pts, vels, age: 0, life: 1.35 });
}

/* ============================================================================
 * 4. 装配 34m 哥特豪宅大厅 + 6.8m 纯微尘光韵圣诞树 + 梅菲斯特 + 烟花
 * ============================================================================ */
const livingRoom = new GothicLivingRoom(scene, softBokehTex, registerInteractive);

const heroTree = new HeroChristmasTree({
  height: 6.8,
  baseRadius: 2.35,
  particleCount: 18000,
});
scene.add(heroTree.group);
registerInteractive(
  heroTree.hitProxy,
  'CHRISTMAS_TREE',
  '微尘光韵圣诞树 · 悬停拨动星尘 / 点击挂饰',
);
registerInteractive(
  heroTree.giftHitProxy,
  'GIFT_BOX',
  '丝绒圣诞礼物堆 · 点击拆开惊喜',
);

// 拆礼盒后浮现旋转的鸽血红宝石胸针
const giftBroochGroup = new THREE.Group();
giftBroochGroup.position.set(0, 1.25, 2.75);
giftBroochGroup.visible = false;
{
  const goldRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.25, 0.035, 12, 32),
    new THREE.MeshStandardMaterial({ color: 0xf4cb74, metalness: 0.94, roughness: 0.16 }),
  );
  const rubyGem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.18, 0),
    new THREE.MeshPhysicalMaterial({
      color: 0xd11334,
      emissive: 0xa80b24,
      emissiveIntensity: 1.6,
      roughness: 0.1,
      clearcoat: 1.0,
    }),
  );
  rubyGem.scale.set(0.85, 1.3, 0.6);
  giftBroochGroup.add(goldRing, rubyGem);
  scene.add(giftBroochGroup);
}

// 高精写实梅菲斯特（停栖于雕花黄铜球形落地灯架上，灯杆稳固垂直绝不歪斜晃动）
let mephistoBillboard = null;
let mephistoLampLight = null;
const mephistoBasePos = new THREE.Vector3(3.65, 1.72, 2.25);
let mephistoPulseTime = 0;

function createChromaKeyedTexture(image) {
  const c = document.createElement('canvas');
  c.width = image.width;
  c.height = image.height;
  const ctx = c.getContext('2d');
  ctx.drawImage(image, 0, 0);

  const imgData = ctx.getImageData(0, 0, c.width, c.height);
  const d = imgData.data;

  for (let i = 0; i < d.length; i += 4) {
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    const maxRB = Math.max(r, b);
    const greenDominance = g - maxRB;

    if (greenDominance > 26 && g > 85) {
      const t = Math.min(1, (greenDominance - 26) / 68);
      d[i + 3] = Math.round(255 * (1 - t));
      d[i + 1] = Math.min(g, Math.round((r + b) * 0.5));
    } else if (greenDominance > 6 && g > 68) {
      d[i + 1] = Math.min(g, Math.round(maxRB + 4));
    }
  }

  ctx.putImageData(imgData, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

function buildMephistoPerch() {
  /*
   * 【替换为自定义 .glb / 透明 PNG 梅菲斯特位置】
   * 1. 若放入自定义透明 PNG：public/textures/mephisto_raven.png 会自动覆盖默认立绘
   * 2. 若改用 Blender 3D 模型：取消顶部 GLTFLoader 注释并加载 '/models/mephisto_raven.glb'
   */
  const mat = new THREE.MeshBasicMaterial({
    transparent: true,
    alphaTest: 0.08,
    side: THREE.DoubleSide,
  });

  mephistoBillboard = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 3.55), mat);
  mephistoBillboard.rotation.order = 'YXZ';
  mephistoBillboard.position.copy(mephistoBasePos);
  registerInteractive(mephistoBillboard, 'MEPHISTO_RAVEN', '梅菲斯特 · 点击听真实乌鸦鸣叫与互动');
  scene.add(mephistoBillboard);

  mephistoLampLight = new THREE.PointLight(0xffb45a, 3.6, 8.5, 1.5);
  mephistoLampLight.position.set(mephistoBasePos.x, 2.05, mephistoBasePos.z + 0.3);
  scene.add(mephistoLampLight);

  const loader = new THREE.TextureLoader();
  loader.load(
    '/textures/mephisto_raven.png',
    (customPng) => {
      customPng.colorSpace = THREE.SRGBColorSpace;
      mat.map = customPng;
      mat.needsUpdate = true;
    },
    undefined,
    () => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        mat.map = createChromaKeyedTexture(img);
        mat.needsUpdate = true;
      };
      img.src = '/textures/mephisto_raven_raw.jpg';
    },
  );
}

buildMephistoPerch();
const fireworkSystem = new FireworkSystem(scene, softBokehTex);

/* ============================================================================
 * 5. 对话字幕、好感度与镜头交互
 * ============================================================================ */
let typewriterTimer = null;
let cameraFocusAnim = null;
let giftOpened = false;

controls.addEventListener('start', () => {
  cameraFocusAnim = null;
});

function addAffection(delta) {
  if (!delta) return;
  state.affection = Math.min(100, state.affection + delta);
  affectionValueEl.textContent = String(state.affection);
  affectionFillEl.style.width = `${state.affection}%`;

  affectionDeltaEl.textContent = `+${delta}`;
  affectionDeltaEl.classList.remove('hidden');
  affectionDeltaEl.style.animation = 'none';
  void affectionDeltaEl.offsetWidth;
  affectionDeltaEl.style.animation = '';
  setTimeout(() => affectionDeltaEl.classList.add('hidden'), 1100);
}

function triggerDialogue(categoryKey, forcedIndex = null) {
  const pool = VOICE_LINES[categoryKey];
  if (!pool || pool.length === 0) return;

  const idx =
    forcedIndex !== null ? forcedIndex : (state.voiceCycleCounters[categoryKey] ?? 0);
  const line = pool[idx % pool.length];
  if (forcedIndex === null) {
    state.voiceCycleCounters[categoryKey] = idx + 1;
  }

  addAffection(line.affectionDelta);

  dialogueSpeaker.textContent = line.speaker;
  dialogueText.textContent = '';
  dialogueBubble.classList.remove('hidden');
  voiceIndicator.classList.remove('hidden');

  if (typewriterTimer) clearInterval(typewriterTimer);
  let cursor = 0;
  typewriterTimer = setInterval(() => {
    cursor += 2;
    if (cursor >= line.text.length) {
      dialogueText.textContent = line.text;
      clearInterval(typewriterTimer);
      typewriterTimer = null;
    } else {
      dialogueText.textContent = line.text.slice(0, cursor);
    }
  }, 28);

  audioManager.playVoice(line, {
    onEnd: () => {
      voiceIndicator.classList.add('hidden');
      dialogueBubble.classList.add('hidden');
    },
  });
}

function focusCameraTemporarily(targetPos, targetLookAt, holdMs = 2800) {
  cameraFocusAnim = {
    goalPos: targetPos.clone(),
    goalTarget: targetLookAt.clone(),
    until: performance.now() + holdMs,
    returning: false,
  };
}

function handleOrnamentAttachResult(res) {
  state.placedOrnamentsCount = res.placed;
  slotCounterEl.textContent = `已挂 ${res.placed} / ${res.total}`;
  audioManager.playSfx('chime');
  triggerDialogue(res.isFull ? 'CHRISTMAS_TREE_FULL' : 'CHRISTMAS_TREE');
}

/* ============================================================================
 * 6. Raycaster 悬停与点击交互
 * ============================================================================ */
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let pointerDownPos = { x: 0, y: 0 };

function updatePointer(event) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
}

renderer.domElement.addEventListener('pointerdown', (e) => {
  pointerDownPos = { x: e.clientX, y: e.clientY };
});

renderer.domElement.addEventListener('pointermove', (e) => {
  updatePointer(e);
  raycaster.setFromCamera(pointer, camera);

  const treeHits = raycaster.intersectObject(heroTree.hitProxy, false);
  if (treeHits.length > 0) {
    heroTree.setHoverPoint(treeHits[0].point);
  } else {
    heroTree.setHoverPoint(null);
  }

  const hits = raycaster.intersectObjects(interactiveRoots, false);
  if (hits.length > 0) {
    renderer.domElement.style.cursor = 'pointer';
    hoverTooltip.textContent = hits[0].object.userData.label;
    hoverTooltip.style.left = `${Math.min(window.innerWidth - 110, Math.max(110, e.clientX))}px`;
    hoverTooltip.style.top = `${e.clientY}px`;
    hoverTooltip.classList.remove('hidden');
    return;
  }

  renderer.domElement.style.cursor = 'grab';
  hoverTooltip.classList.add('hidden');
});

renderer.domElement.addEventListener('pointerleave', () => {
  heroTree.setHoverPoint(null);
  hoverTooltip.classList.add('hidden');
});

let currentGiftIdx = 0;

function openGiftModal(index) {
  const gift = CHRISTMAS_GIFTS[index % CHRISTMAS_GIFTS.length];
  giftModalTag.textContent = gift.tag;
  giftModalTitle.textContent = gift.title;
  giftModalDesc.textContent = gift.description;
  giftModalQuote.textContent = gift.quote;
  giftModal.classList.remove('hidden');
  giftShowcase.showGift(gift.id);
  triggerDialogue('GIFT_BOX', gift.voiceIndex);
}

renderer.domElement.addEventListener('pointerup', (e) => {
  const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
  if (moved > 7) return;

  updatePointer(e);
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(interactiveRoots, false);
  if (hits.length === 0) return;

  const hit = hits[0];
  const id = hit.object.userData.interactiveId;

  if (id === 'CHRISTMAS_TREE') {
    handleOrnamentAttachResult(heroTree.attachOrnament(state.selectedOrnament, hit.point));
  } else if (id === 'MEPHISTO_RAVEN') {
    mephistoPulseTime = 0.85;
    audioManager.playSfx('crow');
    spawnSparkleBurst(new THREE.Vector3(mephistoBasePos.x, 2.85, mephistoBasePos.z), 0xe62042, 36);
    triggerDialogue('MEPHISTO_RAVEN');
  } else if (id === 'GIFT_BOX') {
    giftOpened = true;
    giftBroochGroup.visible = true;
    audioManager.playSfx('chime');
    spawnSparkleBurst(new THREE.Vector3(0, 0.9, 2.5), 0xffd782, 46);
    openGiftModal(currentGiftIdx);
    currentGiftIdx = (currentGiftIdx + 1) % CHRISTMAS_GIFTS.length;
  } else if (id === 'FIREPLACE') {
    const level = livingRoom.cycleFireLevel();
    audioManager.setFireLevel(level);
    audioManager.playSfx('chime');
    spawnSparkleBurst(new THREE.Vector3(0, 2.6, -15.5), 0xff9442, 36);
    triggerDialogue('FIREPLACE');
  } else if (id === 'GUN_WALL') {
    audioManager.playSfx('chime');
    triggerDialogue('GUN_WALL');
  } else if (id === 'EAST_LOUNGE') {
    audioManager.playSfx('chime');
    triggerDialogue('EAST_LOUNGE');
  }
});

/* ============================================================================
 * 7. UI 按钮绑定
 * ============================================================================ */
btnEnter.addEventListener('click', async () => {
  await audioManager.unlock();
  introOverlay.classList.add('hidden');
  triggerDialogue('WELCOME');
});

btnBgmMute.addEventListener('click', () => {
  const muted = audioManager.toggleBgmMute();
  btnBgmMute.classList.toggle('active', !muted);
});

btnAmbientMute.addEventListener('click', () => {
  const muted = audioManager.toggleAmbientMute();
  btnAmbientMute.classList.toggle('active', !muted);
});

document.querySelectorAll('.ornament-chip').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.ornament-chip').forEach((b) => b.classList.remove('selected'));
    btn.classList.add('selected');
    state.selectedOrnament = btn.dataset.ornament || 'ruby_orb';
    handleOrnamentAttachResult(heroTree.attachOrnamentAuto(state.selectedOrnament, camera));
  });
});

btnAutoRotate.addEventListener('click', () => {
  state.autoRotate = !state.autoRotate;
  controls.autoRotate = state.autoRotate;
  btnAutoRotate.classList.toggle('action-btn-gold', state.autoRotate);
  autorotateLabelEl.textContent = state.autoRotate ? '暂停环视' : '360° 环视';
});

btnScatterToggle.addEventListener('click', () => {
  const scattered = heroTree.toggleScatter();
  audioManager.playSfx('chime');
  if (scatterIconEl) scatterIconEl.textContent = scattered ? '🎄' : '✨';
  scatterLabelEl.textContent = scattered ? '汇聚成树' : '星河散开';
  btnScatterToggle.classList.toggle('action-btn-gold', scattered);
  triggerDialogue(scattered ? 'TREE_SCATTER' : 'TREE_ASSEMBLE');
});

btnFirework.addEventListener('click', () => {
  audioManager.playSfx('firework');
  fireworkSystem.launchBurst(new THREE.Vector3(-4.2, 8.6, -3.5));
  fireworkSystem.launchBurst(new THREE.Vector3(4.5, 9.2, -3.2));
  triggerDialogue('FIREWORK');
});

btnOpenGift.addEventListener('click', () => {
  giftOpened = true;
  giftBroochGroup.visible = true;
  audioManager.playSfx('chime');
  spawnSparkleBurst(new THREE.Vector3(0, 0.9, 2.5), 0xffd782, 46);
  openGiftModal(currentGiftIdx);
  currentGiftIdx = (currentGiftIdx + 1) % CHRISTMAS_GIFTS.length;
});

btnMoodToggle.addEventListener('click', () => {
  state.mood = state.mood === 'warm' ? 'midnight' : 'warm';
  livingRoom.setMood(state.mood);
  if (state.mood === 'warm') {
    moodLabelEl.textContent = '暖金辉光';
    ambientLight.color.setHex(0x2c2434);
    ambientLight.intensity = 0.65;
    treeCoreLightLow.intensity = 4.8;
    treeCoreLightHigh.intensity = 3.6;
    triggerDialogue('MOOD_WARM');
  } else {
    moodLabelEl.textContent = '静谧星夜';
    ambientLight.color.setHex(0x13192b);
    ambientLight.intensity = 0.36;
    treeCoreLightLow.intensity = 3.5;
    treeCoreLightHigh.intensity = 2.6;
    triggerDialogue('MOOD_MIDNIGHT');
  }
});

btnCamera.addEventListener('click', () => {
  audioManager.playSfx('shutter');
  uiLayer.classList.add('ui-hidden');
  hoverTooltip.classList.add('hidden');

  requestAnimationFrame(() => {
    composer.render();
    const glCanvas = renderer.domElement;

    const out = document.createElement('canvas');
    out.width = 1280;
    out.height = 1140;
    const ctx = out.getContext('2d');

    ctx.fillStyle = '#120e12';
    ctx.fillRect(0, 0, out.width, out.height);

    ctx.strokeStyle = '#d8af6c';
    ctx.lineWidth = 4;
    ctx.strokeRect(26, 26, out.width - 52, out.height - 52);
    ctx.strokeStyle = 'rgba(166, 28, 51, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(38, 38, out.width - 76, out.height - 76);

    const frameX = 64;
    const frameY = 66;
    const frameW = out.width - 128;
    const frameH = 760;
    const srcRatio = glCanvas.width / glCanvas.height;
    const dstRatio = frameW / frameH;
    let sx = 0;
    let sy = 0;
    let sw = glCanvas.width;
    let sh = glCanvas.height;
    if (srcRatio > dstRatio) {
      sw = glCanvas.height * dstRatio;
      sx = (glCanvas.width - sw) / 2;
    } else {
      sh = glCanvas.width / dstRatio;
      sy = (glCanvas.height - sh) / 2;
    }
    ctx.drawImage(glCanvas, sx, sy, sw, sh, frameX, frameY, frameW, frameH);

    ctx.strokeStyle = 'rgba(216, 175, 108, 0.7)';
    ctx.lineWidth = 2;
    ctx.strokeRect(frameX, frameY, frameW, frameH);

    const now = new Date();
    const dateStr = `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, '0')}.${String(now.getDate()).padStart(2, '0')} · N109 ZONE`;
    const quote = POLAROID_QUOTES[Math.floor(Math.random() * POLAROID_QUOTES.length)];

    ctx.fillStyle = '#d8af6c';
    ctx.font = '600 22px "Cinzel", serif';
    ctx.textAlign = 'left';
    ctx.fillText(dateStr, 68, 902);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#e65a6e';
    ctx.font = '600 22px "Noto Serif SC", serif';
    ctx.fillText(`羁绊心动 ${state.affection}%`, out.width - 68, 902);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#f5ece2';
    ctx.font = '500 28px "Noto Serif SC", serif';
    ctx.fillText(quote, 68, 976);

    ctx.fillStyle = 'rgba(216, 175, 108, 0.7)';
    ctx.font = '500 18px "Noto Serif SC", serif';
    ctx.fillText(
      `圣诞树装扮进度：${state.placedOrnamentsCount} / ${heroTree.anchorSlots.length}`,
      68,
      1042,
    );

    state.latestPolaroidUrl = out.toDataURL('image/png');
    polaroidPreviewImg.src = state.latestPolaroidUrl;

    uiLayer.classList.remove('ui-hidden');
    polaroidModal.classList.remove('hidden');
  });
});

btnPolaroidClose.addEventListener('click', () => {
  polaroidModal.classList.add('hidden');
});

btnPolaroidDownload.addEventListener('click', () => {
  if (!state.latestPolaroidUrl) return;
  const link = document.createElement('a');
  link.download = `sylus-christmas-polaroid-${Date.now()}.png`;
  link.href = state.latestPolaroidUrl;
  link.click();
});

btnGiftNext.addEventListener('click', () => {
  audioManager.playSfx('chime');
  openGiftModal(currentGiftIdx);
  currentGiftIdx = (currentGiftIdx + 1) % CHRISTMAS_GIFTS.length;
});

[btnGiftClose, btnGiftCloseX].forEach((btn) => {
  btn.addEventListener('click', () => {
    giftModal.classList.add('hidden');
    giftShowcase.stop();
  });
});

/* ============================================================================
 * 8. 主渲染循环与响应式缩放
 * ============================================================================ */
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.getElapsedTime();

  livingRoom.update(elapsed);
  heroTree.update(dt, elapsed, camera);
  fireworkSystem.update(dt, elapsed);

  const warmPulse = 1 + Math.sin(elapsed * 2.6) * 0.08;
  const baseLow = state.mood === 'warm' ? 4.8 : 3.5;
  const baseHigh = state.mood === 'warm' ? 3.6 : 2.6;
  treeCoreLightLow.intensity = baseLow * warmPulse;
  treeCoreLightHigh.intensity = baseHigh * warmPulse;

  // 严格使用 YXZ 纯水平朝向角，无论视角转到 360° 哪个方位，梅菲斯特与灯杆绝不会倒立或歪斜
  if (mephistoBillboard) {
    const dx = camera.position.x - mephistoBasePos.x;
    const dz = camera.position.z - mephistoBasePos.z;
    mephistoBillboard.rotation.set(0, Math.atan2(dx, dz), 0);
    mephistoBillboard.position.y = mephistoBasePos.y;
  }
  if (mephistoLampLight) {
    if (mephistoPulseTime > 0) {
      mephistoPulseTime = Math.max(0, mephistoPulseTime - dt);
      mephistoLampLight.intensity = 3.6 + Math.sin(mephistoPulseTime * Math.PI * 2) * 2.4;
    } else {
      mephistoLampLight.intensity = 3.6;
    }
  }

  if (giftBroochGroup.visible) {
    giftBroochGroup.rotation.y += dt * 1.4;
    giftBroochGroup.position.y = 1.25 + Math.sin(elapsed * 2.4) * 0.07;
  }

  for (let i = sparkleBursts.length - 1; i >= 0; i -= 1) {
    const b = sparkleBursts[i];
    b.age += dt;
    const pos = b.pts.geometry.attributes.position;
    for (let j = 0; j < b.vels.length; j += 1) {
      pos.setX(j, pos.getX(j) + b.vels[j].x * dt);
      pos.setY(j, pos.getY(j) + b.vels[j].y * dt);
      pos.setZ(j, pos.getZ(j) + b.vels[j].z * dt);
      b.vels[j].y -= dt * 1.25;
    }
    pos.needsUpdate = true;
    b.pts.material.opacity = Math.max(0, 1 - b.age / b.life);
    if (b.age >= b.life) {
      scene.remove(b.pts);
      b.pts.geometry.dispose();
      b.pts.material.dispose();
      sparkleBursts.splice(i, 1);
    }
  }

  if (cameraFocusAnim) {
    const nowMs = performance.now();
    const goalPos = cameraFocusAnim.returning ? DEFAULT_CAM_POS : cameraFocusAnim.goalPos;
    const goalTarget = cameraFocusAnim.returning ? DEFAULT_CAM_TARGET : cameraFocusAnim.goalTarget;
    camera.position.lerp(goalPos, dt * 3.8);
    controls.target.lerp(goalTarget, dt * 3.8);
    if (!cameraFocusAnim.returning && nowMs > cameraFocusAnim.until) {
      cameraFocusAnim.returning = true;
    } else if (
      cameraFocusAnim.returning &&
      camera.position.distanceTo(DEFAULT_CAM_POS) < 0.08
    ) {
      cameraFocusAnim = null;
    }
  }

  controls.update();
  composer.render();
}

animate();

window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
  heroTree.shaderMaterial.uniforms.uPixelRatio.value = Math.min(window.devicePixelRatio || 1, 2);
});
