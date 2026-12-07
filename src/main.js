import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

import { AudioManager } from './audio/AudioManager.js';
import { CHRISTMAS_GIFTS, POLAROID_QUOTES, VOICE_LINES } from './config/voiceLines.js';
import { HeroChristmasTree } from './scene/HeroChristmasTree.js';
import { FireworkSystem } from './scene/FireworkSystem.js';
import { GothicLivingRoom } from './scene/GothicLivingRoom.js';
import { HandGestureController } from './vision/HandGestureController.js';

/* ============================================================================
 * 1. 全局状态与 DOM 引用
 * ============================================================================ */
const state = {
  affection: 20,
  placedOrnamentsCount: 0,
  uploadedPhotos: [], // { url, img }
  selectedPhotoIdx: -1,
  gestureEnabled: false,
  mood: 'warm', // 'warm' | 'midnight'
  autoRotate: false,
  voiceCycleCounters: {},
  latestPolaroidUrl: null,
};

const audioManager = new AudioManager();

function trackEvent(eventName, params = {}) {
  try {
    if (typeof window.gtag === 'function') {
      window.gtag('event', eventName, params);
    }
  } catch {
    // ignore analytics errors
  }
}

const container = document.getElementById('scene-container');
const introOverlay = document.getElementById('intro-overlay');
const btnEnter = document.getElementById('btn-enter');
const uiLayer = document.getElementById('ui-layer');
const hoverTooltip = document.getElementById('hover-tooltip');
const affectionValueEl = document.getElementById('affection-value');
const affectionFillEl = document.getElementById('affection-fill');
const affectionDeltaEl = document.getElementById('affection-delta');

const controlDock = document.getElementById('control-dock');
const btnTogglePanel = document.getElementById('btn-toggle-panel');
const btnLightCeremony = document.getElementById('btn-light-ceremony');
const btnVinylPlayer = document.getElementById('btn-vinyl-player');

const btnBgmMute = document.getElementById('btn-bgm-mute');
const btnAmbientMute = document.getElementById('btn-ambient-mute');
const btnSfxMute = document.getElementById('btn-sfx-mute');
const dialogueBubble = document.getElementById('dialogue-bubble');
const dialogueSpeaker = document.getElementById('dialogue-speaker');
const dialogueText = document.getElementById('dialogue-text');
const voiceIndicator = document.getElementById('voice-indicator');
const slotCounterEl = document.getElementById('slot-counter');
const photoPopoverEl = document.getElementById('photo-popover');
const btnPhotoDrawer = document.getElementById('btn-photo-drawer');
const photoOrnamentInput = document.getElementById('photo-ornament-input');
const btnPhotoUpload = document.getElementById('btn-photo-upload');
const btnPhotoHang = document.getElementById('btn-photo-hang');
const btnPhotoClear = document.getElementById('btn-photo-clear');
const photoTrayEl = document.getElementById('photo-tray');
const btnGestureToggle = document.getElementById('btn-gesture-toggle');
const gestureBtnLabelEl = document.getElementById('gesture-btn-label');
const gestureVideoEl = document.getElementById('gesture-video');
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
const photoViewerModal = document.getElementById('photo-viewer-modal');
const photoViewerImg = document.getElementById('photo-viewer-img');
const btnPhotoViewerClose = document.getElementById('btn-photo-viewer-close');
const btnPhotoViewerRemove = document.getElementById('btn-photo-viewer-remove');
let viewingPhotoSlot = null;

const giftModal = document.getElementById('gift-modal');
const giftModalTag = document.getElementById('gift-modal-tag');
const giftModalTitle = document.getElementById('gift-modal-title');
const gift2dCanvas = document.getElementById('gift-2d-canvas');
const giftModalDesc = document.getElementById('gift-modal-desc');
const giftModalQuote = document.getElementById('gift-modal-quote');
const btnGiftNext = document.getElementById('btn-gift-next');
const btnGiftClose = document.getElementById('btn-gift-close');
const btnGiftCloseX = document.getElementById('btn-gift-close-x');

