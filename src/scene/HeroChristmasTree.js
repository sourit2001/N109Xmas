import * as THREE from 'three';

/**
 * HeroChristmasTree
 *
 * 纯电子微尘光韵粒子圣诞树（完全移除实体树叶贴片，纯光粒美学）：
 * 1. 18,000 颗 GPU GLSL 发光微尘粒子：
 *    - 8,500 颗超精细光韵微尘勾勒出层叠圣诞树轮廓
 *    - 4,800 颗香槟金与深红宝石双螺旋流光缎带（沿螺旋向树顶缓缓流动）
 *    - 2,400 颗钻石级闪烁星点灯珠（精细高光点缀，不糊白）
 *    - 2,300 颗环绕树身的悬浮金粉星云微尘
 * 2. 90 颗精巧悬浮高反光红宝石 & 鎏金彩球点缀 (InstancedMesh)
 * 3. 自定义 GLSL 八芒十字星芒树顶灯 (Billboard Starburst)
 * 4. 实时鼠标悬停星尘波动 + 点击冲击波 + 15 个可挂载挂点 + 一键「360° 星河散开 ↔ 汇聚成树」
 */
export class HeroChristmasTree {
  constructor(options = {}) {
    this.height = options.height ?? 6.8;
    this.baseRadius = options.baseRadius ?? 2.35;
    this.particleCount = options.particleCount ?? 18000;

    this.group = new THREE.Group();
    this.group.name = 'CHRISTMAS_TREE';

    this.isScattered = false;
    this.targetMorph = 0.0;
    this.currentMorph = 0.0;

    this.hoverLocal = new THREE.Vector3(0, 3.0, 0);
    this.hoverStrength = 0.0;
    this.targetHoverStrength = 0.0;
    this.burstAge = 99.0;

    this.anchorSlots = [];
    this.springAnimations = [];

    this._rubyTransforms = [];
    this._goldTransforms = [];
    this._dummy = new THREE.Object3D();
    this._ornamentMaterials = this._preloadOrnamentMaterials();

    this._buildBaseAuraAndGifts();
    this._buildJewelAccents();
    this._buildParticleSystem();
    this._buildStarburstTopper();
    this._buildAnchorSlots();
    this._buildHitProxy();
  }

  _createChromaKeyedOrnamentTexture(image) {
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
    return tex;
  }

  _createCrowMedallionTexture(image) {
    const size = 512;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, size, size);

    // 顶部暗金吊环
    ctx.strokeStyle = '#d8af6c';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(256, 46, 26, 0, Math.PI * 2);
    ctx.stroke();

    // 圆形黑曜石浮雕勋章底盘并裁剪绘入机械乌鸦胸针写实图
    ctx.save();
    ctx.beginPath();
    ctx.arc(256, 282, 198, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();

    const sx = image.width * 0.34;
    const sy = image.height * 0.24;
    const sw = image.width * 0.39;
    const sh = image.height * 0.5;
    ctx.drawImage(image, sx, sy, sw, sh, 54, 80, 404, 404);
    ctx.restore();

    // 巴洛克双层鎏金外框
    ctx.strokeStyle = '#d8af6c';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(256, 282, 198, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#7a1224';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(256, 282, 186, 0, Math.PI * 2);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _preloadOrnamentMaterials() {
    const sources = {
      ruby_orb: '/textures/ornament_ruby_raw.jpg',
      gold_gear: '/textures/ornament_gear_raw.jpg',
      mini_gift: '/textures/ornament_gift_raw.jpg',
      crow_charm: '/textures/gift_brooch.jpg',
    };

    const materials = {};
    Object.entries(sources).forEach(([key, url]) => {
      const mat = new THREE.MeshBasicMaterial({
        transparent: true,
        alphaTest: 0.08,
        side: THREE.DoubleSide,
      });
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        mat.map =
          key === 'crow_charm'
            ? this._createCrowMedallionTexture(img)
            : this._createChromaKeyedOrnamentTexture(img);
        mat.needsUpdate = true;
      };
      img.src = url;
      materials[key] = mat;
    });

    return materials;
  }

