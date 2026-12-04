import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
// 后续如需将圣诞树或梅菲斯特替换为自定义 Blender .glb 模型，取消下方注释：
// import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

import { AudioManager } from './audio/AudioManager.js';
import { POLAROID_QUOTES, VOICE_LINES } from './config/voiceLines.js';
import { HeroChristmasTree } from './scene/HeroChristmasTree.js';
import { FireworkSystem } from './scene/FireworkSystem.js';

/* ============================================================================
 * 1. 全局状态与 DOM 引用
 * ============================================================================ */
const state = {
  affection: 20,
  selectedOrnament: 'ruby_orb',
  placedOrnamentsCount: 0,
  mood: 'warm', // 'warm' | 'midnight'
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
const btnScatterToggle = document.getElementById('btn-scatter-toggle');
const scatterIconEl = document.getElementById('scatter-icon');
const scatterLabelEl = document.getElementById('scatter-label');
const btnFirework = document.getElementById('btn-firework');
const btnMoodToggle = document.getElementById('btn-mood-toggle');
const moodLabelEl = document.getElementById('mood-label');
const btnCamera = document.getElementById('btn-camera');
const polaroidModal = document.getElementById('polaroid-modal');
const polaroidPreviewImg = document.getElementById('polaroid-preview-img');
const btnPolaroidClose = document.getElementById('btn-polaroid-close');
const btnPolaroidDownload = document.getElementById('btn-polaroid-download');

/* ============================================================================
 * 2. Three.js 场景、真 360° 相机与 UnrealBloomPass 后期泛光
 * ============================================================================ */
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x09080d);
scene.fog = new THREE.FogExp2(0x09080d, 0.022);

const camera = new THREE.PerspectiveCamera(
  48,
  window.innerWidth / window.innerHeight,
  0.1,
  65,
);
const DEFAULT_CAM_POS = new THREE.Vector3(0, 2.55, 8.6);
const DEFAULT_CAM_TARGET = new THREE.Vector3(0, 2.65, 0);
camera.position.copy(DEFAULT_CAM_POS);

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  preserveDrawingBuffer: true, // 支持 360° 任意视角拍立得截图
  powerPreference: 'high-performance',
});
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
container.appendChild(renderer.domElement);

// 真 360° OrbitControls：无死角水平 360° 自由环顾 + 俯仰与缩放防穿模限制
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.055;
controls.enablePan = false;
controls.target.copy(DEFAULT_CAM_TARGET);
controls.minAzimuthAngle = -Infinity;
controls.maxAzimuthAngle = Infinity;
controls.minPolarAngle = 0.28;
controls.maxPolarAngle = Math.PI * 0.482;
controls.minDistance = 4.0;
controls.maxDistance = 12.6;
controls.update();

// PostProcessing：校准 threshold=0.86，让圣诞树灯海、树顶星芒、烟花与地面倒影散发温暖辉光
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.62, // strength
  0.52, // radius
  0.86, // threshold
);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

/* ============================================================================
 * 3. 360° 无缝哥特穹顶大厅 + HDRI 环境反射 + 实时镜面 Reflector 地板
 * ============================================================================ */
let rotundaWallMat = null;
let ceilingDomeMat = null;
let floorGlazeMat = null;
const chandelierCandles = [];

