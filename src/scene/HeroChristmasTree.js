import * as THREE from 'three';

/**
 * HeroChristmasTree
 *
 * 纯电子微尘光韵粒子圣诞树（完全移除实体树叶贴片，纯光粒美学）：
 * 1. 18,000 颗 GPU GLSL 发光微尘粒子（树身微尘 + 双螺旋流光缎带 + 钻石星点 + 外围星云）
 * 2. 自下而上星光点亮仪式 (startLightingCeremony)：
 *    - 金色双螺旋星光彗星带从树底 (y=0) 盘旋升腾至树顶 (y=6.8)
 *    - 所经之处逐层点亮 18,000 颗微尘粒子与大厅灯光，最终引爆树顶八芒星芒
 * 3. 90 颗精巧悬浮高反光红宝石 & 鎏金彩球点缀 (InstancedMesh)
 * 4. 自定义 GLSL 八芒十字星芒树顶灯 (Billboard Starburst)
 * 5. 实时鼠标悬停星尘波动 + 点击冲击波 + 15 个可挂载挂点 + 一键「360° 星河散开 ↔ 汇聚成树」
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

    // 自下而上点亮仪式状态（初始微暗待点亮，进入客厅或点击「点亮仪式」后自下而上璀璨点亮）
    this.lightProgress = 0.0;
    this.isLightingCeremony = false;
    this.ceremonyElapsed = 0.0;
    this.ceremonyDuration = 3.6;
    this.topperFlash = 0.0;
    this._onCeremonyComplete = null;

    this.hoverLocal = new THREE.Vector3(0, 3.0, 0);
    this.hoverStrength = 0.0;
    this.targetHoverStrength = 0.0;
    this.burstAge = 99.0;

    this.anchorSlots = [];
    this.springAnimations = [];
    this.photoMeshes = [];

    this._rubyTransforms = [];
    this._goldTransforms = [];
    this._dummy = new THREE.Object3D();

    this._buildBaseAuraAndGifts();
    this._buildJewelAccents();
    this._buildParticleSystem();
    this._buildCeremonyRibbon();
    this._buildStarburstTopper();
    this._buildAnchorSlots();
    this._buildHitProxy();
  }

  _createPhotoFrameTexture(image) {
    const w = 512;
    const h = 620;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');

    // 暗金象牙纸质拍立得卡片底色
    const bgGrad = ctx.createLinearGradient(0, 0, w, h);
    bgGrad.addColorStop(0, '#f7f1e6');
    bgGrad.addColorStop(1, '#e6dac6');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // 居中裁切绘制用户照片（cover，细边高占比更清晰）
    const pad = 20;
    const photoW = w - pad * 2;
    const photoH = 508;
    ctx.save();
    ctx.beginPath();
    ctx.rect(pad, pad, photoW, photoH);
    ctx.clip();

    const iw = image.naturalWidth || image.width || 1;
    const ih = image.naturalHeight || image.height || 1;
    const scale = Math.max(photoW / iw, photoH / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    const dx = pad + (photoW - dw) * 0.5;
    const dy = pad + (photoH - dh) * 0.5;
    ctx.drawImage(image, dx, dy, dw, dh);
    ctx.restore();

    // 照片内框微金边
    ctx.strokeStyle = 'rgba(186, 144, 76, 0.65)';
    ctx.lineWidth = 3;
    ctx.strokeRect(pad, pad, photoW, photoH);

    // 外圈精致香槟金边框
    ctx.strokeStyle = 'rgba(206, 166, 98, 0.9)';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, w - 12, h - 12);

    // 底部留白处点缀优雅星标
    ctx.fillStyle = 'rgba(176, 132, 68, 0.72)';
    ctx.font = '24px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('✦   N109 · XMAS   ✦', w * 0.5, h - 42);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  _buildBaseAuraAndGifts() {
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
    this.baseHaloMat = new THREE.MeshBasicMaterial({
      map: auraTex,
      transparent: true,
      opacity: 0.35,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const baseHalo = new THREE.Mesh(new THREE.CircleGeometry(3.65, 64), this.baseHaloMat);
    baseHalo.rotation.x = -Math.PI / 2;
    baseHalo.position.y = 0.02;
    this.group.add(baseHalo);

    this.giftGroup = new THREE.Group();
    const boxMats = [
      new THREE.MeshStandardMaterial({ color: 0x7e1124, roughness: 0.62, metalness: 0.12 }), // 丝绒酒红
      new THREE.MeshStandardMaterial({ color: 0x15131a, roughness: 0.42, metalness: 0.28 }), // 暗夜黑曜石
      new THREE.MeshStandardMaterial({ color: 0xc29852, roughness: 0.28, metalness: 0.84 }), // 香槟鎏金
      new THREE.MeshStandardMaterial({ color: 0x4b0b18, roughness: 0.58, metalness: 0.16 }), // 深勃艮第红
      new THREE.MeshStandardMaterial({ color: 0xefe5d6, roughness: 0.48, metalness: 0.15 }), // 象牙白缎面
    ];
    const goldRibbonMat = new THREE.MeshStandardMaterial({
      color: 0xf2d28b,
      roughness: 0.22,
      metalness: 0.9,
    });
    const crimsonRibbonMat = new THREE.MeshStandardMaterial({
      color: 0xa6132d,
      roughness: 0.35,
      metalness: 0.35,
    });

    const addGiftBox = (x, y, z, w, h, d, rotY, matIdx) => {
      const gift = new THREE.Group();
      const mat = boxMats[matIdx % boxMats.length];
      const useCrimsonRibbon = matIdx % boxMats.length === 2 || matIdx % boxMats.length === 4;
      const ribMat = useCrimsonRibbon ? crimsonRibbonMat : goldRibbonMat;

      const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      box.position.y = h * 0.5;
      const rib1 = new THREE.Mesh(new THREE.BoxGeometry(w + 0.016, h + 0.016, 0.048), ribMat);
      rib1.position.y = h * 0.5;
      const rib2 = new THREE.Mesh(new THREE.BoxGeometry(0.048, h + 0.016, d + 0.016), ribMat);
      rib2.position.y = h * 0.5;

      // 立体交叉双环蝴蝶结
      const bow1 = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.015, 6, 14), ribMat);
      bow1.position.set(-0.032, h + 0.03, 0);
      bow1.rotation.set(Math.PI * 0.35, 0.3, 0.45);
      const bow2 = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.015, 6, 14), ribMat);
      bow2.position.set(0.032, h + 0.03, 0);
      bow2.rotation.set(Math.PI * 0.35, -0.3, -0.45);

      gift.add(box, rib1, rib2, bow1, bow2);
      gift.position.set(x, y, z);
      gift.rotation.y = rotY;
      this.giftGroup.add(gift);
    };

    // 第一圈：内圈 16 个饱满大礼盒（紧贴树底铺满）
    const innerBoxes = [];
    for (let i = 0; i < 16; i += 1) {
      const a = (i / 16) * Math.PI * 2 + (Math.random() - 0.5) * 0.16;
      const dist = 1.68 + (i % 3) * 0.24 + Math.random() * 0.14;
      const w = 0.44 + Math.random() * 0.28;
      const h = 0.34 + Math.random() * 0.28;
      const d = 0.44 + Math.random() * 0.28;
      const x = Math.cos(a) * dist;
      const z = Math.sin(a) * dist;
      const rotY = a + Math.random() * 0.8;
      addGiftBox(x, 0.015, z, w, h, d, rotY, i);
      innerBoxes.push({ x, z, h, a, i });
    }

    // 第二圈：外圈 22 个错落中/小礼盒（向外自然延伸，视觉上满满当当）
    for (let i = 0; i < 22; i += 1) {
      const a = (i / 22) * Math.PI * 2 + 0.14 + (Math.random() - 0.5) * 0.18;
      const dist = 2.42 + (i % 3) * 0.32 + Math.random() * 0.24;
      const w = 0.3 + Math.random() * 0.28;
      const h = 0.22 + Math.random() * 0.26;
      const d = 0.3 + Math.random() * 0.28;
      addGiftBox(Math.cos(a) * dist, 0.015, Math.sin(a) * dist, w, h, d, a + Math.random() * 1.1, i + 2);
    }

    // 第三层：叠放在大礼盒顶部的 10 个精致小礼盒（形成立体礼物小山）
    for (let k = 0; k < 10; k += 1) {
      const base = innerBoxes[Math.floor((k * innerBoxes.length) / 10)];
      const w = 0.24 + Math.random() * 0.18;
      const h = 0.2 + Math.random() * 0.16;
      const d = 0.24 + Math.random() * 0.18;
      addGiftBox(
        base.x + (Math.random() - 0.5) * 0.12,
        base.h + 0.015,
        base.z + (Math.random() - 0.5) * 0.12,
        w,
        h,
        d,
        base.a + 0.7 + Math.random() * 0.9,
        k + 1,
      );
    }

    const giftHit = new THREE.Mesh(
      new THREE.CylinderGeometry(3.55, 3.55, 0.85, 24),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    giftHit.position.y = 0.42;
    giftHit.userData.interactiveId = 'GIFT_BOX';
    giftHit.userData.label = '礼盒 · 拆礼物';
    this.giftHitProxy = giftHit;
    this.giftGroup.add(giftHit);
    this.group.add(this.giftGroup);
  }

  _buildJewelAccents() {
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
    const flowWeights = new Float32Array(count);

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
        const t = Math.pow(Math.random(), 0.85);
        y = 0.25 + t * (this.height - 0.22);
        const tierWave = 0.84 + 0.19 * Math.sin(t * Math.PI * 14.0);
        const coneR = this.baseRadius * (1.0 - t * 0.95) * tierWave;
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
        uLightProgress: { value: 0.0 },
        uCeremonyActive: { value: 0.0 },
        uTreeHeight: { value: this.height },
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
        uniform float uLightProgress;
        uniform float uCeremonyActive;
        uniform float uTreeHeight;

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

          // 自下而上点亮波前高度
          float waveY = mix(-0.45, uTreeHeight + 0.65, uLightProgress);
          float litMask = smoothstep(waveY + 0.42, waveY - 0.62, position.y);
          float litIntensity = mix(0.14, 1.0, litMask);

          // 上升星光光环：经过树身时激起金色外扩星环与高能闪烁
          float dyWave = position.y - waveY;
          float waveRing = exp(-(dyWave * dyWave) / 0.16) * uCeremonyActive * (1.0 - ease);
          if (waveRing > 0.002) {
            basePos.xz = rot2d(waveRing * 0.55) * basePos.xz;
            basePos.xz *= 1.0 + waveRing * 0.11;
          }

          if (aFlow > 0.5 && ease < 0.5) {
            basePos.xz = rot2d(uTime * 0.18 * (1.0 - ease)) * basePos.xz;
          }

          float swirl = sin(ease * 3.1415926) * (3.0 + aPhase * 0.35);
          basePos.xz = rot2d(swirl) * basePos.xz;
          if (ease > 0.01) {
            basePos.xz = rot2d(uTime * 0.12 * ease) * basePos.xz;
          }

          float drift = sin(uTime * 1.4 + aPhase + basePos.y * 1.3) * (0.018 + ease * 0.16);
          basePos.x += drift;
          basePos.z += cos(uTime * 1.15 + aPhase) * (0.018 + ease * 0.14);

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
          float scaleGain =
            mix(0.62, 1.0, litMask) +
            waveRing * 1.45 +
            hoverBoost * 1.0 +
            burstBoost * 1.15 +
            ease * 0.45;
          gl_PointSize = aSize * twinkle * scaleGain * uPixelRatio * (1.65 / max(2.2, -mvPos.z));

          vec3 goldenIgnite = vec3(1.0, 0.94, 0.74);
          vColor = mix(aColor, goldenIgnite, clamp(waveRing * 0.92 + hoverBoost * 0.75 + burstBoost * 0.85, 0.0, 1.0));
          vBoost = aHdr * flowPulse * litIntensity + waveRing * 2.25 + hoverBoost * 0.95 + burstBoost * 1.25;
          vAlpha = mix(0.28, mix(0.62, 0.96, twinkle), litMask) + waveRing * 0.4;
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

          float core = exp(-d * d * 20.0);
          float halo = smoothstep(0.5, 0.0, d) * 0.42;
          float intensity = core + halo;

          gl_FragColor = vec4(vColor * vBoost * intensity, clamp(intensity * vAlpha, 0.0, 1.0));
        }
      `,
    });

    this.points = new THREE.Points(geometry, this.shaderMaterial);
    this.points.frustumCulled = false;
    this.group.add(this.points);
  }

  /**
   * 点亮仪式专属：自下而上盘旋升腾的双股金色星光彗星带 + 跟随升空的暖金光源
   */
  _buildCeremonyRibbon() {
    const ribbonCount = 220;
    const positions = new Float32Array(ribbonCount * 3);
    const colors = new Float32Array(ribbonCount * 3);
    const sizes = new Float32Array(ribbonCount);

    const cHead = new THREE.Color(0xfff8de);
    const cTail = new THREE.Color(0xf5b14c);

    for (let i = 0; i < ribbonCount; i += 1) {
      const frac = (i % (ribbonCount / 2)) / (ribbonCount / 2); // 0 = 彗星头, 1 = 尾迹
      const col = cHead.clone().lerp(cTail, frac);
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
      sizes[i] = (1.0 - frac * 0.72) * 34.0;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

    this.ribbonMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uOpacity: { value: 0.0 },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aColor;
        attribute float aSize;
        uniform float uPixelRatio;
        varying vec3 vColor;
        void main() {
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPos;
          gl_PointSize = aSize * uPixelRatio * (1.8 / max(2.0, -mvPos.z));
          vColor = aColor;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uOpacity;
        varying vec3 vColor;
        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;
          float glow = exp(-d * d * 16.0) + smoothstep(0.5, 0.0, d) * 0.45;
          gl_FragColor = vec4(vColor * glow * 2.4, clamp(glow * uOpacity, 0.0, 1.0));
        }
      `,
    });

    this.ceremonyRibbon = new THREE.Points(geo, this.ribbonMat);
    this.ceremonyRibbon.frustumCulled = false;
    this.ceremonyRibbon.visible = false;
    this.group.add(this.ceremonyRibbon);

    // 随星光环自下而上攀升的实时动态点光源
    this.ceremonyLight = new THREE.PointLight(0xffd27d, 0, 14, 1.4);
    this.ceremonyLight.position.set(0, 0.3, 0);
    this.group.add(this.ceremonyLight);
  }

  _updateCeremonyRibbon(progress, elapsed) {
    const active = this.isLightingCeremony && progress < 1.0;
    this.ceremonyRibbon.visible = active;
    if (!active) {
      this.ribbonMat.uniforms.uOpacity.value = 0.0;
      this.ceremonyLight.intensity = 0;
      return;
    }

    const posAttr = this.ceremonyRibbon.geometry.attributes.position;
    const count = posAttr.count;
    const half = count / 2;
    const headY = THREE.MathUtils.lerp(0.1, this.height + 0.18, progress);
    const baseAngle = progress * Math.PI * 10.5 + elapsed * 1.4;

    for (let i = 0; i < count; i += 1) {
      const strand = i < half ? 0 : 1;
      const idx = i % half;
      const frac = idx / half;
      const y = Math.max(0.05, headY - frac * 1.55);
      const t = THREE.MathUtils.clamp(y / this.height, 0, 1);
      const coneR = this.baseRadius * (1.0 - t * 0.94) + 0.16 + Math.sin(frac * Math.PI) * 0.08;
      const angle = baseAngle + strand * Math.PI - frac * 4.4;
      const jitter = (1.0 - frac) * 0.05;
      posAttr.setXYZ(
        i,
        Math.cos(angle) * coneR + Math.sin(i * 1.7 + elapsed * 6) * jitter,
        y,
        Math.sin(angle) * coneR + Math.cos(i * 2.1 + elapsed * 6) * jitter,
      );
    }
    posAttr.needsUpdate = true;

    const fadeEdge = Math.min(1, progress * 6.0) * Math.min(1, (1.0 - progress) * 8.0 + 0.15);
    this.ribbonMat.uniforms.uOpacity.value = fadeEdge;

    this.ceremonyLight.position.set(
      Math.cos(baseAngle) * 1.4,
      headY,
      Math.sin(baseAngle) * 1.4,
    );
    this.ceremonyLight.intensity = 9.5 * fadeEdge;
  }

  /**
   * 触发圣诞树自下而上星光点亮仪式
   * @param {() => void} [onComplete] 星光抵达树顶并点亮八芒星时回调
   */
  startLightingCeremony(onComplete = null) {
    if (this.isScattered) {
      this.isScattered = false;
      this.targetMorph = 0.0;
    }
    this.lightProgress = 0.0;
    this.ceremonyElapsed = 0.0;
    this.isLightingCeremony = true;
    this.topperFlash = 0.0;
    this._onCeremonyComplete = onComplete;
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
        uIntensity: { value: 0.25 },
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
        uniform float uIntensity;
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
          float total = (glow + (rayH + rayV) * 1.2 + (rayD1 + rayD2) * 0.7) * pulse * uIntensity;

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
    // 全部 6 个精选挂位均排布在圣诞树正面（+Z 面向观众）呈金字塔错落构图，每张都在树前面清晰可见
    const curatedSpots = [
      { y: 2.75, r: 2.32, angle: Math.PI * 0.5 },  // 1. 中下正前黄金 C 位
      { y: 1.82, r: 2.62, angle: Math.PI * 0.72 }, // 2. 下层左前
      { y: 1.86, r: 2.62, angle: Math.PI * 0.28 }, // 3. 下层右前
      { y: 3.78, r: 1.96, angle: Math.PI * 0.68 }, // 4. 中上左前
      { y: 3.82, r: 1.96, angle: Math.PI * 0.32 }, // 5. 中上右前
      { y: 4.92, r: 1.46, angle: Math.PI * 0.5 },  // 6. 上层正前星冠位
    ];

    curatedSpots.forEach((spot, i) => {
      const treePos = new THREE.Vector3(
        Math.cos(spot.angle) * spot.r,
        spot.y,
        Math.sin(spot.angle) * spot.r,
      );

      const cTheta = spot.angle + (i % 2 === 0 ? 0.35 : -0.35);
      const chaosPos = new THREE.Vector3(
        Math.cos(cTheta) * (4.4 + (i % 3) * 1.1),
        2.3 + (i % 3) * 1.25,
        Math.sin(cTheta) * (4.4 + (i % 3) * 1.1),
      );

      const slotNode = new THREE.Object3D();
      slotNode.name = `Anchor_${String(i + 1).padStart(2, '0')}`;
      slotNode.position.copy(treePos);
      this.group.add(slotNode);

      this.anchorSlots.push({
        name: slotNode.name,
        node: slotNode,
        treePos,
        chaosPos,
        occupied: false,
        phase: i * 1.1,
      });
    });
  }

  _buildHitProxy() {
    const hitGeo = new THREE.ConeGeometry(this.baseRadius + 0.22, this.height + 0.3, 20);
    this.hitProxy = new THREE.Mesh(hitGeo, new THREE.MeshBasicMaterial({ visible: false }));
    this.hitProxy.position.y = this.height * 0.5;
    this.hitProxy.userData.interactiveId = 'CHRISTMAS_TREE';
    this.hitProxy.userData.label = '圣诞树 · 挂照片';
    this.group.add(this.hitProxy);
  }

  _createPhotoOrnament(image, photoUrl, slotName) {
    const group = new THREE.Group();
    group.rotation.order = 'YXZ';

    const cardW = 1.16;
    const cardH = 1.4;
    const photoTex = this._createPhotoFrameTexture(image);

    // 正面高清拍立得照片
    const frontMat = new THREE.MeshBasicMaterial({
      map: photoTex,
      side: THREE.FrontSide,
    });
    const front = new THREE.Mesh(new THREE.PlaneGeometry(cardW, cardH), frontMat);
    front.position.z = 0.015;
    front.userData.photoUrl = photoUrl || image.src;
    front.userData.slotName = slotName;
    front.userData.label = '查看照片';

    // 背面暗黑烫金卡纸底板
    const backMat = new THREE.MeshStandardMaterial({
      color: 0x1d161b,
      roughness: 0.55,
      metalness: 0.35,
    });
    const frameBody = new THREE.Mesh(new THREE.BoxGeometry(cardW + 0.03, cardH + 0.03, 0.026), backMat);
    frameBody.userData.photoUrl = photoUrl || image.src;
    frameBody.userData.slotName = slotName;
    frameBody.userData.label = '查看照片';

    // 顶部香槟金挂环与精致金丝夹扣
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xf1cb81,
      emissive: 0x3b2609,
      emissiveIntensity: 0.45,
      metalness: 0.92,
      roughness: 0.18,
    });
    const clip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.048), goldMat);
    clip.position.y = cardH * 0.5 + 0.028;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.016, 8, 20), goldMat);
    ring.position.y = cardH * 0.5 + 0.125;

    group.add(frameBody, front, clip, ring);
    this.photoMeshes.push(front, frameBody);
    return group;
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

  setScattered(scattered) {
    const next = Boolean(scattered);
    if (this.isScattered === next) return false;
    this.isScattered = next;
    this.targetMorph = this.isScattered ? 1.0 : 0.0;
    this.triggerBurst();
    return true;
  }

  toggleScatter() {
    this.isScattered = !this.isScattered;
    this.targetMorph = this.isScattered ? 1.0 : 0.0;
    this.triggerBurst();
    return this.isScattered;
  }

  attachPhotoOrnament(image, worldHitPoint, photoUrl) {
    const openSlots = this.anchorSlots.filter((s) => !s.occupied);
    if (openSlots.length === 0) {
      this.triggerBurst(worldHitPoint);
      return {
        placed: this.anchorSlots.length,
        total: this.anchorSlots.length,
        isFull: true,
        newlyAdded: false,
      };
    }

    // 用户点击圣诞树具体位置时，吸附到离点击处最近的精选正面空位；按钮一键挂上则按黄金顺序依次挂
    let bestSlot = openSlots[0];
    if (worldHitPoint) {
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
    }
    const burstPos = new THREE.Vector3();
    bestSlot.node.getWorldPosition(burstPos);
    this.triggerBurst(burstPos);

    bestSlot.occupied = true;
    const mesh = this._createPhotoOrnament(image, photoUrl, bestSlot.name);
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

  attachPhotoOrnamentAuto(image, _camera, photoUrl) {
    return this.attachPhotoOrnament(image, null, photoUrl);
  }

  removePhotoOrnament(slotName) {
    const slot = this.anchorSlots.find((s) => s.name === slotName);
    if (!slot || !slot.occupied) {
      return {
        placed: this.anchorSlots.filter((s) => s.occupied).length,
        total: this.anchorSlots.length,
        removed: false,
      };
    }

    while (slot.node.children.length > 0) {
      slot.node.remove(slot.node.children[0]);
    }
    slot.occupied = false;
    this.photoMeshes = this.photoMeshes.filter((m) => m.userData.slotName !== slotName);
    this.springAnimations = this.springAnimations.filter((a) => a.mesh.parent !== null);

    const placed = this.anchorSlots.filter((s) => s.occupied).length;
    return {
      placed,
      total: this.anchorSlots.length,
      removed: true,
    };
  }

  clearPhotoOrnaments() {
    for (const slot of this.anchorSlots) {
      if (slot.occupied && slot.node.children.length > 0) {
        while (slot.node.children.length > 0) {
          slot.node.remove(slot.node.children[0]);
        }
        slot.occupied = false;
      }
    }
    this.photoMeshes = [];
    this.springAnimations = [];
  }

  update(dt, elapsed, camera) {
    this.currentMorph += (this.targetMorph - this.currentMorph) * Math.min(1, dt * 2.8);
    this.hoverStrength += (this.targetHoverStrength - this.hoverStrength) * Math.min(1, dt * 8.0);
    this.burstAge = Math.min(99.0, this.burstAge + dt);

    // 推进自下而上点亮仪式
    if (this.isLightingCeremony) {
      this.ceremonyElapsed += dt;
      const rawT = Math.min(1.0, this.ceremonyElapsed / this.ceremonyDuration);
      // 平滑缓入缓出，让星光在树底优雅起步、中段流畅攀升、树顶华丽定格
      this.lightProgress = rawT < 0.5 ? 2 * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 2) / 2;

      if (rawT >= 1.0) {
        this.lightProgress = 1.0;
        this.isLightingCeremony = false;
        this.topperFlash = 1.0;
        const topperWorld = new THREE.Vector3(0, this.height + 0.22, 0);
        this.group.localToWorld(topperWorld);
        this.triggerBurst(topperWorld);
        const cb = this._onCeremonyComplete;
        this._onCeremonyComplete = null;
        if (cb) cb(topperWorld);
      }
    }

    if (this.topperFlash > 0) {
      this.topperFlash = Math.max(0, this.topperFlash - dt * 0.9);
    }

    this._updateCeremonyRibbon(this.lightProgress, elapsed);

    const uniforms = this.shaderMaterial.uniforms;
    uniforms.uTime.value = elapsed;
    uniforms.uMorph.value = this.currentMorph;
    uniforms.uHoverPos.value.lerp(this.hoverLocal, Math.min(1, dt * 14));
    uniforms.uHoverStrength.value = this.hoverStrength;
    uniforms.uBurstAge.value = this.burstAge;
    uniforms.uLightProgress.value = this.lightProgress;
    uniforms.uCeremonyActive.value = this.isLightingCeremony ? 1.0 : 0.0;

    if (this.baseHaloMat) {
      this.baseHaloMat.opacity = 0.22 + this.lightProgress * 0.78;
    }

    const updateBaubles = (mesh, store) => {
      for (let i = 0; i < store.length; i += 1) {
        const b = store[i];
        this._dummy.position.lerpVectors(b.treePos, b.chaosPos, this.currentMorph);
        this._dummy.position.y += Math.sin(elapsed * 1.4 + b.phase) * (0.04 + 0.14 * this.currentMorph);
        this._dummy.rotation.set(0, elapsed * 0.55 + b.phase, 0);
        const baubleLit = THREE.MathUtils.clamp((this.lightProgress * this.height - b.treePos.y + 0.6) / 0.8, 0.35, 1.0);
        this._dummy.scale.setScalar(b.baseScale * baubleLit);
        this._dummy.updateMatrix();
        mesh.setMatrixAt(i, this._dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    };
    updateBaubles(this.rubyBaubles, this._rubyTransforms);
    updateBaubles(this.goldBaubles, this._goldTransforms);

    // 树顶八芒星随点亮进度爆发式亮起
    const topperLit = THREE.MathUtils.smoothstep(this.lightProgress, 0.86, 1.0);
    const starScale = 0.35 + topperLit * 0.65 + this.topperFlash * 0.62;
    this.starGroup.scale.setScalar(starScale);
    this.starGroup.position.y =
      this.height + 0.22 + this.currentMorph * 0.9 + Math.sin(elapsed * 2.0) * 0.04;
    this.starFlareMat.uniforms.uTime.value = elapsed;
    this.starFlareMat.uniforms.uIntensity.value = 0.18 + topperLit * 0.82 + this.topperFlash * 1.35;
    if (camera) {
      this.starFlarePlane.lookAt(camera.position);
    }

    for (const slot of this.anchorSlots) {
      slot.node.position.lerpVectors(slot.treePos, slot.chaosPos, this.currentMorph);
      if (slot.occupied && slot.node.children.length > 0) {
        const ornament = slot.node.children[0];
        if (ornament.userData.is3D) {
          ornament.rotation.set(
            Math.sin(elapsed * 1.4 + slot.phase) * 0.08,
            elapsed * 0.85 + slot.phase,
            Math.sin(elapsed * 1.8 + slot.phase) * 0.09,
          );
        } else if (camera) {
          const slotWorld = new THREE.Vector3();
          slot.node.getWorldPosition(slotWorld);
          const dx = camera.position.x - slotWorld.x;
          const dz = camera.position.z - slotWorld.z;
          ornament.rotation.set(0, Math.atan2(dx, dz), Math.sin(elapsed * 1.8 + slot.phase) * 0.09);
        }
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