  _buildBaseAuraAndGifts() {
    // 树底发光微尘光环底座（替代粗糙树裙，呼应电子光韵美学）
    const auraCanvas = document.createElement('canvas');
    auraCanvas.width = 512;
    auraCanvas.height = 512;
    const actx = auraCanvas.getContext('2d');
    const grad = actx.createRadialGradient(256, 256, 24, 256, 256, 256);
    grad.addColorStop(0, 'rgba(255, 210, 130, 0.36)');
    grad.addColorStop(0.55, 'rgba(218, 165, 86, 0.16)');
    grad.addColorStop(0.84, 'rgba(180, 40, 60, 0.1)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    actx.fillStyle = grad;
    actx.fillRect(0, 0, 512, 512);

    actx.strokeStyle = 'rgba(246, 206, 128, 0.42)';
    actx.lineWidth = 2;
    [138, 196, 232].forEach((r) => {
      actx.beginPath();
      actx.arc(256, 256, r, 0, Math.PI * 2);
      actx.stroke();
    });

    const auraTex = new THREE.CanvasTexture(auraCanvas);
    auraTex.colorSpace = THREE.SRGBColorSpace;
    const baseHalo = new THREE.Mesh(
      new THREE.CircleGeometry(3.15, 64),
      new THREE.MeshBasicMaterial({
        map: auraTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    baseHalo.rotation.x = -Math.PI / 2;
    baseHalo.position.y = 0.02;
    this.group.add(baseHalo);

    // 环绕底座的精致丝绒红 & 黑金礼盒（仅作点缀，比例克制）
    this.giftGroup = new THREE.Group();
    const boxMats = [
      new THREE.MeshStandardMaterial({ color: 0x7e1124, roughness: 0.65, metalness: 0.1 }),
      new THREE.MeshStandardMaterial({ color: 0x15131a, roughness: 0.45, metalness: 0.25 }),
      new THREE.MeshStandardMaterial({ color: 0xc29852, roughness: 0.3, metalness: 0.82 }),
    ];
    const ribbonMat = new THREE.MeshStandardMaterial({
      color: 0xf2d28b,
      roughness: 0.22,
      metalness: 0.9,
    });

    for (let i = 0; i < 14; i += 1) {
      const a = (i / 14) * Math.PI * 2 + (Math.random() - 0.5) * 0.22;
      const dist = 2.08 + (i % 3) * 0.28 + Math.random() * 0.16;
      const w = 0.34 + Math.random() * 0.22;
      const h = 0.26 + Math.random() * 0.22;
      const d = 0.34 + Math.random() * 0.22;

      const gift = new THREE.Group();
      const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), boxMats[i % boxMats.length]);
      box.position.y = h * 0.5;
      const rib1 = new THREE.Mesh(new THREE.BoxGeometry(w + 0.014, h + 0.014, 0.045), ribbonMat);
      rib1.position.y = h * 0.5;
      const rib2 = new THREE.Mesh(new THREE.BoxGeometry(0.045, h + 0.014, d + 0.014), ribbonMat);
      rib2.position.y = h * 0.5;
      const bow = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.014, 6, 14), ribbonMat);
      bow.position.y = h + 0.025;
      bow.rotation.x = Math.PI / 2;

      gift.add(box, rib1, rib2, bow);
      gift.position.set(Math.cos(a) * dist, 0.015, Math.sin(a) * dist);
      gift.rotation.y = a + Math.random() * 0.6;
      this.giftGroup.add(gift);
    }

    const giftHit = new THREE.Mesh(
      new THREE.CylinderGeometry(3.0, 3.0, 0.65, 24),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    giftHit.position.y = 0.32;
    giftHit.userData.interactiveId = 'GIFT_BOX';
    giftHit.userData.label = '丝绒圣诞礼物堆 · 点击拆开惊喜';
    this.giftHitProxy = giftHit;
    this.giftGroup.add(giftHit);
    this.group.add(this.giftGroup);
  }

  _buildJewelAccents() {
    // 90 颗精巧微光宝石珠点缀在粒子树光晕中，避免喧宾夺主
    const sphereGeo = new THREE.SphereGeometry(0.044, 14, 14);

    const rubyMat = new THREE.MeshPhysicalMaterial({
      color: 0xcc102e,
      roughness: 0.1,
      metalness: 0.35,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xf6ca6e,
      roughness: 0.12,
      metalness: 0.95,
    });

    const rubyCount = 46;
    const goldCount = 44;
    this.rubyBaubles = new THREE.InstancedMesh(sphereGeo, rubyMat, rubyCount);
    this.goldBaubles = new THREE.InstancedMesh(sphereGeo, goldMat, goldCount);
    this.rubyBaubles.frustumCulled = false;
    this.goldBaubles.frustumCulled = false;

    const populate = (count, mesh, store) => {
      for (let i = 0; i < count; i += 1) {
        const t = Math.pow((i + 0.5) / count, 0.85);
        const y = 0.55 + t * (this.height - 0.9);
        const r = this.baseRadius * (1.0 - t * 0.93) * (0.9 + Math.random() * 0.16);
        const angle = i * 2.39996;
        const treePos = new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r);

        const cTheta = Math.random() * Math.PI * 2;
        const cPhi = Math.acos(2 * Math.random() - 1);
        const cRad = 4.5 + Math.random() * 6.5;
        const chaosPos = new THREE.Vector3(
          Math.sin(cPhi) * Math.cos(cTheta) * cRad,
          3.4 + Math.cos(cPhi) * (cRad * 0.45),
          Math.sin(cPhi) * Math.sin(cTheta) * cRad,
        );

        const baseScale = 0.72 + (1 - t * 0.45) * 0.55;
        store.push({ treePos, chaosPos, baseScale, phase: Math.random() * Math.PI * 2 });

        this._dummy.position.copy(treePos);
        this._dummy.scale.setScalar(baseScale);
        this._dummy.rotation.set(0, 0, 0);
        this._dummy.updateMatrix();
        mesh.setMatrixAt(i, this._dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    };

    populate(rubyCount, this.rubyBaubles, this._rubyTransforms);
    populate(goldCount, this.goldBaubles, this._goldTransforms);
    this.group.add(this.rubyBaubles, this.goldBaubles);
  }

  _buildParticleSystem() {
    const count = this.particleCount;
    const treePositions = new Float32Array(count * 3);
    const chaosPositions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    const hdrMultipliers = new Float32Array(count);
    const flowWeights = new Float32Array(count); // 仅流光缎带层沿螺旋上涌

    const cChampagne = new THREE.Color(0xfff0cb);
    const cGoldWarm = new THREE.Color(0xf7bd5c);
    const cAmberDeep = new THREE.Color(0xe68829);
    const cRubyCrimson = new THREE.Color(0xe62042);
    const cEmeraldMist = new THREE.Color(0x287858);

    for (let i = 0; i < count; i += 1) {
      const i3 = i * 3;
      const color = new THREE.Color();
      let x = 0;
      let y = 0;
      let z = 0;
      let size = 6.0;
      let hdr = 0.9;
      let flow = 0.0;

      if (i < 8500) {
        // 层 0：精细微尘构筑层叠电子圣诞树轮廓（带螺旋分支层次波浪）
        const t = Math.pow(Math.random(), 0.85);
        y = 0.25 + t * (this.height - 0.22);
        const tierWave = 0.84 + 0.19 * Math.sin(t * Math.PI * 14.0);
        const coneR = this.baseRadius * (1.0 - t * 0.95) * tierWave;
        // 大部分微尘分布在树壳外圈附近，内部留通透感，拒绝白雾糊成一团
        const shellFill = 0.35 + 0.68 * Math.pow(Math.random(), 0.32);
        const r = coneR * shellFill;
        const angle = Math.random() * Math.PI * 2;
        x = Math.cos(angle) * r;
        z = Math.sin(angle) * r;

        const pick = Math.random();
        if (pick < 0.56) {
          color.copy(cGoldWarm).lerp(cAmberDeep, Math.random() * 0.4);
          hdr = 1.15;
        } else if (pick < 0.86) {
          color.copy(cChampagne);
          hdr = 1.28;
        } else {
          color.copy(cEmeraldMist).lerp(cGoldWarm, 0.45);
          hdr = 0.95;
        }
        size = 13.0 + Math.random() * 11.0;
      } else if (i < 13300) {
        // 层 1：双螺旋流光缎带（香槟金 + 暗红宝石光带沿树身盘旋）
        const u = Math.random();
        const isCrimsonRibbon = i % 3 === 0;
        const turns = 6.2;
        const angle = u * Math.PI * 2 * turns + (isCrimsonRibbon ? Math.PI : 0);
        const coneR = this.baseRadius * (1.0 - u * 0.94) + 0.06;
        const jitterR = (Math.random() - 0.5) * 0.14;
        const jitterY = (Math.random() - 0.5) * 0.1;

        y = 0.28 + u * (this.height - 0.32) + jitterY;
        x = Math.cos(angle) * (coneR + jitterR);
        z = Math.sin(angle) * (coneR + jitterR);

        if (isCrimsonRibbon) {
          color.copy(cRubyCrimson);
          hdr = 1.48;
        } else {
          color.copy(cChampagne).lerp(cGoldWarm, Math.random() * 0.45);
          hdr = 1.55;
        }
        size = 16.0 + Math.random() * 12.0;
        flow = 1.0;
      } else if (i < 15700) {
        // 层 2：闪烁高光钻石星点（点缀树身，触发精致 Bloom 闪烁）
        const t = Math.random();
        y = 0.32 + t * (this.height - 0.3);
        const coneR = this.baseRadius * (1.0 - t * 0.94) + 0.08 + Math.random() * 0.12;
        const angle = Math.random() * Math.PI * 2;
        x = Math.cos(angle) * coneR;
        z = Math.sin(angle) * coneR;

        color.copy(Math.random() < 0.28 ? cRubyCrimson : cChampagne);
        hdr = 1.75;
        size = 22.0 + Math.random() * 14.0;
      } else {
        // 层 3：环绕圣诞树外围飘浮的金色微尘星环
        const t = Math.random();
        y = 0.15 + t * (this.height + 0.85);
        const coneR = this.baseRadius * (1.0 - Math.min(0.9, t * 0.84));
        const r = coneR * (1.08 + Math.random() * 0.65);
        const angle = Math.random() * Math.PI * 2;
        x = Math.cos(angle) * r;
        z = Math.sin(angle) * r;

        color.copy(cGoldWarm).lerp(cChampagne, Math.random() * 0.6);
        hdr = 1.05;
        size = 10.0 + Math.random() * 10.0;
      }

      treePositions[i3] = x;
      treePositions[i3 + 1] = y;
      treePositions[i3 + 2] = z;

      // 散开星河：铺满 34m 大厅空间的璀璨星系
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const rad = 3.8 + Math.random() * 8.6;
      chaosPositions[i3] = Math.sin(phi) * Math.cos(theta) * rad;
      chaosPositions[i3 + 1] = 3.5 + Math.cos(phi) * (rad * 0.45);
      chaosPositions[i3 + 2] = Math.sin(phi) * Math.sin(theta) * rad;

      colors[i3] = color.r;
      colors[i3 + 1] = color.g;
      colors[i3 + 2] = color.b;
      sizes[i] = size;
      phases[i] = Math.random() * Math.PI * 2;
      hdrMultipliers[i] = hdr;
      flowWeights[i] = flow;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(treePositions, 3));
    geometry.setAttribute('aChaosPos', new THREE.BufferAttribute(chaosPositions, 3));
    geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geometry.setAttribute('aHdr', new THREE.BufferAttribute(hdrMultipliers, 1));
    geometry.setAttribute('aFlow', new THREE.BufferAttribute(flowWeights, 1));

    this.shaderMaterial = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uMorph: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uHoverPos: { value: new THREE.Vector3(0, 3.0, 0) },
        uHoverStrength: { value: 0 },
        uBurstOrigin: { value: new THREE.Vector3(0, 3.2, 0.8) },
        uBurstAge: { value: 99.0 },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aChaosPos;
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aPhase;
        attribute float aHdr;
        attribute float aFlow;

        uniform float uTime;
        uniform float uMorph;
        uniform float uPixelRatio;
        uniform vec3 uHoverPos;
        uniform float uHoverStrength;
        uniform vec3 uBurstOrigin;
        uniform float uBurstAge;

        varying vec3 vColor;
        varying float vAlpha;
        varying float vBoost;

        mat2 rot2d(float a) {
          float s = sin(a);
          float c = cos(a);
          return mat2(c, -s, s, c);
        }

        void main() {
          float localMorph = clamp((uMorph * 1.25) - (fract(aPhase * 0.41) * 0.25), 0.0, 1.0);
          float ease = localMorph * localMorph * (3.0 - 2.0 * localMorph);

          vec3 basePos = mix(position, aChaosPos, ease);

          // 树身双螺旋流光微微缓慢自转，充满电子光韵生命感
          if (aFlow > 0.5 && ease < 0.5) {
            basePos.xz = rot2d(uTime * 0.18 * (1.0 - ease)) * basePos.xz;
          }

          // 散开/汇聚时的 360° 星河旋涡
          float swirl = sin(ease * 3.1415926) * (3.0 + aPhase * 0.35);
          basePos.xz = rot2d(swirl) * basePos.xz;
          if (ease > 0.01) {
            basePos.xz = rot2d(uTime * 0.12 * ease) * basePos.xz;
          }

          // 细腻的微尘悬浮呼吸
          float drift = sin(uTime * 1.4 + aPhase + basePos.y * 1.3) * (0.018 + ease * 0.16);
          basePos.x += drift;
          basePos.z += cos(uTime * 1.15 + aPhase) * (0.018 + ease * 0.14);

          // 鼠标悬停 3D 星尘拨动波纹
          float hoverBoost = 0.0;
          if (uHoverStrength > 0.001) {
            vec3 toP = basePos - uHoverPos;
            float dist = length(toP);
            float rad = 1.35;
            if (dist < rad) {
              float inf = 1.0 - dist / rad;
              inf = inf * inf * uHoverStrength;
              vec3 pushDir = normalize(toP + vec3(0.0001, 0.03, 0.02));
              vec3 tangent = vec3(-pushDir.z, 0.2, pushDir.x);
              basePos += (pushDir * 0.48 + tangent * 0.32) * inf;
              hoverBoost = inf;
            }
          }

          // 点击树身扩散的金色冲击波环
          float burstBoost = 0.0;
          if (uBurstAge < 2.0) {
            float waveR = uBurstAge * 4.5;
            float dWave = abs(length(basePos - uBurstOrigin) - waveR);
            float ring = exp(-dWave * dWave * 9.0) * (1.0 - uBurstAge / 2.0);
            basePos += normalize(basePos - uBurstOrigin + vec3(0.0, 0.06, 0.0)) * ring * 0.35;
            burstBoost = ring;
          }

          vec4 mvPos = modelViewMatrix * vec4(basePos, 1.0);
          gl_Position = projectionMatrix * mvPos;

          float twinkle = 0.65 + 0.35 * sin(uTime * 3.2 + aPhase * 5.0);
          float flowPulse = aFlow > 0.5 ? (0.85 + 0.35 * sin(basePos.y * 1.8 - uTime * 3.2)) : 1.0;
          float scaleGain = 1.0 + hoverBoost * 1.0 + burstBoost * 1.15 + ease * 0.45;
          gl_PointSize = aSize * twinkle * scaleGain * uPixelRatio * (1.65 / max(2.2, -mvPos.z));

          vColor = mix(aColor, vec3(1.0, 0.93, 0.72), clamp(hoverBoost * 0.75 + burstBoost * 0.85, 0.0, 1.0));
          vBoost = aHdr * flowPulse + hoverBoost * 0.95 + burstBoost * 1.25;
          vAlpha = mix(0.62, 0.96, twinkle);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying float vAlpha;
        varying float vBoost;

        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;

          // 锐利星点核心 + 柔和微光外圈（精细微尘质感）
          float core = exp(-d * d * 20.0);
          float halo = smoothstep(0.5, 0.0, d) * 0.42;
          float intensity = core + halo;

          gl_FragColor = vec4(vColor * vBoost * intensity, intensity * vAlpha);
        }
      `,
    });

    this.points = new THREE.Points(geometry, this.shaderMaterial);
    this.points.frustumCulled = false;
    this.group.add(this.points);
  }

  _buildStarburstTopper() {
    this.starGroup = new THREE.Group();
    this.starGroup.position.set(0, this.height + 0.22, 0);

    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.22, 0),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.0, 1.3) }),
    );
    core.scale.set(0.8, 1.25, 0.8);
    this.starGroup.add(core);

    this.starFlareMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;

        void main() {
          vec2 p = (vUv - 0.5) * 2.0;
          float d = length(p);
          if (d > 1.0) discard;

          float pulse = 0.92 + 0.08 * sin(uTime * 3.2);
          float rayH = exp(-abs(p.y) * 24.0) * exp(-abs(p.x) * 2.1);
          float rayV = exp(-abs(p.x) * 24.0) * exp(-abs(p.y) * 1.9);

          vec2 pr = vec2(p.x * 0.7071 - p.y * 0.7071, p.x * 0.7071 + p.y * 0.7071);
          float rayD1 = exp(-abs(pr.y) * 34.0) * exp(-abs(pr.x) * 3.8);
          float rayD2 = exp(-abs(pr.x) * 34.0) * exp(-abs(pr.y) * 3.8);

          float glow = exp(-d * 4.8) * 1.3;
          float total = (glow + (rayH + rayV) * 1.2 + (rayD1 + rayD2) * 0.7) * pulse;

          vec3 col = mix(vec3(1.5, 0.95, 0.38), vec3(2.6, 2.3, 1.7), clamp(total * 0.55, 0.0, 1.0));
          gl_FragColor = vec4(col * total, clamp(total, 0.0, 1.0));
        }
      `,
    });

    this.starFlarePlane = new THREE.Mesh(new THREE.PlaneGeometry(2.15, 2.15), this.starFlareMat);
    this.starGroup.add(this.starFlarePlane);
    this.group.add(this.starGroup);
  }