function build360GothicRotunda() {
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  pmremGenerator.compileEquirectangularShader();

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    // 1. 直接提取全景图作为 360° PBR 环境光反射源，让 360 颗红金彩球真实反射周围客厅
    const envTex = new THREE.Texture(img);
    envTex.mapping = THREE.EquirectangularReflectionMapping;
    envTex.colorSpace = THREE.SRGBColorSpace;
    envTex.needsUpdate = true;
    scene.environment = pmremGenerator.fromEquirectangular(envTex).texture;
    scene.environmentIntensity = 1.25;

    // 2. 裁取全景墙面中段 (y: 16%..76%) 并做无缝镜像平铺到 360° 哥特圆形厅内壁
    const sliceCanvas = document.createElement('canvas');
    sliceCanvas.width = 2048;
    sliceCanvas.height = 1024;
    const sctx = sliceCanvas.getContext('2d');
    const sy = Math.floor(img.height * 0.16);
    const sh = Math.floor(img.height * 0.6);
    sctx.drawImage(img, 0, sy, img.width, sh, 0, 0, 2048, 1024);

    const wallTex = new THREE.CanvasTexture(sliceCanvas);
    wallTex.colorSpace = THREE.SRGBColorSpace;
    wallTex.wrapS = THREE.MirroredRepeatWrapping;
    wallTex.wrapT = THREE.ClampToEdgeWrapping;
    wallTex.repeat.set(2, 1);
    wallTex.anisotropy = renderer.capabilities.getMaxAnisotropy();

    if (rotundaWallMat) {
      rotundaWallMat.map = wallTex;
      rotundaWallMat.needsUpdate = true;
    }
  };
  img.src = '/textures/gothic_hall_360.jpg';

  // 360° 哥特环形墙体
  rotundaWallMat = new THREE.MeshBasicMaterial({
    color: 0xd8c8ba,
    side: THREE.BackSide,
  });
  const rotundaWall = new THREE.Mesh(
    new THREE.CylinderGeometry(14.8, 14.8, 11.4, 72, 1, true),
    rotundaWallMat,
  );
  rotundaWall.position.y = 5.4;
  scene.add(rotundaWall);

  // 顶部暗黑哥特穹顶天幕（含径向暗金肋拱与环形王冠吊灯）
  ceilingDomeMat = new THREE.MeshStandardMaterial({
    color: 0x100e14,
    roughness: 0.85,
    metalness: 0.25,
    side: THREE.BackSide,
  });
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(15.0, 48, 20, 0, Math.PI * 2, 0, Math.PI * 0.45),
    ceilingDomeMat,
  );
  dome.position.y = 6.2;
  scene.add(dome);

  // 顶部哥特黑金王冠吊灯
  const chandelier = new THREE.Group();
  chandelier.position.set(0, 8.85, 0);
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xd8af6c, metalness: 0.9, roughness: 0.22 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x15141a, metalness: 0.7, roughness: 0.35 });

  const outerRing = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.08, 10, 48), ironMat);
  outerRing.rotation.x = Math.PI / 2;
  const goldRim = new THREE.Mesh(new THREE.TorusGeometry(2.18, 0.025, 8, 48), goldMat);
  goldRim.rotation.x = Math.PI / 2;
  goldRim.position.y = -0.05;
  chandelier.add(outerRing, goldRim);

  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2;
    const x = Math.cos(a) * 2.15;
    const z = Math.sin(a) * 2.15;
    const candle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.028, 0.22, 8),
      new THREE.MeshStandardMaterial({ color: 0xf5ecd8, roughness: 0.6 }),
    );
    candle.position.set(x, 0.14, z);
    const flame = new THREE.Mesh(
      new THREE.SphereGeometry(0.042, 8, 8),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.55, 0.7) }),
    );
    flame.position.set(x, 0.29, z);
    flame.userData.phase = i * 0.6;
    chandelierCandles.push(flame);
    chandelier.add(candle, flame);
  }
  scene.add(chandelier);

  // 实时镜面反射地板 (Three.js Reflector) — 复刻参考图地面华丽的金色圣诞树倒影！
  const mirrorFloor = new Reflector(new THREE.CircleGeometry(14.8, 64), {
    clipBias: 0.003,
    textureWidth: Math.min(1024, Math.floor(window.innerWidth * 0.75)),
    textureHeight: Math.min(1024, Math.floor(window.innerHeight * 0.75)),
    color: 0x7a6554,
  });
  mirrorFloor.rotation.x = -Math.PI / 2;
  mirrorFloor.position.y = 0;
  scene.add(mirrorFloor);

  // 叠加半透明暗黑大理石釉面纹理，控制反光质感并自然过渡到周边墙体
  const glazeCanvas = document.createElement('canvas');
  glazeCanvas.width = 512;
  glazeCanvas.height = 512;
  const gctx = glazeCanvas.getContext('2d');
  const rad = gctx.createRadialGradient(256, 256, 24, 256, 256, 256);
  rad.addColorStop(0, 'rgba(14, 11, 16, 0.34)');
  rad.addColorStop(0.48, 'rgba(12, 9, 14, 0.56)');
  rad.addColorStop(0.85, 'rgba(10, 8, 12, 0.86)');
  rad.addColorStop(1, 'rgba(8, 7, 10, 0.96)');
  gctx.fillStyle = rad;
  gctx.fillRect(0, 0, 512, 512);

  // 细腻的暗金大理石圆环纹路
  gctx.strokeStyle = 'rgba(216, 175, 108, 0.16)';
  gctx.lineWidth = 2;
  [92, 165, 224].forEach((r) => {
    gctx.beginPath();
    gctx.arc(256, 256, r, 0, Math.PI * 2);
    gctx.stroke();
  });

  const glazeTex = new THREE.CanvasTexture(glazeCanvas);
  glazeTex.colorSpace = THREE.SRGBColorSpace;
  floorGlazeMat = new THREE.MeshBasicMaterial({
    map: glazeTex,
    transparent: true,
    depthWrite: false,
  });
  const glazeMesh = new THREE.Mesh(new THREE.CircleGeometry(14.8, 64), floorGlazeMat);
  glazeMesh.rotation.x = -Math.PI / 2;
  glazeMesh.position.y = 0.004;
  scene.add(glazeMesh);
}