const vinylModal = document.getElementById('vinyl-modal');
const btnVinylClose = document.getElementById('btn-vinyl-close');
const vinylDisc = document.getElementById('vinyl-disc');
const vinylTrackName = document.getElementById('vinyl-track-name');
const bgmFileInput = document.getElementById('bgm-file-input');
const vinylUrlInput = document.getElementById('vinyl-url-input');
const btnVinylUrlPlay = document.getElementById('btn-vinyl-url-play');
const vinylEmbedWrap = document.getElementById('vinyl-embed-wrap');
const vinylEmbedIframe = document.getElementById('vinyl-embed-iframe');
const btnVinylUpload = document.getElementById('btn-vinyl-upload');
const btnVinylPlayToggle = document.getElementById('btn-vinyl-play-toggle');
const btnVinylRestore = document.getElementById('btn-vinyl-restore');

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
  preserveDrawingBuffer: true,
  powerPreference: 'high-performance',
});
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
container.appendChild(renderer.domElement);

const pmremGenerator = new THREE.PMREMGenerator(renderer);
scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.78;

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
controls.maxDistance = 15.6;
controls.autoRotate = false;
controls.autoRotateSpeed = 1.15;
controls.update();

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.54,
  0.46,
  0.88,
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
  '圣诞树 · 挂照片',
);
registerInteractive(
  heroTree.giftHitProxy,
  'GIFT_BOX',
  '礼盒 · 拆礼物',
);

let mephistoBillboard = null;
let mephistoLampLight = null;
const mephistoBasePos = new THREE.Vector3(3.65, 1.72, 2.25);
let mephistoPulseTime = 0;

function createChromaKeyedCanvas(image) {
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
  return c;
}

function createChromaKeyedTexture(image) {
  const c = createChromaKeyedCanvas(image);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

function buildMephistoPerch() {
  const mat = new THREE.MeshBasicMaterial({
    transparent: true,
    alphaTest: 0.08,
    side: THREE.DoubleSide,
  });

  mephistoBillboard = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 3.55), mat);
  mephistoBillboard.rotation.order = 'YXZ';
  mephistoBillboard.position.copy(mephistoBasePos);
  registerInteractive(mephistoBillboard, 'MEPHISTO_RAVEN', '梅菲斯特');
  scene.add(mephistoBillboard);

  mephistoLampLight = new THREE.PointLight(0xffb45a, 3.6, 8.5, 1.5);
  mephistoLampLight.position.set(mephistoBasePos.x, 2.05, mephistoBasePos.z + 0.3);
  scene.add(mephistoLampLight);

  const loader = new THREE.TextureLoader();
  loader.load(
    'textures/mephisto_raven.png',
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
      img.src = 'textures/mephisto_raven_raw.jpg';
    },
  );
}

buildMephistoPerch();
const fireworkSystem = new FireworkSystem(scene, softBokehTex);

/* ============================================================================
 * 5. 高奢 2D 礼物图鉴渲染（暗夜丝绒聚光背景 + 无绿边精致珠宝）
 * ============================================================================ */
const giftImageCache = new Map();

function drawGiftBackdrop(ctx, w, h) {
  // 深黑曜石丝绒径向聚光灯背景
  const bgGrad = ctx.createRadialGradient(w * 0.5, h * 0.44, 24, w * 0.5, h * 0.5, w * 0.62);
  bgGrad.addColorStop(0, '#3a121f');
  bgGrad.addColorStop(0.45, '#190d14');
  bgGrad.addColorStop(1, '#09070b');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  // 柔和暖金顶光光晕
  const spotGrad = ctx.createRadialGradient(w * 0.5, h * 0.32, 10, w * 0.5, h * 0.42, w * 0.38);
  spotGrad.addColorStop(0, 'rgba(248, 212, 140, 0.22)');
  spotGrad.addColorStop(0.6, 'rgba(216, 175, 108, 0.06)');
  spotGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = spotGrad;
  ctx.fillRect(0, 0, w, h);

  // 细微金色星尘光斑
  for (let i = 0; i < 24; i += 1) {
    const px = ((i * 197 + 61) % 100) * 0.01 * w;
    const py = ((i * 131 + 37) % 100) * 0.01 * h;
    const r = 1.2 + (i % 4) * 0.9;
    ctx.beginPath();
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 224, 158, 0.32)' : 'rgba(217, 50, 75, 0.2)';
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 古金双层极细画框
  ctx.strokeStyle = 'rgba(216, 175, 108, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(18, 18, w - 36, h - 36);
  ctx.strokeStyle = 'rgba(216, 175, 108, 0.18)';
  ctx.lineWidth = 1;
  ctx.strokeRect(26, 26, w - 52, h - 52);
}