  _buildAnchorSlots() {
    const rows = [
      { y: 1.35, r: 1.9, count: 4 },
      { y: 2.38, r: 1.56, count: 4 },
      { y: 3.42, r: 1.2, count: 3 },
      { y: 4.42, r: 0.85, count: 2 },
      { y: 5.32, r: 0.52, count: 2 },
    ];

    let idx = 1;
    rows.forEach((row, rIdx) => {
      for (let i = 0; i < row.count; i += 1) {
        const angle = (i / row.count) * Math.PI * 2 + rIdx * 0.55;
        const treePos = new THREE.Vector3(
          Math.cos(angle) * row.r,
          row.y,
          Math.sin(angle) * row.r,
        );

        const cTheta = Math.random() * Math.PI * 2;
        const chaosPos = new THREE.Vector3(
          Math.cos(cTheta) * (4.2 + Math.random() * 3.2),
          2.2 + Math.random() * 4.2,
          Math.sin(cTheta) * (4.2 + Math.random() * 3.2),
        );

        const slotNode = new THREE.Object3D();
        slotNode.name = `Anchor_${String(idx).padStart(2, '0')}`;
        slotNode.position.copy(treePos);
        this.group.add(slotNode);

        this.anchorSlots.push({
          name: slotNode.name,
          node: slotNode,
          treePos,
          chaosPos,
          occupied: false,
          phase: Math.random() * Math.PI * 2,
        });
        idx += 1;
      }
    });
  }