/* ============================================================================
 * 4. 场景照明系统（暖金内发光 + 环绕冷月边光）
 * ============================================================================ */
const ambientLight = new THREE.AmbientLight(0x2d2430, 0.85);
scene.add(ambientLight);

const treeCoreLightLow = new THREE.PointLight(0xffad48, 9.5, 16, 1.4);
treeCoreLightLow.position.set(0, 1.65, 0);
scene.add(treeCoreLightLow);

const treeCoreLightHigh = new THREE.PointLight(0xffcc78, 7.2, 14, 1.4);
treeCoreLightHigh.position.set(0, 3.85, 0);
scene.add(treeCoreLightHigh);

const rimLightCool = new THREE.DirectionalLight(0x6c88c4, 0.72);
rimLightCool.position.set(-6, 7, -5);
scene.add(rimLightCool);

/* ============================================================================
 * 5. 公共柔和光斑纹理与交互对象注册
 * ============================================================================ */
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

// 一次性点击星尘爆发
const sparkleBursts = [];
function spawnSparkleBurst(worldPos, colorHex = 0xffcf7a, count = 38) {
  const posArr = new Float32Array(count * 3);
  const vels = [];
  for (let i = 0; i < count; i += 1) {
    posArr[i * 3] = worldPos.x;
    posArr[i * 3 + 1] = worldPos.y;
    posArr[i * 3 + 2] = worldPos.z;
    vels.push(
      new THREE.Vector3(
        (Math.random() - 0.5) * 2.2,
        0.5 + Math.random() * 1.7,
        (Math.random() - 0.5) * 2.2,
      ),
    );
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  const mat = new THREE.PointsMaterial({
    map: softBokehTex,
    color: colorHex,
    size: 0.16,
    transparent: true,
    opacity: 1.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const pts = new THREE.Points(geo, mat);
  scene.add(pts);
  sparkleBursts.push({ pts, vels, age: 0, life: 1.3 });
}

/* ============================================================================
 * 6. 核心区 1：居中 C 位 3D 高光覆雪粒子圣诞树 + 礼物底座
 * ============================================================================ */
const heroTree = new HeroChristmasTree({
  height: 5.35,
  baseRadius: 1.88,
  particleCount: 9000,
  foliageCount: 2200,
});
scene.add(heroTree.group);
registerInteractive(
  heroTree.hitProxy,
  'CHRISTMAS_TREE',
  '星辉圣诞树 · 悬停拨动星尘 / 点击挂饰',
);
registerInteractive(
  heroTree.giftHitProxy,
  'GIFT_BOX',
  '丝绒圣诞礼物堆 · 点击拆开惊喜',
);

// 拆礼盒后在礼盒上方浮现旋转的鸽血红宝石胸针
const giftBroochGroup = new THREE.Group();
giftBroochGroup.position.set(0, 1.05, 2.05);
giftBroochGroup.visible = false;
{
  const goldRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.22, 0.03, 12, 32),
    new THREE.MeshStandardMaterial({ color: 0xf4cb74, metalness: 0.94, roughness: 0.16 }),
  );
  const rubyGem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.16, 0),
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

/* ============================================================================
 * 7. 核心区 2：3D 梅菲斯特 (MEPHISTO_RAVEN) 停栖在暗金球形落地灯架上
 * ============================================================================ */
const mephistoGroup = new THREE.Group();
let mephistoLeftWing = null;
let mephistoRightWing = null;
let mephistoFlapTime = 0;

function buildMephistoPerch() {
  /*
   * 【替换为自定义 .glb 梅菲斯特模型位置】
   * 使用 GLTFLoader 加载 '/models/mephisto_raven.glb' 放入 mephistoGroup 即可。
   */
  mephistoGroup.position.set(2.85, 0, 1.45);
  mephistoGroup.rotation.y = -0.52;

  const goldMat = new THREE.MeshStandardMaterial({ color: 0xd8af6c, metalness: 0.92, roughness: 0.2 });
  const ravenMat = new THREE.MeshStandardMaterial({
    color: 0x15161d,
    metalness: 0.62,
    roughness: 0.28,
  });

  // 华丽暗金球形灯柱（呼应参考图球形落地灯 + 浑天仪挂坠）
  const baseDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.34, 0.08, 20), goldMat);
  baseDisc.position.y = 0.04;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.042, 1.52, 12), goldMat);
  stem.position.y = 0.8;

  // 球形暖光灯罩
  const lampDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 24, 18),
    new THREE.MeshStandardMaterial({
      color: 0xffe4b8,
      emissive: 0xffaa44,
      emissiveIntensity: 1.85,
      roughness: 0.35,
    }),
  );
  lampDome.position.y = 1.68;

  const lampHood = new THREE.Mesh(
    new THREE.SphereGeometry(0.265, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.54),
    goldMat,
  );
  lampHood.position.y = 1.68;

  const lampLocalLight = new THREE.PointLight(0xffb45a, 3.2, 6.5, 1.6);
  lampLocalLight.position.set(0, 1.55, 0);

  // 垂悬小型暗金浑天仪挂饰
  const armillary = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.01, 8, 20), goldMat);
  armillary.position.set(0.18, 1.38, 0.08);
  const armillary2 = armillary.clone();
  armillary2.rotation.y = Math.PI / 2;

  mephistoGroup.add(baseDisc, stem, lampDome, lampHood, lampLocalLight, armillary, armillary2);

  // 梅菲斯特黑乌鸦本体（精致分件：躯干、胸羽、头部、弯喙、可扇动双翅、扇尾、猩红电子眼）
  const raven = new THREE.Group();
  raven.position.set(0, 1.94, 0);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.25, 10, 16), ravenMat);
  torso.rotation.x = 0.52;
  torso.position.y = 0.14;

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.095, 16, 16), ravenMat);
  head.position.set(0, 0.33, 0.11);

  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.15, 8), goldMat);
  beak.rotation.x = Math.PI / 2 + 0.16;
  beak.position.set(0, 0.31, 0.23);

  const eyeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 0.18, 0.28) });
  [-0.048, 0.048].forEach((xOff) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), eyeMat);
    eye.position.set(xOff, 0.35, 0.178);
    raven.add(eye);
  });

  const wingGeo = new THREE.BoxGeometry(0.045, 0.2, 0.32);
  mephistoLeftWing = new THREE.Mesh(wingGeo, ravenMat);
  mephistoLeftWing.position.set(-0.125, 0.18, 0.01);
  mephistoRightWing = new THREE.Mesh(wingGeo, ravenMat);
  mephistoRightWing.position.set(0.125, 0.18, 0.01);

  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 0.28), ravenMat);
  tail.rotation.x = -0.38;
  tail.position.set(0, 0.04, -0.2);

  raven.add(torso, head, beak, mephistoLeftWing, mephistoRightWing, tail);
  mephistoGroup.add(raven);

  // 隐形交互碰撞盒覆盖灯座与梅菲斯特
  const ravenHit = new THREE.Mesh(
    new THREE.CylinderGeometry(0.48, 0.48, 2.55, 12),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  ravenHit.position.y = 1.28;
  registerInteractive(ravenHit, 'MEPHISTO_RAVEN', '梅菲斯特 · 点击逗弄听语音');
  mephistoGroup.add(ravenHit);

  scene.add(mephistoGroup);
}