function renderLuxury2DGiftCard(canvas, imageUrl) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  drawGiftBackdrop(ctx, w, h);

  const paintPhoto = (img) => {
    ctx.clearRect(0, 0, w, h);

    // 居中裁切高清铺满画幅（cover）
    const scale = Math.max(w / img.width, h / img.height);
    const dw = img.width * scale;
    const dh = img.height * scale;
    const dx = (w - dw) * 0.5;
    const dy = (h - dh) * 0.5;
    ctx.drawImage(img, dx, dy, dw, dh);

    // 极轻电影暗角，提升高奢图鉴质感
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.28, w * 0.5, h * 0.5, w * 0.66);
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, 'rgba(6, 4, 8, 0.42)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    // 香槟金双层极细画框
    ctx.strokeStyle = 'rgba(216, 175, 108, 0.52)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(14, 14, w - 28, h - 28);
    ctx.strokeStyle = 'rgba(216, 175, 108, 0.22)';
    ctx.lineWidth = 1;
    ctx.strokeRect(21, 21, w - 42, h - 42);
  };

  if (giftImageCache.has(imageUrl)) {
    paintPhoto(giftImageCache.get(imageUrl));
    return;
  }

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    giftImageCache.set(imageUrl, img);
    paintPhoto(img);
  };
  img.src = imageUrl;
}

// 首屏加载完成后在后台静默预加载 5 张礼物图，点开礼盒与切换下一件时 0 延迟秒出
function preloadGiftImages() {
  CHRISTMAS_GIFTS.forEach((gift) => {
    if (giftImageCache.has(gift.image)) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      giftImageCache.set(gift.image, img);
    };
    img.src = gift.image;
  });
}
setTimeout(preloadGiftImages, 1200);

/* ============================================================================
 * 6. 对话字幕、好感度与点亮仪式触发
 * ============================================================================ */
let typewriterTimer = null;
let cameraFocusAnim = null;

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

function runTreeLightingCeremony(dialogueKey = 'LIGHTING_CEREMONY') {
  audioManager.playSfx('lighting');
  triggerDialogue(dialogueKey);
  heroTree.startLightingCeremony((topperWorld) => {
    spawnSparkleBurst(topperWorld, 0xffe49e, 72);
    fireworkSystem.launchBurst(new THREE.Vector3(-3.8, 8.4, -2.5));
    fireworkSystem.launchBurst(new THREE.Vector3(3.8, 8.8, -2.5));
  });
}

function renderPhotoTray() {
  photoTrayEl.innerHTML = '';
  if (state.uploadedPhotos.length === 0) {
    const empty = document.createElement('span');
    empty.className = 'photo-tray-empty';
    empty.textContent = '选照片后点击圣诞树即可挂上';
    photoTrayEl.appendChild(empty);
    return;
  }

  state.uploadedPhotos.forEach((item, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `photo-thumb${idx === state.selectedPhotoIdx ? ' selected' : ''}`;
    btn.title = `第 ${idx + 1} 张照片 · 点击选中`;
    const img = document.createElement('img');
    img.src = item.url;
    img.alt = `照片 ${idx + 1}`;
    btn.appendChild(img);
    btn.addEventListener('click', () => {
      state.selectedPhotoIdx = idx;
      renderPhotoTray();
    });
    photoTrayEl.appendChild(btn);
  });
}

function openPhotoViewer(url, slotName = null) {
  if (!url) return;
  viewingPhotoSlot = slotName;
  photoViewerImg.src = url;
  btnPhotoViewerRemove.classList.toggle('hidden', !slotName);
  photoViewerModal.classList.remove('hidden');
}