  _buildHitProxy() {
    const hitGeo = new THREE.ConeGeometry(this.baseRadius + 0.22, this.height + 0.3, 20);
    this.hitProxy = new THREE.Mesh(hitGeo, new THREE.MeshBasicMaterial({ visible: false }));
    this.hitProxy.position.y = this.height * 0.5;
    this.hitProxy.userData.interactiveId = 'CHRISTMAS_TREE';
    this.hitProxy.userData.label = '微尘光韵圣诞树 · 悬停拨动星尘 / 点击挂饰';
    this.group.add(this.hitProxy);
  }

  _createLuxuryOrnament(type) {
    const mat = this._ornamentMaterials[type] ?? this._ornamentMaterials.ruby_orb;
    const pendant = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.58), mat);
    pendant.userData.isPendant = true;
    return pendant;
  }

  setHoverPoint(worldPoint) {
    if (!worldPoint) {
      this.targetHoverStrength = 0.0;
      return;
    }
    this.hoverLocal.copy(worldPoint);
    this.group.worldToLocal(this.hoverLocal);
    this.targetHoverStrength = 1.0;
  }

  triggerBurst(worldPoint) {
    if (worldPoint) {
      const local = worldPoint.clone();
      this.group.worldToLocal(local);
      this.shaderMaterial.uniforms.uBurstOrigin.value.copy(local);
    } else {
      this.shaderMaterial.uniforms.uBurstOrigin.value.set(0, this.height * 0.5, 0);
    }
    this.burstAge = 0.0;
  }

  toggleScatter() {
    this.isScattered = !this.isScattered;
    this.targetMorph = this.isScattered ? 1.0 : 0.0;
    this.triggerBurst();
    return this.isScattered;
  }

  attachOrnament(type, worldHitPoint) {
    this.triggerBurst(worldHitPoint);

    const openSlots = this.anchorSlots.filter((s) => !s.occupied);
    if (openSlots.length === 0) {
      return {
        placed: this.anchorSlots.length,
        total: this.anchorSlots.length,
        isFull: true,
        newlyAdded: false,
      };
    }

    let bestSlot = openSlots[0];
    let bestDist = Infinity;
    const tmpWorld = new THREE.Vector3();
    openSlots.forEach((slot) => {
      slot.node.getWorldPosition(tmpWorld);
      const d = tmpWorld.distanceTo(worldHitPoint);
      if (d < bestDist) {
        bestDist = d;
        bestSlot = slot;
      }
    });

    bestSlot.occupied = true;
    const mesh = this._createLuxuryOrnament(type);
    mesh.scale.setScalar(0.001);
    bestSlot.node.add(mesh);

    this.springAnimations.push({
      mesh,
      scale: 0.001,
      velocity: 0,
      target: 1.0,
    });

    const placedCount = this.anchorSlots.filter((s) => s.occupied).length;
    return {
      placed: placedCount,
      total: this.anchorSlots.length,
      isFull: placedCount >= this.anchorSlots.length,
      newlyAdded: true,
    };
  }

  attachOrnamentAuto(type, camera) {
    const openSlots = this.anchorSlots.filter((s) => !s.occupied);
    if (openSlots.length === 0) {
      this.triggerBurst();
      return {
        placed: this.anchorSlots.length,
        total: this.anchorSlots.length,
        isFull: true,
        newlyAdded: false,
      };
    }

    const camPos = camera ? camera.position : new THREE.Vector3(0, 3.2, 11);
    let chosen = openSlots[0];
    let bestScore = Infinity;
    const tmpWorld = new THREE.Vector3();
    openSlots.forEach((slot) => {
      slot.node.getWorldPosition(tmpWorld);
      const dist = tmpWorld.distanceTo(camPos);
      if (dist < bestScore) {
        bestScore = dist;
        chosen = slot;
      }
    });

    chosen.node.getWorldPosition(tmpWorld);
    return this.attachOrnament(type, tmpWorld);
  }

  update(dt, elapsed, camera) {
    this.currentMorph += (this.targetMorph - this.currentMorph) * Math.min(1, dt * 2.8);
    this.hoverStrength += (this.targetHoverStrength - this.hoverStrength) * Math.min(1, dt * 8.0);
    this.burstAge = Math.min(99.0, this.burstAge + dt);

    const uniforms = this.shaderMaterial.uniforms;
    uniforms.uTime.value = elapsed;
    uniforms.uMorph.value = this.currentMorph;
    uniforms.uHoverPos.value.lerp(this.hoverLocal, Math.min(1, dt * 14));
    uniforms.uHoverStrength.value = this.hoverStrength;
    uniforms.uBurstAge.value = this.burstAge;

    // 90 颗悬浮红金宝石球同步在树态/星河态间平滑移动
    const updateBaubles = (mesh, store) => {
      for (let i = 0; i < store.length; i += 1) {
        const b = store[i];
        this._dummy.position.lerpVectors(b.treePos, b.chaosPos, this.currentMorph);
        this._dummy.position.y += Math.sin(elapsed * 1.4 + b.phase) * (0.04 + 0.14 * this.currentMorph);
        this._dummy.rotation.set(0, elapsed * 0.55 + b.phase, 0);
        this._dummy.scale.setScalar(b.baseScale);
        this._dummy.updateMatrix();
        mesh.setMatrixAt(i, this._dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    };
    updateBaubles(this.rubyBaubles, this._rubyTransforms);
    updateBaubles(this.goldBaubles, this._goldTransforms);

    // 树顶八芒星芒朝向摄像机
    this.starGroup.position.y =
      this.height + 0.22 + this.currentMorph * 0.9 + Math.sin(elapsed * 2.0) * 0.04;
    this.starFlareMat.uniforms.uTime.value = elapsed;
    if (camera) {
      this.starFlarePlane.lookAt(camera.position);
    }

    for (const slot of this.anchorSlots) {
      slot.node.position.lerpVectors(slot.treePos, slot.chaosPos, this.currentMorph);
      if (slot.occupied && slot.node.children.length > 0) {
        const ornament = slot.node.children[0];
        if (camera) {
          const slotWorld = new THREE.Vector3();
          slot.node.getWorldPosition(slotWorld);
          ornament.lookAt(camera.position.x, slotWorld.y, camera.position.z);
        }
        ornament.rotation.z = Math.sin(elapsed * 1.8 + slot.phase) * 0.09;
      }
    }

    for (let i = this.springAnimations.length - 1; i >= 0; i -= 1) {
      const anim = this.springAnimations[i];
      const force = (anim.target - anim.scale) * 220;
      anim.velocity = (anim.velocity + force * dt) * Math.exp(-13 * dt);
      anim.scale += anim.velocity * dt;
      anim.mesh.scale.setScalar(Math.max(0.001, anim.scale));
      if (Math.abs(anim.target - anim.scale) < 0.002 && Math.abs(anim.velocity) < 0.002) {
        anim.mesh.scale.setScalar(anim.target);
        this.springAnimations.splice(i, 1);
      }
    }
  }
}