/* ============================================================================
 * 8. 360° 冬夜暖金烟花与飘雪系统
 * ============================================================================ */
const fireworkSystem = new FireworkSystem(scene, softBokehTex);

/* ============================================================================
 * 9. 对话字幕、好感度与镜头特写过渡
 * ============================================================================ */
let typewriterTimer = null;
let cameraFocusAnim = null;
let giftOpened = false;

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

function triggerDialogue(categoryKey) {
  const pool = VOICE_LINES[categoryKey];
  if (!pool || pool.length === 0) return;

  const idx = state.voiceCycleCounters[categoryKey] ?? 0;
  const line = pool[idx % pool.length];
  state.voiceCycleCounters[categoryKey] = idx + 1;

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

function focusCameraTemporarily(targetPos, targetLookAt, holdMs = 3000) {
  cameraFocusAnim = {
    goalPos: targetPos.clone(),
    goalTarget: targetLookAt.clone(),
    until: performance.now() + holdMs,
    returning: false,
  };
}

/* ============================================================================
 * 10. Raycaster 360° 悬停星尘拨动 + 点击交互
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

  // 粒子圣诞树实时 3D 星尘拨动波纹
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
    hoverTooltip.style.left = `${e.clientX}px`;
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
    const res = heroTree.attachOrnament(state.selectedOrnament, hit.point);
    state.placedOrnamentsCount = res.placed;
    slotCounterEl.textContent = `${res.placed} / ${res.total}`;
    audioManager.playSfx('chime');
    triggerDialogue(res.isFull ? 'CHRISTMAS_TREE_FULL' : 'CHRISTMAS_TREE');
  } else if (id === 'MEPHISTO_RAVEN') {
    mephistoFlapTime = 1.35;
    audioManager.playSfx('crow');
    spawnSparkleBurst(new THREE.Vector3(2.85, 2.2, 1.45), 0xe62042, 34);
    triggerDialogue('MEPHISTO_RAVEN');
  } else if (id === 'GIFT_BOX') {
    giftOpened = !giftOpened;
    giftBroochGroup.visible = giftOpened;
    audioManager.playSfx('chime');
    spawnSparkleBurst(new THREE.Vector3(0, 0.7, 1.85), 0xffd782, 42);
    if (giftOpened) {
      focusCameraTemporarily(
        new THREE.Vector3(0.4, 1.65, 4.7),
        new THREE.Vector3(0, 0.75, 1.4),
        3400,
      );
    }
    triggerDialogue('GIFT_BOX');
  }
});

/* ============================================================================
 * 11. UI 按钮绑定（进入客厅、音轨静音、散开、放烟花、氛围、拍立得）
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
  });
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
  fireworkSystem.launchBurst(new THREE.Vector3(-2.6, 5.6, -1.8));
  fireworkSystem.launchBurst(new THREE.Vector3(2.8, 6.1, -1.6));
  triggerDialogue('FIREWORK');
});

btnMoodToggle.addEventListener('click', () => {
  state.mood = state.mood === 'warm' ? 'midnight' : 'warm';
  if (state.mood === 'warm') {
    moodLabelEl.textContent = '暖金辉光';
    if (rotundaWallMat) rotundaWallMat.color.setHex(0xd8c8ba);
    ambientLight.color.setHex(0x2d2430);
    ambientLight.intensity = 0.85;
    treeCoreLightLow.intensity = 9.5;
    treeCoreLightHigh.intensity = 7.2;
    triggerDialogue('MOOD_WARM');
  } else {
    moodLabelEl.textContent = '静谧星夜';
    if (rotundaWallMat) rotundaWallMat.color.setHex(0x6e7da8);
    ambientLight.color.setHex(0x13192b);
    ambientLight.intensity = 0.45;
    treeCoreLightLow.intensity = 7.2;
    treeCoreLightHigh.intensity = 5.4;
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

/* ============================================================================
 * 12. 场景装配与主渲染循环
 * ============================================================================ */
build360GothicRotunda();
buildMephistoPerch();

const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.getElapsedTime();

  // 1. 圣诞树粒子、覆雪松枝、360 彩球与八芒星芒更新
  heroTree.update(dt, elapsed, camera);

  // 2. 360° 烟花与飘雪系统更新
  fireworkSystem.update(dt, elapsed);

  // 3. 树心暖金光微微脉动 + 吊灯烛火轻晃
  const warmPulse = 1 + Math.sin(elapsed * 2.6) * 0.08;
  const baseLow = state.mood === 'warm' ? 9.5 : 7.2;
  const baseHigh = state.mood === 'warm' ? 7.2 : 5.4;
  treeCoreLightLow.intensity = baseLow * warmPulse;
  treeCoreLightHigh.intensity = baseHigh * warmPulse;

  chandelierCandles.forEach((f) => {
    f.scale.setScalar(0.85 + 0.25 * Math.sin(elapsed * 7.5 + f.userData.phase));
  });

  // 4. 梅菲斯特扇翅动画
  if (mephistoFlapTime > 0 && mephistoLeftWing && mephistoRightWing) {
    mephistoFlapTime = Math.max(0, mephistoFlapTime - dt);
    const flap = Math.sin(mephistoFlapTime * 22) * 0.68;
    mephistoLeftWing.rotation.z = flap;
    mephistoRightWing.rotation.z = -flap;
  } else if (mephistoLeftWing && mephistoRightWing) {
    mephistoLeftWing.rotation.z *= 0.85;
    mephistoRightWing.rotation.z *= 0.85;
  }

  // 5. 礼盒红宝石胸针悬浮旋转
  if (giftBroochGroup.visible) {
    giftBroochGroup.rotation.y += dt * 1.4;
    giftBroochGroup.position.y = 1.05 + Math.sin(elapsed * 2.4) * 0.06;
  }

  // 6. 一次性点击星尘爆发更新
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

  // 7. 礼盒特写平滑镜头过渡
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