function hangSelectedPhoto(worldHitPoint = null) {
  if (state.uploadedPhotos.length === 0) {
    photoOrnamentInput.click();
    return;
  }
  const idx = Math.max(0, Math.min(state.selectedPhotoIdx, state.uploadedPhotos.length - 1));
  const chosen = state.uploadedPhotos[idx];
  const res = worldHitPoint
    ? heroTree.attachPhotoOrnament(chosen.img, worldHitPoint, chosen.url)
    : heroTree.attachPhotoOrnamentAuto(chosen.img, camera, chosen.url);
  handleOrnamentAttachResult(res);

  // 挂完后自动切到下一张照片，方便连续一张张挂上去
  if (res.newlyAdded && state.uploadedPhotos.length > 1) {
    state.selectedPhotoIdx = (idx + 1) % state.uploadedPhotos.length;
    renderPhotoTray();
  }
}

function handleOrnamentAttachResult(res) {
  state.placedOrnamentsCount = res.placed;
  slotCounterEl.textContent = `${res.placed} / ${res.total}`;
  audioManager.playSfx('chime');
  if (res.newlyAdded) trackEvent('hang_photo', { placed: res.placed });
  triggerDialogue(res.isFull ? 'CHRISTMAS_TREE_FULL' : 'CHRISTMAS_TREE');
}

function syncScatterUi(scattered) {
  if (scatterIconEl) scatterIconEl.textContent = scattered ? '🎄' : '🌌';
  scatterLabelEl.textContent = scattered ? '汇聚' : '星河';
  btnScatterToggle.classList.toggle('dock-btn-gold', scattered);
}

function syncBgmUiState() {
  const isPlaying = !audioManager.bgmMuted;
  btnBgmMute.classList.toggle('active', isPlaying);
  vinylDisc.classList.toggle('spinning', isPlaying);
  btnVinylPlayToggle.textContent = isPlaying ? '⏸ 暂停乐曲' : '▶ 继续播放';
  vinylTrackName.textContent = audioManager.customBgmTrackName;
}

function openVinylModal(withDialogue = false) {
  syncBgmUiState();
  vinylModal.classList.remove('hidden');
  if (withDialogue) {
    triggerDialogue('EAST_LOUNGE');
  }
}

/* ============================================================================
 * 7. Raycaster 悬停与点击交互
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

  const photoHits = heroTree.photoMeshes.length > 0
    ? raycaster.intersectObjects(heroTree.photoMeshes, false)
    : [];
  if (photoHits.length > 0) {
    renderer.domElement.style.cursor = 'pointer';
    hoverTooltip.textContent = '查看照片';
    hoverTooltip.classList.remove('hidden');
    const tipWidth = hoverTooltip.offsetWidth || 80;
    const nearRightEdge = e.clientX + 24 + tipWidth > window.innerWidth;
    hoverTooltip.style.transform = nearRightEdge
      ? 'translate(calc(-100% - 16px), -50%)'
      : 'translate(18px, -50%)';
    hoverTooltip.style.left = `${e.clientX}px`;
    hoverTooltip.style.top = `${Math.min(window.innerHeight - 24, Math.max(24, e.clientY))}px`;
    return;
  }

  const hits = raycaster.intersectObjects(interactiveRoots, false);
  if (hits.length > 0) {
    renderer.domElement.style.cursor = 'pointer';
    hoverTooltip.textContent = hits[0].object.userData.label;
    hoverTooltip.classList.remove('hidden');
    const tipWidth = hoverTooltip.offsetWidth || 96;
    const nearRightEdge = e.clientX + 24 + tipWidth > window.innerWidth;
    hoverTooltip.style.transform = nearRightEdge
      ? 'translate(calc(-100% - 16px), -50%)'
      : 'translate(18px, -50%)';
    hoverTooltip.style.left = `${e.clientX}px`;
    hoverTooltip.style.top = `${Math.min(window.innerHeight - 24, Math.max(24, e.clientY))}px`;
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
  renderLuxury2DGiftCard(gift2dCanvas, gift.image);
  trackEvent('open_gift', { gift_id: gift.id });
  triggerDialogue('GIFT_BOX', gift.voiceIndex);
}

renderer.domElement.addEventListener('pointerup', (e) => {
  const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
  if (moved > 7) return;

  updatePointer(e);
  raycaster.setFromCamera(pointer, camera);

  // 优先检测是否点击了挂在圣诞树上的照片（点击放大查看）
  const photoHits = heroTree.photoMeshes.length > 0
    ? raycaster.intersectObjects(heroTree.photoMeshes, false)
    : [];
  if (photoHits.length > 0) {
    const { photoUrl, slotName } = photoHits[0].object.userData;
    if (photoUrl) {
      audioManager.playSfx('chime');
      openPhotoViewer(photoUrl, slotName || null);
      return;
    }
  }

  const hits = raycaster.intersectObjects(interactiveRoots, false);
  if (hits.length === 0) return;

  const hit = hits[0];
  const id = hit.object.userData.interactiveId;

  if (id === 'CHRISTMAS_TREE') {
    hangSelectedPhoto(hit.point);
  } else if (id === 'MEPHISTO_RAVEN') {
    mephistoPulseTime = 0.85;
    audioManager.playSfx('crow');
    spawnSparkleBurst(new THREE.Vector3(mephistoBasePos.x, 2.85, mephistoBasePos.z), 0xe62042, 36);
    triggerDialogue('MEPHISTO_RAVEN');
  } else if (id === 'GIFT_BOX') {
    audioManager.playSfx('chime');
    spawnSparkleBurst(new THREE.Vector3(0, 0.9, 2.5), 0xffd782, 46);
    openGiftModal(currentGiftIdx);
    currentGiftIdx = (currentGiftIdx + 1) % CHRISTMAS_GIFTS.length;
  } else if (id === 'FIREPLACE') {
    const level = livingRoom.cycleFireLevel();
    audioManager.setFireLevel(level);
    audioManager.playSfx('fireplace');
    spawnSparkleBurst(new THREE.Vector3(0, 2.6, -15.5), 0xff9442, 36);
    triggerDialogue('FIREPLACE');
  } else if (id === 'GUN_WALL') {
    audioManager.playSfx('chime');
    triggerDialogue('GUN_WALL');
  } else if (id === 'EAST_LOUNGE') {
    // 点击东侧黑胶唱片墙直接打开黑胶点歌机，允许用户放入自己的 BGM
    audioManager.playSfx('chime');
    openVinylModal(true);
  }
});

/* ============================================================================
 * 8. UI 按钮与黑胶点歌机绑定
 * ============================================================================ */
