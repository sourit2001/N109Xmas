import * as THREE from 'three';

/**
 * HeroChristmasTree
 *
 * 居中 C 位 360° 写实高光圣诞树模块（参考图暖金炽光 + GitHub 粒子变形交互架构）：
 * 1. 2,200 簇带白雪霜梢的立体松针枝桠 (InstancedMesh)，告别空心或积木感
 * 2. 360 颗高反光 PBR 红宝石 & 香槟金金属球 (InstancedMesh)，实时反射 360° 客厅环境
 * 3. 9,000 颗 GPU GLSL 发光灯海与星尘粒子：支持鼠标悬停波纹、点击冲击波、一键「星河散开 ↔ 汇聚成树」
 * 4. 自定义 GLSL 树顶耀眼八芒星光芒 (Billboard Starburst Lens Flare)
 * 5. 15 个可自由挂载的奢华挂点 (Anchor_01 ~ Anchor_15) + 树下 16 只丝绒礼盒环绕底座
 */
export class HeroChristmasTree {
  constructor(options = {}) {
    this.height = options.height ?? 5.35;
    this.baseRadius = options.baseRadius ?? 1.88;
    this.particleCount = options.particleCount ?? 9000;
    this.foliageCount = options.foliageCount ?? 2200;

    this.group = new THREE.Group();
    this.group.name = 'CHRISTMAS_TREE';

    this.isScattered = false;
    this.targetMorph = 0.0;
    this.currentMorph = 0.0;

    this.hoverLocal = new THREE.Vector3(0, 2.2, 0);
    this.hoverStrength = 0.0;
    this.targetHoverStrength = 0.0;
    this.burstAge = 99.0;

    this.anchorSlots = [];
    this.springAnimations = [];

    this._foliageTransforms = [];
    this._rubyTransforms = [];
    this._goldTransforms = [];
    this._dummy = new THREE.Object3D();

    this._buildTreeSkirtAndGifts();
    this._buildSnowyFoliage();
    this._buildPbrBaubles();
    this._buildParticleSystem();
    this._buildStarburstTopper();
    this._buildAnchorSlots();
    this._buildHitProxy();
  }