btnEnter.addEventListener('click', async () => {
  await audioManager.unlock();
  introOverlay.classList.add('hidden');
  syncBgmUiState();
  trackEvent('enter_room');
  // 推门进入客厅即刻开启自下而上星光点亮仪式
  runTreeLightingCeremony('LIGHTING_CEREMONY');
});

btnTogglePanel.addEventListener('click', () => {
  const isOpen = controlDock.classList.toggle('open');
  btnTogglePanel.setAttribute('aria-expanded', String(isOpen));
  const hubLabel = btnTogglePanel.querySelector('.hub-label');
  if (hubLabel) hubLabel.textContent = isOpen ? '收起' : '菜单';
  if (!isOpen) {
    photoPopoverEl.classList.add('hidden');
    btnPhotoDrawer.classList.remove('active');
  }
});

btnPhotoDrawer.addEventListener('click', () => {
  const willShow = photoPopoverEl.classList.contains('hidden');
  photoPopoverEl.classList.toggle('hidden', !willShow);
  btnPhotoDrawer.classList.toggle('active', willShow);
});

btnLightCeremony.addEventListener('click', async () => {
  await audioManager.unlock();
  runTreeLightingCeremony('LIGHTING_CEREMONY');
});

btnVinylPlayer.addEventListener('click', async () => {
  await audioManager.unlock();
  openVinylModal(false);
});

btnVinylClose.addEventListener('click', () => {
  vinylModal.classList.add('hidden');
});

btnVinylUpload.addEventListener('click', () => {
  bgmFileInput.click();
});

function clearVinylEmbed() {
  vinylEmbedIframe.src = '';
  vinylEmbedWrap.classList.add('hidden');
}

async function resolveShortUrlIfNeeded(raw) {
  const shortMatch = raw.match(/https?:\/\/163cn\.tv\/[A-Za-z0-9]+/i);
  if (!shortMatch) return raw;
  const shortUrl = shortMatch[0];
  try {
    const res = await fetch(`https://unshorten.me/json/${shortUrl}`);
    if (res.ok) {
      const data = await res.json();
      if (data?.resolved_url) {
        return `${raw} ${data.resolved_url}`;
      }
    }
  } catch {
    // ignore network failure
  }
  return raw;
}

async function handlePlayOnlineMusicUrl() {
  const rawInput = (vinylUrlInput.value || '').trim();
  if (!rawInput) return;

  // 不在此处 await unlock，保持 iOS Safari 点击手势链不断裂
  if (!audioManager.isUnlocked) {
    audioManager.unlock();
  }

  // 尝试提取分享文案里的歌名（如《不设防禁区》）
  const titleMatch = rawInput.match(/《([^》]+)》/);
  const extractedTitle = titleMatch ? titleMatch[1] : null;

  let raw = rawInput;
  if (/163cn\.tv/i.test(raw) && !/[?&]id=\d+|\/(?:song|playlist)\/\d+/i.test(raw)) {
    vinylTrackName.textContent = '正在解析网易云短链接…';
    raw = await resolveShortUrlIfNeeded(raw);
    if (!/[?&]id=\d+|\/(?:song|playlist)\/\d+/i.test(raw)) {
      vinylTrackName.textContent = '短链接解析超时，请稍后重试或复制带 id 的链接';
      return;
    }
  }

  // 1. 自动识别网易云音乐单曲 / 歌单链接（兼容桌面端、移动端 m/song、163cn.tv 展开后及 /song/数字）
  const isNetease = /163\.com|163cn\.tv/i.test(raw);
  const playlistMatch =
    raw.match(/playlist\?[^#\s]*id=(\d+)/i) || raw.match(/\/playlist\/(\d+)/i);
  const songMatch =
    raw.match(/song\?[^#\s]*id=(\d+)/i) ||
    raw.match(/\/song\/(\d+)/i) ||
    raw.match(/[?&]id=(\d+)/i);

  if (isNetease && (playlistMatch || songMatch)) {
    const isPlaylist = Boolean(playlistMatch);
    const id = isPlaylist ? playlistMatch[1] : songMatch[1];
    const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
    const displayName = extractedTitle || (isPlaylist ? `网易云歌单 #${id}` : `网易云单曲 #${id}`);

    // 单曲优先尝试官方 MP3 外链直链（支持秦彻讲话自动压低音量）
    if (!isPlaylist) {
      const outerMp3 = `https://music.163.com/song/media/outer/url?id=${id}.mp3`;
      clearVinylEmbed();
      try {
        await audioManager.loadCustomBgmUrl(outerMp3, displayName);
        syncBgmUiState();
        audioManager.playSfx('chime');
        triggerDialogue('CUSTOM_BGM');
        return;
      } catch {
        // iOS 异步短链展开后若系统拦截自动播放，或直链受限，自动回退至网易云官方外链播放器
      }
    }

    const type = isPlaylist ? 0 : 2;
    const autoFlag = isMobile ? 0 : 1;
    const embedUrl = `https://music.163.com/outchain/player?type=${type}&id=${id}&auto=${autoFlag}&height=66`;
    vinylEmbedIframe.src = embedUrl;
    vinylEmbedWrap.classList.remove('hidden');
    audioManager.setExternalEmbedPlaying(
      isMobile ? `${displayName}（点下方 ▶ 播放）` : displayName,
    );
    syncBgmUiState();
    audioManager.playSfx('chime');
    triggerDialogue('CUSTOM_BGM');
    return;
  }

  // 2. 提取任意在线音频直链（http/https）
  const urlMatch = raw.match(/https?:\/\/[^\s"'<>]+/i);
  if (!urlMatch) {
    vinylTrackName.textContent = '未识别到有效链接，请粘贴网易云或 MP3 链接';
    return;
  }

  const directUrl = urlMatch[0];
  clearVinylEmbed();
  try {
    const cleanName =
      extractedTitle ||
      decodeURIComponent(directUrl.split('/').pop()?.split('?')[0] || '在线黑胶音乐').replace(
        /\.[^/.]+$/,
        '',
      );
    await audioManager.loadCustomBgmUrl(directUrl, cleanName || '在线黑胶音乐');
    syncBgmUiState();
    audioManager.playSfx('chime');
    triggerDialogue('CUSTOM_BGM');
  } catch {
    vinylTrackName.textContent = '该外链暂不支持直接播放，请换网易云链接或本地 MP3';
  }
}

btnVinylUrlPlay.addEventListener('click', handlePlayOnlineMusicUrl);
vinylUrlInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') handlePlayOnlineMusicUrl();
});

bgmFileInput.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    clearVinylEmbed();
    await audioManager.loadCustomBgm(file);
    syncBgmUiState();
    audioManager.playSfx('chime');
    triggerDialogue('CUSTOM_BGM');
  } catch {
    // ignore decode errors
  } finally {
    bgmFileInput.value = '';
  }
});

btnVinylPlayToggle.addEventListener('click', async () => {
  await audioManager.unlock();
  audioManager.toggleBgmMute();
  syncBgmUiState();
});

btnVinylRestore.addEventListener('click', async () => {
  await audioManager.unlock();
  clearVinylEmbed();
  audioManager.restoreDefaultBgm();
  syncBgmUiState();
  audioManager.playSfx('chime');
});

btnBgmMute.addEventListener('click', () => {
  if (!audioManager.bgmEl && !audioManager.bgmDirectAudio && !audioManager.isExternalEmbed) {
    openVinylModal(false);
    return;
  }
  if (audioManager.isExternalEmbed) {
    openVinylModal(false);
    return;
  }
  audioManager.toggleBgmMute();
  syncBgmUiState();
});

btnPhotoViewerClose.addEventListener('click', () => {
  photoViewerModal.classList.add('hidden');
  viewingPhotoSlot = null;
});

btnPhotoViewerRemove.addEventListener('click', () => {
  if (!viewingPhotoSlot) return;
  const res = heroTree.removePhotoOrnament(viewingPhotoSlot);
  if (res.removed) {
    state.placedOrnamentsCount = res.placed;
    slotCounterEl.textContent = `${res.placed} / ${res.total}`;
    audioManager.playSfx('chime');
  }
  photoViewerModal.classList.add('hidden');
  viewingPhotoSlot = null;
});

photoViewerModal.addEventListener('click', (e) => {
  if (e.target === photoViewerModal) {
    photoViewerModal.classList.add('hidden');
    viewingPhotoSlot = null;
  }
});

btnAmbientMute.addEventListener('click', () => {
  const muted = audioManager.toggleAmbientMute();
  btnAmbientMute.classList.toggle('active', !muted);
});

btnSfxMute.addEventListener('click', () => {
  const muted = audioManager.toggleSfxMute();
  btnSfxMute.classList.toggle('active', !muted);
});

btnPhotoUpload.addEventListener('click', () => {
  photoOrnamentInput.click();
});

photoOrnamentInput.addEventListener('change', (e) => {
  const files = Array.from(e.target.files || []);
  if (files.length === 0) return;

  const firstNewIdx = state.uploadedPhotos.length;
  let loadedCount = 0;

  files.forEach((file) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      state.uploadedPhotos.push({ url, img });
      loadedCount += 1;
      if (loadedCount === 1) {
        state.selectedPhotoIdx = firstNewIdx;
      }
      renderPhotoTray();
    };
    img.src = url;
  });

  photoOrnamentInput.value = '';
});