  _createPineFrondTexture() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 256);

    // 中心深木枝干：从顶部树干根部 (y=14) 向下向外延伸到枝梢 (y=242)
    ctx.strokeStyle = '#2d1c12';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(128, 14);
    ctx.lineTo(128, 240);
    ctx.stroke();

    // 松针从根部向下、向外自然层叠展开 + 梢部白雪覆霜
    for (let i = 0; i < 160; i += 1) {
      const t = i / 160; // 0 = 根部, 1 = 枝梢
      const stemY = 20 + t * 212;
      const spread = (1 - t * 0.65) * 102;
      const side = i % 2 === 0 ? -1 : 1;
      const len = spread * (0.62 + Math.random() * 0.45);
      const endX = 128 + side * len;
      const endY = Math.min(252, stemY + 18 + Math.random() * 24);

      ctx.strokeStyle = i % 3 === 0 ? '#082918' : i % 3 === 1 ? '#114228' : '#195434';
      ctx.lineWidth = 2.6 + Math.random() * 1.8;
      ctx.beginPath();
      ctx.moveTo(128, stemY);
      ctx.lineTo(endX, endY);
      ctx.stroke();

      // 枝叶外缘轻覆一层自然白雪
      if (Math.random() > 0.68) {
        ctx.strokeStyle = 'rgba(235, 242, 255, 0.72)';
        ctx.lineWidth = 1.9;
        ctx.beginPath();
        ctx.moveTo(128 + side * len * 0.68, stemY + 11);
        ctx.lineTo(endX, endY);
        ctx.stroke();
      }
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _buildTreeSkirtAndGifts() {
    // 柔边雪霜暗金绒毯底座
    const skirtCanvas = document.createElement('canvas');
    skirtCanvas.width = 256;
    skirtCanvas.height = 256;
    const sctx = skirtCanvas.getContext('2d');
    const g = sctx.createRadialGradient(128, 128, 20, 128, 128, 128);
    g.addColorStop(0, 'rgba(34, 18, 22, 0.96)');
    g.addColorStop(0.68, 'rgba(58, 24, 30, 0.86)');
    g.addColorStop(0.88, 'rgba(225, 215, 205, 0.35)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    sctx.fillStyle = g;
    sctx.fillRect(0, 0, 256, 256);
    const skirtTex = new THREE.CanvasTexture(skirtCanvas);
    skirtTex.colorSpace = THREE.SRGBColorSpace;

    const skirt = new THREE.Mesh(
      new THREE.CircleGeometry(2.35, 48),
      new THREE.MeshStandardMaterial({
        map: skirtTex,
        transparent: true,
        roughness: 0.9,
        depthWrite: false,
      }),
    );
    skirt.rotation.x = -Math.PI / 2;
    skirt.position.y = 0.015;
    this.group.add(skirt);

    // 环绕树底的 16 只丝绒红 & 黑金礼盒
    this.giftGroup = new THREE.Group();
    const boxMats = [
      new THREE.MeshStandardMaterial({ color: 0x8f1126, roughness: 0.72, metalness: 0.08 }),
      new THREE.MeshStandardMaterial({ color: 0x16141a, roughness: 0.55, metalness: 0.2 }),
      new THREE.MeshStandardMaterial({ color: 0xc29852, roughness: 0.34, metalness: 0.78 }),
    ];
    const ribbonMat = new THREE.MeshStandardMaterial({
      color: 0xebd08a,
      roughness: 0.25,
      metalness: 0.88,
    });

    for (let i = 0; i < 16; i += 1) {
      const a = (i / 16) * Math.PI * 2 + (Math.random() - 0.5) * 0.22;
      const dist = 1.48 + (i % 3) * 0.24 + Math.random() * 0.14;
      const w = 0.3 + Math.random() * 0.22;
      const h = 0.22 + Math.random() * 0.22;
      const d = 0.3 + Math.random() * 0.22;

      const gift = new THREE.Group();
      const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), boxMats[i % boxMats.length]);
      box.position.y = h * 0.5;

      const rib1 = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.014, h + 0.014, 0.045),
        ribbonMat,
      );
      rib1.position.y = h * 0.5;
      const rib2 = new THREE.Mesh(
        new THREE.BoxGeometry(0.045, h + 0.014, d + 0.014),
        ribbonMat,
      );
      rib2.position.y = h * 0.5;

      const bow = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.014, 6, 14), ribbonMat);
      bow.position.y = h + 0.025;
      bow.rotation.x = Math.PI / 2;

      gift.add(box, rib1, rib2, bow);
      gift.position.set(Math.cos(a) * dist, 0.015, Math.sin(a) * dist);
      gift.rotation.y = a + Math.random() * 0.6;
      this.giftGroup.add(gift);
    }

    // 礼盒环形碰撞体
    const giftHit = new THREE.Mesh(
      new THREE.CylinderGeometry(2.3, 2.3, 0.55, 24),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    giftHit.position.y = 0.28;
    giftHit.userData.interactiveId = 'GIFT_BOX';
    giftHit.userData.label = '圣诞礼物堆 · 点击拆开惊喜';
    this.giftHitProxy = giftHit;
    this.giftGroup.add(giftHit);
    this.group.add(this.giftGroup);
  }

  _buildSnowyFoliage() {
    const frondTex = this._createPineFrondTexture();
    // 交叉 V 形双面枝桠：根部在 (0,0,0)，枝梢向 +Z 外侧与 -Y 下方自然低垂展开
    const p1 = new THREE.PlaneGeometry(0.64, 0.66);
    p1.translate(0, -0.31, 0);
    p1.rotateY(0.52);
    p1.rotateX(-0.84);

    const p2 = new THREE.PlaneGeometry(0.64, 0.66);
    p2.translate(0, -0.31, 0);
    p2.rotateY(-0.52);
    p2.rotateX(-0.84);

    // 合并两个面片为一个 BufferGeometry
    const mergedGeo = this._mergeTwoGeometries(p1, p2);
    const frondMat = new THREE.MeshStandardMaterial({
      map: frondTex,
      alphaTest: 0.34,
      side: THREE.DoubleSide,
      roughness: 0.88,
      metalness: 0.02,
      emissive: new THREE.Color(0x061209),
      emissiveIntensity: 0.08,
    });

    this.foliageMesh = new THREE.InstancedMesh(mergedGeo, frondMat, this.foliageCount);
    this.foliageMesh.frustumCulled = false;
    this._dummy.rotation.order = 'YXZ';

    for (let i = 0; i < this.foliageCount; i += 1) {
      const t = Math.pow(i / this.foliageCount, 0.85);
      const y = 0.52 + t * (this.height - 0.56);
      const tierWave = 0.88 + 0.16 * Math.sin(t * Math.PI * 12.0);
      const coneR = this.baseRadius * (1.0 - t * 0.94) * tierWave;
      const radial = 0.24 + 0.72 * Math.pow(Math.random(), 0.48);
      const r = coneR * radial;
      const angle = i * 2.39996 + (Math.random() - 0.5) * 0.35; // 黄金角螺旋排布

      const pos = new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r);
      const scale = (0.52 + (1 - t) * 0.85) * (0.85 + Math.random() * 0.28);
      // local +Z 朝向树心外侧放射方向，枝梢自然向外、向下垂落
      const rotY = Math.atan2(pos.x, pos.z) + (Math.random() - 0.5) * 0.28;
      const rotX = (Math.random() - 0.5) * 0.16;

      this._foliageTransforms.push({ pos, scale, rotY, rotX });

      this._dummy.position.copy(pos);
      this._dummy.rotation.set(rotX, rotY, 0);
      this._dummy.scale.setScalar(scale);
      this._dummy.updateMatrix();
      this.foliageMesh.setMatrixAt(i, this._dummy.matrix);
    }

    this.foliageMesh.instanceMatrix.needsUpdate = true;
    this.group.add(this.foliageMesh);
  }

  _mergeTwoGeometries(g1, g2) {
    const pos1 = g1.attributes.position.array;
    const pos2 = g2.attributes.position.array;
    const uv1 = g1.attributes.uv.array;
    const uv2 = g2.attributes.uv.array;
    const norm1 = g1.attributes.normal.array;
    const norm2 = g2.attributes.normal.array;
    const idx1 = g1.index.array;
    const idx2 = g2.index.array;

    const pos = new Float32Array(pos1.length + pos2.length);
    pos.set(pos1, 0);
    pos.set(pos2, pos1.length);

    const uv = new Float32Array(uv1.length + uv2.length);
    uv.set(uv1, 0);
    uv.set(uv2, uv1.length);

    const norm = new Float32Array(norm1.length + norm2.length);
    norm.set(norm1, 0);
    norm.set(norm2, norm1.length);

    const vOffset = pos1.length / 3;
    const idx = new Uint16Array(idx1.length + idx2.length);
    idx.set(idx1, 0);
    for (let i = 0; i < idx2.length; i += 1) {
      idx[idx1.length + i] = idx2[i] + vOffset;
    }

    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    out.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
    out.setIndex(new THREE.BufferAttribute(idx, 1));
    return out;
  }

  _buildPbrBaubles() {
    const sphereGeo = new THREE.SphereGeometry(0.088, 16, 16);

    const rubyMat = new THREE.MeshPhysicalMaterial({
      color: 0xc8102e,
      roughness: 0.14,
      metalness: 0.32,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xf6c96c,
      roughness: 0.14,
      metalness: 0.94,
    });

    const rubyCount = 190;
    const goldCount = 170;
    this.rubyBaubles = new THREE.InstancedMesh(sphereGeo, rubyMat, rubyCount);
    this.goldBaubles = new THREE.InstancedMesh(sphereGeo, goldMat, goldCount);
    this.rubyBaubles.frustumCulled = false;
    this.goldBaubles.frustumCulled = false;

    const populate = (count, mesh, store) => {
      for (let i = 0; i < count; i += 1) {
        const t = Math.pow(Math.random(), 0.78);
        const y = 0.48 + t * (this.height - 0.78);
        const r = this.baseRadius * (1.0 - t * 0.92) * (1.02 + Math.random() * 0.14) + 0.08;
        const angle = Math.random() * Math.PI * 2;
        const treePos = new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r);

        const cTheta = Math.random() * Math.PI * 2;
        const cPhi = Math.acos(2 * Math.random() - 1);
        const cRad = 3.2 + Math.random() * 4.4;
        const chaosPos = new THREE.Vector3(
          Math.sin(cPhi) * Math.cos(cTheta) * cRad,
          2.6 + Math.cos(cPhi) * (cRad * 0.48),
          Math.sin(cPhi) * Math.sin(cTheta) * cRad,
        );

        const baseScale = 0.65 + (1 - t * 0.5) * 0.65;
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

    const cWarmWhite = new THREE.Color(0xfff7df);
    const cGoldAmber = new THREE.Color(0xffbd52);
    const cHoneyOrange = new THREE.Color(0xff8e2b);
    const cRubyGlow = new THREE.Color(0xff2c4a);

    for (let i = 0; i < count; i += 1) {
      const i3 = i * 3;
      const color = new THREE.Color();
      let x = 0;
      let y = 0;
      let z = 0;
      let size = 16.0;
      let hdr = 1.5;

      if (i < count * 0.55) {
        // 密集暖金串联灯海（包覆在树冠外层，营造参考图里的“千灯璀璨感”）
        const t = Math.pow(Math.random(), 0.82);
        y = 0.36 + t * (this.height - 0.32);
        const coneR = this.baseRadius * (1.0 - t * 0.94);
        const strandAngle = t * Math.PI * 28.0 + (i % 5) * 1.25 + (Math.random() - 0.5) * 0.45;
        const r = coneR * (1.06 + Math.random() * 0.14) + 0.06;
        x = Math.cos(strandAngle) * r;
        z = Math.sin(strandAngle) * r;

        const pick = Math.random();
        if (pick < 0.38) {
          color.copy(cWarmWhite);
          hdr = 1.15;
        } else if (pick < 0.78) {
          color.copy(cGoldAmber);
          hdr = 1.05;
        } else if (pick < 0.9) {
          color.copy(cHoneyOrange);
          hdr = 0.95;
        } else {
          color.copy(cRubyGlow);
          hdr = 1.05;
        }
        size = 7.5 + Math.random() * 8.5;
      } else {
        // 围绕圣诞树的悬浮金色星尘与互动光粒
        const t = Math.random();
        y = 0.18 + t * (this.height + 0.45);
        const coneR = this.baseRadius * (1.0 - Math.min(0.92, t * 0.88));
        const r = coneR * (0.95 + Math.random() * 0.56);
        const angle = Math.random() * Math.PI * 2;
        x = Math.cos(angle) * r;
        z = Math.sin(angle) * r;

        color.copy(cGoldAmber).lerp(cWarmWhite, Math.random() * 0.45);
        size = 5.0 + Math.random() * 6.5;
        hdr = 0.65 + Math.random() * 0.35;
      }

      treePositions[i3] = x;
      treePositions[i3 + 1] = y;
      treePositions[i3 + 2] = z;

      // 散开星河：360° 环绕客厅空间的梦幻银河
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const rad = 2.6 + Math.random() * 5.2;
      chaosPositions[i3] = Math.sin(phi) * Math.cos(theta) * rad;
      chaosPositions[i3 + 1] = 2.5 + Math.cos(phi) * (rad * 0.48);
      chaosPositions[i3 + 2] = Math.sin(phi) * Math.sin(theta) * rad;

      colors[i3] = color.r;
      colors[i3 + 1] = color.g;
      colors[i3 + 2] = color.b;
      sizes[i] = size;
      phases[i] = Math.random() * Math.PI * 2;
      hdrMultipliers[i] = hdr;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(treePositions, 3));
    geometry.setAttribute('aChaosPos', new THREE.BufferAttribute(chaosPositions, 3));
    geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geometry.setAttribute('aHdr', new THREE.BufferAttribute(hdrMultipliers, 1));

    this.shaderMaterial = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uMorph: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uHoverPos: { value: new THREE.Vector3(0, 2.2, 0) },
        uHoverStrength: { value: 0 },
        uBurstOrigin: { value: new THREE.Vector3(0, 2.5, 0.8) },
        uBurstAge: { value: 99.0 },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aChaosPos;
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aPhase;
        attribute float aHdr;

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

          // 散开/汇聚时的 360° 银河旋涡旋转
          float swirl = sin(ease * 3.1415926) * (2.8 + aPhase * 0.35);
          basePos.xz = rot2d(swirl) * basePos.xz;
          if (ease > 0.01) {
            basePos.xz = rot2d(uTime * 0.14 * ease) * basePos.xz;
          }

          // 呼吸与微风摇曳
          float drift = sin(uTime * 1.3 + aPhase + basePos.y * 1.4) * (0.015 + ease * 0.14);
          basePos.x += drift;
          basePos.z += cos(uTime * 1.1 + aPhase) * (0.015 + ease * 0.12);

          // 鼠标悬停 3D 星尘拨动波纹
          float hoverBoost = 0.0;
          if (uHoverStrength > 0.001) {
            vec3 toP = basePos - uHoverPos;
            float dist = length(toP);
            float rad = 1.05;
            if (dist < rad) {
              float inf = 1.0 - dist / rad;
              inf = inf * inf * uHoverStrength;
              vec3 pushDir = normalize(toP + vec3(0.0001, 0.03, 0.02));
              vec3 tangent = vec3(-pushDir.z, 0.18, pushDir.x);
              basePos += (pushDir * 0.36 + tangent * 0.24) * inf;
              hoverBoost = inf;
            }
          }

          // 点击树身扩散的璀璨金色冲击波环
          float burstBoost = 0.0;
          if (uBurstAge < 1.9) {
            float waveR = uBurstAge * 3.6;
            float dWave = abs(length(basePos - uBurstOrigin) - waveR);
            float ring = exp(-dWave * dWave * 11.0) * (1.0 - uBurstAge / 1.9);
            basePos += normalize(basePos - uBurstOrigin + vec3(0.0, 0.06, 0.0)) * ring * 0.28;
            burstBoost = ring;
          }

          vec4 mvPos = modelViewMatrix * vec4(basePos, 1.0);
          gl_Position = projectionMatrix * mvPos;

          float twinkle = 0.62 + 0.38 * sin(uTime * 3.1 + aPhase * 4.0);
          float scaleGain = 1.0 + hoverBoost * 0.9 + burstBoost * 1.05 + ease * 0.4;
          gl_PointSize = aSize * twinkle * scaleGain * uPixelRatio * (1.0 / max(1.8, -mvPos.z));

          vColor = mix(aColor, vec3(1.0, 0.9, 0.62), clamp(hoverBoost * 0.7 + burstBoost * 0.85, 0.0, 1.0));
          vBoost = aHdr + hoverBoost * 0.85 + burstBoost * 1.1;
          vAlpha = mix(0.42, 0.82, twinkle);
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

          float core = exp(-d * d * 26.0);
          float halo = smoothstep(0.5, 0.0, d) * 0.5;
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
    this.starGroup.position.set(0, this.height + 0.14, 0);

    // 实体 3D 发光金星核
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.18, 0),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2.2, 1.4) }),
    );
    core.scale.set(0.8, 1.25, 0.8);
    this.starGroup.add(core);

    // 自定义 GLSL 八芒十字星芒光晕平面（复刻参考图耀眼星冠）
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

          // 锐利十字星芒
          float rayH = exp(-abs(p.y) * 24.0) * exp(-abs(p.x) * 2.1);
          float rayV = exp(-abs(p.x) * 24.0) * exp(-abs(p.y) * 1.9);

          // 45° 斜向次级星芒
          vec2 pr = vec2(p.x * 0.7071 - p.y * 0.7071, p.x * 0.7071 + p.y * 0.7071);
          float rayD1 = exp(-abs(pr.y) * 34.0) * exp(-abs(pr.x) * 3.8);
          float rayD2 = exp(-abs(pr.x) * 34.0) * exp(-abs(pr.y) * 3.8);

          // 中心炽热光核 + 暖金辉光
          float glow = exp(-d * 4.5) * 1.45;
          float total = (glow + (rayH + rayV) * 1.25 + (rayD1 + rayD2) * 0.7) * pulse;

          vec3 col = mix(vec3(1.6, 0.95, 0.35), vec3(2.8, 2.45, 1.8), clamp(total * 0.55, 0.0, 1.0));
          gl_FragColor = vec4(col * total, clamp(total, 0.0, 1.0));
        }
      `,
    });

    this.starFlarePlane = new THREE.Mesh(new THREE.PlaneGeometry(1.65, 1.65), this.starFlareMat);
    this.starGroup.add(this.starFlarePlane);
    this.group.add(this.starGroup);
  }

  _buildAnchorSlots() {
    /*
     * 15 个 360° 均匀环绕的树身挂点 (Anchor_01 ~ Anchor_15)，保留 Blender Empty 命名规范
     */
    const rows = [
      { y: 1.05, r: 1.54, count: 4 },
      { y: 1.85, r: 1.28, count: 4 },
      { y: 2.68, r: 0.98, count: 3 },
      { y: 3.45, r: 0.71, count: 2 },
      { y: 4.18, r: 0.44, count: 2 },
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
          Math.cos(cTheta) * (3.2 + Math.random() * 1.8),
          1.8 + Math.random() * 2.8,
          Math.sin(cTheta) * (3.2 + Math.random() * 1.8),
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
    const hitGeo = new THREE.ConeGeometry(this.baseRadius + 0.18, this.height + 0.25, 20);
    this.hitProxy = new THREE.Mesh(hitGeo, new THREE.MeshBasicMaterial({ visible: false }));
    this.hitProxy.position.y = this.height * 0.5;
    this.hitProxy.userData.interactiveId = 'CHRISTMAS_TREE';
    this.hitProxy.userData.label = '星辉圣诞树 · 悬停拨动星尘 / 点击挂饰';
    this.group.add(this.hitProxy);
  }

  _createLuxuryOrnament(type) {
    const ornament = new THREE.Group();
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xf4cb74,
      metalness: 0.94,
      roughness: 0.16,
    });

    if (type === 'ruby_orb') {
      const gem = new THREE.Mesh(
        new THREE.SphereGeometry(0.115, 20, 20),
        new THREE.MeshPhysicalMaterial({
          color: 0xcc1232,
          emissive: 0x5c0615,
          emissiveIntensity: 0.55,
          roughness: 0.1,
          metalness: 0.2,
          clearcoat: 1.0,
          clearcoatRoughness: 0.06,
        }),
      );
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.048, 0.04, 12), goldMat);
      collar.position.y = 0.118;
      ornament.add(gem, collar);
    } else if (type === 'gold_gear') {
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.022, 10, 24), goldMat);
      for (let t = 0; t < 8; t += 1) {
        const a = (t / 8) * Math.PI * 2;
        const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.034, 0.024), goldMat);
        tooth.position.set(Math.cos(a) * 0.12, Math.sin(a) * 0.12, 0);
        tooth.rotation.z = a;
        ornament.add(tooth);
      }
      const core = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.052, 0),
        new THREE.MeshStandardMaterial({
          color: 0xff3b58,
          emissive: 0xc81430,
          emissiveIntensity: 1.4,
          roughness: 0.14,
        }),
      );
      ornament.add(wheel, core);
    } else if (type === 'mini_gift') {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.15, 0.15, 0.15),
        new THREE.MeshStandardMaterial({ color: 0x8a1126, roughness: 0.7, metalness: 0.1 }),
      );
      const rib1 = new THREE.Mesh(new THREE.BoxGeometry(0.158, 0.158, 0.03), goldMat);
      const rib2 = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.158, 0.158), goldMat);
      const bow = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.01, 8, 16), goldMat);
      bow.position.y = 0.092;
      ornament.add(box, rib1, rib2, bow);
    } else {
      // crow_charm: 黑曜石与暗金乌鸦徽章挂坠
      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.105, 0.105, 0.028, 20),
        new THREE.MeshStandardMaterial({ color: 0x16171f, metalness: 0.7, roughness: 0.25 }),
      );
      disc.rotation.x = Math.PI / 2;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.015, 8, 24), goldMat);
      const gemEye = new THREE.Mesh(
        new THREE.SphereGeometry(0.028, 10, 10),
        new THREE.MeshStandardMaterial({
          color: 0xff304c,
          emissive: 0xe61938,
          emissiveIntensity: 1.9,
        }),
      );
      gemEye.position.z = 0.02;
      ornament.add(disc, rim, gemEye);
    }

    return ornament;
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

  /**
   * 当玩家直接点击底部挂件按钮时，自动挑取面向当前镜头最近的一个空挂点直接挂上
   */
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

    const camPos = camera ? camera.position : new THREE.Vector3(0, 2.5, 8);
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

    // 树冠松枝随散开平滑隐退 / 汇聚
    const foliageScaleFactor = Math.max(0.001, 1.0 - this.currentMorph * 1.35);
    this.foliageMesh.visible = foliageScaleFactor > 0.02;
    if (this.foliageMesh.visible && (this.currentMorph > 0.002 || this.targetMorph === 0)) {
      for (let i = 0; i < this._foliageTransforms.length; i += 1) {
        const f = this._foliageTransforms[i];
        this._dummy.position.copy(f.pos);
        this._dummy.rotation.set(f.rotX, f.rotY, 0);
        this._dummy.scale.setScalar(f.scale * foliageScaleFactor);
        this._dummy.updateMatrix();
        this.foliageMesh.setMatrixAt(i, this._dummy.matrix);
      }
      this.foliageMesh.instanceMatrix.needsUpdate = true;
    }

    // 360 颗 PBR 红金彩球同步在树态/星河态间平滑移动
    const updateBaubles = (mesh, store) => {
      for (let i = 0; i < store.length; i += 1) {
        const b = store[i];
        this._dummy.position.lerpVectors(b.treePos, b.chaosPos, this.currentMorph);
        if (this.currentMorph > 0.02) {
          this._dummy.position.y += Math.sin(elapsed * 1.4 + b.phase) * 0.14 * this.currentMorph;
        }
        this._dummy.rotation.set(0, elapsed * 0.5 + b.phase, 0);
        this._dummy.scale.setScalar(b.baseScale);
        this._dummy.updateMatrix();
        mesh.setMatrixAt(i, this._dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    };
    if (this.currentMorph > 0.002 || this.targetMorph > 0) {
      updateBaubles(this.rubyBaubles, this._rubyTransforms);
      updateBaubles(this.goldBaubles, this._goldTransforms);
    }

    // 树顶耀眼八芒星芒始终朝向摄像机
    this.starGroup.position.y =
      this.height + 0.14 + this.currentMorph * 0.75 + Math.sin(elapsed * 2.0) * 0.03;
    this.starFlareMat.uniforms.uTime.value = elapsed;
    if (camera) {
      this.starFlarePlane.lookAt(camera.position);
    }

    // 15 个挂点在树态/星河态间平滑移动 + 微摆
    for (const slot of this.anchorSlots) {
      slot.node.position.lerpVectors(slot.treePos, slot.chaosPos, this.currentMorph);
      if (slot.occupied && slot.node.children.length > 0) {
        const ornament = slot.node.children[0];
        ornament.rotation.y = elapsed * 0.7 + slot.phase;
        ornament.rotation.z = Math.sin(elapsed * 1.8 + slot.phase) * 0.08;
      }
    }

    // 挂饰弹簧缩放动画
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