btnPhotoHang.addEventListener('click', () => {
  hangSelectedPhoto(null);
});

btnPhotoClear.addEventListener('click', () => {
  heroTree.clearPhotoOrnaments();
  state.placedOrnamentsCount = 0;
  slotCounterEl.textContent = `0 / ${heroTree.anchorSlots.length}`;
  state.uploadedPhotos.forEach((item) => {
    try {
      URL.revokeObjectURL(item.url);
    } catch {
      // ignore
    }
  });
  state.uploadedPhotos = [];
  state.selectedPhotoIdx = -1;
  renderPhotoTray();
  audioManager.playSfx('chime');
});

const gestureController = new HandGestureController({
  videoEl: gestureVideoEl,
  canvasEl: null,
  onStatus: (text) => {
    if (text.includes('加载')) {
      gestureBtnLabelEl.textContent = '加载…';
    } else if (text.includes('权限')) {
      gestureBtnLabelEl.textContent = '手势';
    }
  },
  onGesture: (gesture) => {
    const wantScatter = gesture === 'open';
    const changed = heroTree.setScattered(wantScatter);
    if (changed) {
      syncScatterUi(wantScatter);
      audioManager.playSfx('chime');
      triggerDialogue(wantScatter ? 'TREE_SCATTER' : 'TREE_ASSEMBLE');
    }
  },
});

async function setGestureControlEnabled(enabled) {
  if (!enabled) {
    gestureController.stop();
    state.gestureEnabled = false;
    btnGestureToggle.classList.remove('dock-btn-gold');
    gestureBtnLabelEl.textContent = '手势';
    return;
  }

  await audioManager.unlock();
  btnGestureToggle.classList.add('dock-btn-gold');
  gestureBtnLabelEl.textContent = '启动…';
  const ok = await gestureController.start();
  state.gestureEnabled = ok;
  if (ok) {
    gestureBtnLabelEl.textContent = '已开';
    trackEvent('enable_gesture_control');
  } else {
    btnGestureToggle.classList.remove('dock-btn-gold');
    gestureBtnLabelEl.textContent = '手势';
  }
}

btnGestureToggle.addEventListener('click', () => {
  setGestureControlEnabled(!state.gestureEnabled);
});

btnAutoRotate.addEventListener('click', () => {
  state.autoRotate = !state.autoRotate;
  controls.autoRotate = state.autoRotate;
  btnAutoRotate.classList.toggle('dock-btn-gold', state.autoRotate);
  autorotateLabelEl.textContent = state.autoRotate ? '暂停' : '环视';
});

btnScatterToggle.addEventListener('click', () => {
  const scattered = heroTree.toggleScatter();
  audioManager.playSfx('chime');
  syncScatterUi(scattered);
  triggerDialogue(scattered ? 'TREE_SCATTER' : 'TREE_ASSEMBLE');
});

btnFirework.addEventListener('click', () => {
  audioManager.playSfx('firework');
  fireworkSystem.launchBurst(new THREE.Vector3(-4.2, 8.6, -3.5));
  fireworkSystem.launchBurst(new THREE.Vector3(4.5, 9.2, -3.2));
  trackEvent('launch_firework');
  triggerDialogue('FIREWORK');
});

btnOpenGift.addEventListener('click', () => {
  audioManager.playSfx('chime');
  spawnSparkleBurst(new THREE.Vector3(0, 0.9, 2.5), 0xffd782, 46);
  openGiftModal(currentGiftIdx);
  currentGiftIdx = (currentGiftIdx + 1) % CHRISTMAS_GIFTS.length;
});

btnMoodToggle.addEventListener('click', () => {
  state.mood = state.mood === 'warm' ? 'midnight' : 'warm';
  livingRoom.setMood(state.mood);
  if (state.mood === 'warm') {
    moodLabelEl.textContent = '暖金';
    ambientLight.color.setHex(0x2c2434);
    ambientLight.intensity = 0.65;
    triggerDialogue('MOOD_WARM');
  } else {
    moodLabelEl.textContent = '星夜';
    ambientLight.color.setHex(0x13192b);
    ambientLight.intensity = 0.36;
    triggerDialogue('MOOD_MIDNIGHT');
  }
});

btnCamera.addEventListener('click', () => {
  audioManager.playSfx('shutter');
  trackEvent('take_polaroid');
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
  });
});

/* ============================================================================
 * 9. 主渲染循环与响应式缩放
 * ============================================================================ */
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.getElapsedTime();

  livingRoom.update(elapsed);
  heroTree.update(dt, elapsed, camera);
  fireworkSystem.update(dt, elapsed);

  // 圣诞树灯光随自下而上点亮进度平滑照亮整个 34m 大厅
  const litScale = 0.16 + 0.84 * heroTree.lightProgress;
  const warmPulse = 1 + Math.sin(elapsed * 2.6) * 0.08;
  const baseLow = state.mood === 'warm' ? 4.8 : 3.5;
  const baseHigh = state.mood === 'warm' ? 3.6 : 2.6;
  treeCoreLightLow.intensity = baseLow * warmPulse * litScale;
  treeCoreLightHigh.intensity = baseHigh * warmPulse * Math.max(0.1, heroTree.lightProgress);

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
  bloomPass.setSize(w, h);
});
