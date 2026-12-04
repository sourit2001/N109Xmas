import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';

/**
 * GothicLivingRoom
 *
 * 真 360° 四面各异的哥特暗黑奢华客厅空间（告别镜像贴图假墙）：
 * - 北墙 (z = -8.8)：真 3D 雕花大理石真火壁炉（GLSL 动态火焰 + 摇曳暖橙点光）+ 红黑抽象现代挂画 + 圣诞花环
 * - 西墙 (x = -8.8)：博物馆级玻璃枪械展示墙 + 哥特夜雪窗（支持点击互动触发台词）
 * - 东墙 (x = +8.8)：暖光黑胶书柜墙 + 3D 巴洛克暗金雕花黑皮拉扣沙发、大理石茶几、威士忌酒瓶与台灯
 * - 南墙 (z = +8.8)：三连落地哥特雪夜观景窗与酒红丝绒垂帘
 * - 地面：Three.js Reflector 实时镜面反射 + 暗黑大理石金边釉面
 * - 穹顶：格栅藻井天花板 + 12 烛火黑金王冠吊灯
 */
export class GothicLivingRoom {
  constructor(scene, bokehTexture, registerInteractive) {
    this.scene = scene;
    this.bokehTexture = bokehTexture;
    this.registerInteractive = registerInteractive;

    this.halfSize = 8.8;
    this.height = 9.2;
    this.fireLevel = 2; // 1: 低火, 2: 中火, 3: 旺火

    this.group = new THREE.Group();
    this.candles = [];
    this.garlandLights = [];
    this.wallMaterials = [];

    this._buildMaterials();
    this._buildFourUniqueWalls();
    this._buildCornerPilastersAndCeiling();
    this._buildNorthFireplaceAndPainting();
    this._buildEastBaroqueLounge();
    this._buildReflectiveMarbleFloor();

    this.scene.add(this.group);
  }

  _buildMaterials() {
    this.matDarkStone = new THREE.MeshStandardMaterial({
      color: 0x1b1920,
      roughness: 0.78,
      metalness: 0.14,
    });
    this.matDarkWood = new THREE.MeshStandardMaterial({
      color: 0x181110,
      roughness: 0.62,
      metalness: 0.15,
    });
    this.matGold = new THREE.MeshStandardMaterial({
      color: 0xdab26b,
      roughness: 0.24,
      metalness: 0.9,
    });
    this.matCrimsonVelvet = new THREE.MeshStandardMaterial({
      color: 0x7c1124,
      roughness: 0.88,
      metalness: 0.05,
    });

    // 程序化菱形拉扣黑皮纹理
    const tuftCanvas = document.createElement('canvas');
    tuftCanvas.width = 256;
    tuftCanvas.height = 256;
    const tctx = tuftCanvas.getContext('2d');
    tctx.fillStyle = '#808080';
    tctx.fillRect(0, 0, 256, 256);
    tctx.strokeStyle = '#303030';
    tctx.lineWidth = 4;
    for (let i = -256; i < 512; i += 64) {
      tctx.beginPath();
      tctx.moveTo(i, 0);
      tctx.lineTo(i + 256, 256);
      tctx.stroke();
      tctx.beginPath();
      tctx.moveTo(i, 256);
      tctx.lineTo(i + 256, 0);
      tctx.stroke();
    }
    const tuftBump = new THREE.CanvasTexture(tuftCanvas);
    tuftBump.wrapS = THREE.RepeatWrapping;
    tuftBump.wrapT = THREE.RepeatWrapping;
    tuftBump.repeat.set(4, 2);

    this.matTuftedLeather = new THREE.MeshStandardMaterial({
      color: 0x141318,
      roughness: 0.38,
      metalness: 0.22,
      bumpMap: tuftBump,
      bumpScale: 0.035,
    });
  }

  _loadWallMat(texturePath, fallbackColor = 0x18161d) {
    const mat = new THREE.MeshStandardMaterial({
      color: fallbackColor,
      emissive: new THREE.Color(0xfff4ea),
      emissiveIntensity: 0.72,
      roughness: 0.88,
      metalness: 0.06,
    });

    const loader = new THREE.TextureLoader();
    loader.load(texturePath, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      mat.color.setHex(0xffffff);
      mat.map = tex;
      mat.emissiveMap = tex;
      mat.needsUpdate = true;
    });

    this.wallMaterials.push(mat);
    return mat;
  }

  _buildFourUniqueWalls() {
    const S = this.halfSize;
    const W = S * 2;
    const H = this.height;

    // 1. 北墙 (z = -S)：深色暗纹护墙壁面（承载 3D 壁炉与红黑画）
    const northWall = new THREE.Mesh(
      new THREE.PlaneGeometry(W, H),
      new THREE.MeshStandardMaterial({ color: 0x15141b, roughness: 0.85, metalness: 0.08 }),
    );
    northWall.position.set(0, H / 2, -S);
    this.group.add(northWall);

    // 2. 西墙 (x = -S)：博物馆级玻璃枪械展示墙
    const westWall = new THREE.Mesh(
      new THREE.PlaneGeometry(W, H),
      this._loadWallMat('/textures/west_gun_wall.jpg'),
    );
    westWall.rotation.y = Math.PI / 2;
    westWall.position.set(-S, H / 2, 0);
    this.registerInteractive(westWall, 'GUN_WALL', '枪械展示墙 · 点击触发语音');
    this.group.add(westWall);

    // 3. 东墙 (x = +S)：暖光黑胶唱片与古典书柜墙
    const eastWall = new THREE.Mesh(
      new THREE.PlaneGeometry(W, H),
      this._loadWallMat('/textures/east_vinyl_wall.jpg'),
    );
    eastWall.rotation.y = -Math.PI / 2;
    eastWall.position.set(S, H / 2, 0);
    this.group.add(eastWall);

    // 4. 南墙 (z = +S)：三连哥特落地雪窗与酒红丝绒垂帘
    const southWall = new THREE.Mesh(
      new THREE.PlaneGeometry(W, H),
      this._loadWallMat('/textures/south_snow_window.jpg'),
    );
    southWall.rotation.y = Math.PI;
    southWall.position.set(0, H / 2, S);
    this.group.add(southWall);
  }

  _buildCornerPilastersAndCeiling() {
    const S = this.halfSize;
    const H = this.height;

    // 四角 3D 石雕立柱，让四面墙衔接自然有建筑厚重感
    [
      [-S + 0.15, -S + 0.15],
      [S - 0.15, -S + 0.15],
      [-S + 0.15, S - 0.15],
      [S - 0.15, S - 0.15],
    ].forEach(([cx, cz]) => {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.65, H, 0.65), this.matDarkStone);
      col.position.set(cx, H / 2, cz);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.28, 0.84), this.matGold);
      cap.position.set(cx, H - 0.25, cz);
      this.group.add(col, cap);
    });

    // 环绕大厅顶部的暗金线脚檐口
    const corniceGeo = new THREE.BoxGeometry(S * 2, 0.22, 0.26);
    [
      { x: 0, z: -S + 0.12, ry: 0 },
      { x: 0, z: S - 0.12, ry: 0 },
      { x: -S + 0.12, z: 0, ry: Math.PI / 2 },
      { x: S - 0.12, z: 0, ry: Math.PI / 2 },
    ].forEach((c) => {
      const mesh = new THREE.Mesh(corniceGeo, this.matGold);
      mesh.position.set(c.x, H - 0.14, c.z);
      mesh.rotation.y = c.ry;
      this.group.add(mesh);
    });

    // 暗黑格栅藻井天花板
    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(S * 2, S * 2),
      new THREE.MeshStandardMaterial({ color: 0x0d0c11, roughness: 0.9, side: THREE.DoubleSide }),
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = H;
    this.group.add(ceiling);

    // 十字天花板暗木横梁
    for (let i = -1; i <= 1; i += 1) {
      const beamX = new THREE.Mesh(new THREE.BoxGeometry(S * 2, 0.28, 0.34), this.matDarkWood);
      beamX.position.set(0, H - 0.14, i * 4.4);
      const beamZ = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.28, S * 2), this.matDarkWood);
      beamZ.position.set(i * 4.4, H - 0.14, 0);
      this.group.add(beamX, beamZ);
    }

    // 顶部正中 3D 哥特黑金王冠吊灯（12 支摇曳暖光烛火）
    const chandelier = new THREE.Group();
    chandelier.position.set(0, 7.65, 0);

    const ringIron = new THREE.Mesh(
      new THREE.TorusGeometry(2.05, 0.08, 10, 48),
      new THREE.MeshStandardMaterial({ color: 0x15141a, metalness: 0.72, roughness: 0.32 }),
    );
    ringIron.rotation.x = Math.PI / 2;
    const ringGold = new THREE.Mesh(new THREE.TorusGeometry(2.08, 0.025, 8, 48), this.matGold);
    ringGold.rotation.x = Math.PI / 2;
    ringGold.position.y = -0.05;
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.6, 8), this.matGold);
    rod.position.y = 0.8;
    chandelier.add(ringIron, ringGold, rod);

    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      const x = Math.cos(a) * 2.05;
      const z = Math.sin(a) * 2.05;
      const candle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.03, 0.24, 8),
        new THREE.MeshStandardMaterial({ color: 0xf7efe0, roughness: 0.55 }),
      );
      candle.position.set(x, 0.14, z);
      const flame = new THREE.Mesh(
        new THREE.SphereGeometry(0.045, 8, 8),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.55, 0.7) }),
      );
      flame.position.set(x, 0.3, z);
      flame.userData.phase = i * 0.65;
      this.candles.push(flame);
      chandelier.add(candle, flame);
    }
    this.group.add(chandelier);
  }

  _buildNorthFireplaceAndPainting() {
    const fp = new THREE.Group();
    fp.position.set(0, 0, -this.halfSize + 0.45);

    // 雕花暗黑大理石壁炉架
    const pillarL = new THREE.Mesh(new THREE.BoxGeometry(0.65, 2.75, 0.9), this.matDarkStone);
    pillarL.position.set(-1.35, 1.375, 0);
    const pillarR = pillarL.clone();
    pillarR.position.x = 1.35;

    const mantel = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.28, 1.05), this.matDarkStone);
    mantel.position.set(0, 2.84, 0.06);
    const mantelTrim = new THREE.Mesh(new THREE.BoxGeometry(3.72, 0.06, 1.08), this.matGold);
    mantelTrim.position.set(0, 2.68, 0.08);

    const hearthBack = new THREE.Mesh(
      new THREE.BoxGeometry(2.15, 2.55, 0.2),
      new THREE.MeshStandardMaterial({ color: 0x0b090c, roughness: 0.95 }),
    );
    hearthBack.position.set(0, 1.28, -0.32);

    // 壁炉松枝花环与暖金灯珠
    const pineMat = new THREE.MeshStandardMaterial({ color: 0x113823, roughness: 0.85 });
    const garland = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.12, 8, 24, Math.PI), pineMat);
    garland.rotation.z = Math.PI;
    garland.scale.set(1.9, 0.42, 0.8);
    garland.position.set(0, 3.02, 0.46);
    fp.add(pillarL, pillarR, mantel, mantelTrim, hearthBack, garland);

    for (let i = -5; i <= 5; i += 1) {
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.036, 8, 8),
        new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? new THREE.Color(2.1, 1.5, 0.72) : new THREE.Color(2.0, 0.25, 0.38),
        }),
      );
      bulb.position.set(i * 0.28, 2.96 + Math.abs(i) * 0.015, 0.56);
      bulb.userData.phase = i * 0.7;
      this.garlandLights.push(bulb);
      fp.add(bulb);
    }

    // 壁炉上方标志性红黑抽象现代画
    const artCanvas = document.createElement('canvas');
    artCanvas.width = 512;
    artCanvas.height = 640;
    const actx = artCanvas.getContext('2d');
    actx.fillStyle = '#120a0d';
    actx.fillRect(0, 0, 512, 640);
    actx.fillStyle = '#8e1324';
    actx.fillRect(210, 40, 220, 560);
    actx.fillStyle = '#c41d34';
    actx.fillRect(265, 95, 115, 430);
    actx.fillStyle = 'rgba(18, 10, 14, 0.48)';
    actx.fillRect(190, 280, 260, 140);

    const artTex = new THREE.CanvasTexture(artCanvas);
    artTex.colorSpace = THREE.SRGBColorSpace;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.35, 3.05, 0.1), this.matGold);
    frame.position.set(0, 5.15, -0.35);
    const canvasMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.16, 2.86),
      new THREE.MeshStandardMaterial({ map: artTex, roughness: 0.55 }),
    );
    canvasMesh.position.set(0, 5.15, -0.29);
    fp.add(frame, canvasMesh);

    // GLSL 动态壁炉火焰
    this.fireShaderMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uFireScale: { value: 1.0 },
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
        uniform float uFireScale;
        varying vec2 vUv;

        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
                     mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
        }
        float fbm(vec2 p) {
          float v = 0.0; float a = 0.5;
          for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.04; a *= 0.5; }
          return v;
        }

        void main() {
          float x = (vUv.x - 0.5) * 2.0;
          float y = vUv.y;
          float n = fbm(vec2(x * 2.5, y * 3.2 - uTime * 2.8));
          float taper = mix(0.95, 0.14, pow(y, 0.78));
          float shape = 1.0 - smoothstep(taper * 0.42, taper, abs(x) + (n - 0.5) * 0.55);
          float vMask = smoothstep(0.0, 0.15, y) * (1.0 - smoothstep(0.46, 0.98, y + (n - 0.45) * 0.35));
          float flame = clamp(shape * vMask * uFireScale, 0.0, 1.6);
          if (flame < 0.02) discard;

          vec3 col = mix(vec3(0.85, 0.14, 0.06), vec3(1.5, 0.64, 0.16), smoothstep(0.15, 0.65, flame));
          col = mix(col, vec3(2.35, 1.85, 1.05), smoothstep(0.68, 1.25, flame));
          gl_FragColor = vec4(col * flame, clamp(flame * 0.95, 0.0, 0.95));
        }
      `,
    });

    const flameMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.65, 1.45), this.fireShaderMat);
    flameMesh.position.set(0, 0.85, 0.02);
    fp.add(flameMesh);

    // 摇曳壁炉暖橙点光源
    this.fireplaceLight = new THREE.PointLight(0xff8c3a, 7.5, 15, 1.45);
    this.fireplaceLight.position.set(0, 1.25, 0.85);
    fp.add(this.fireplaceLight);

    // 壁炉交互碰撞盒
    const fireHit = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 3.0, 1.1),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    fireHit.position.set(0, 1.5, 0.1);
    this.registerInteractive(fireHit, 'FIREPLACE', '真火壁炉 · 点击切换火势与听语音');
    fp.add(fireHit);

    this.group.add(fp);
  }

  _buildEastBaroqueLounge() {
    const lounge = new THREE.Group();
    // 摆放在东侧黑胶书柜壁前，面向中央圣诞树
    lounge.position.set(5.45, 0, 0);
    lounge.rotation.y = -Math.PI / 2;

    // 巴洛克黑皮拉扣沙发 + 暗金雕花顶冠
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.56, 1.15), this.matTuftedLeather);
    base.position.y = 0.42;
    const back = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.95, 0.3), this.matTuftedLeather);
    back.position.set(0, 1.05, -0.44);
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.72, 1.15), this.matTuftedLeather);
    armL.position.set(-1.46, 0.72, 0);
    const armR = armL.clone();
    armR.position.x = 1.46;

    const goldBase = new THREE.Mesh(new THREE.BoxGeometry(3.28, 0.08, 1.22), this.matGold);
    goldBase.position.y = 0.16;
    const crown = new THREE.Mesh(
      new THREE.TorusGeometry(0.76, 0.055, 8, 24, Math.PI),
      this.matGold,
    );
    crown.position.set(0, 1.48, -0.44);
    crown.scale.set(1.45, 0.52, 1);

    const pillowL = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.48, 0.2), this.matCrimsonVelvet);
    pillowL.position.set(-0.85, 0.92, -0.18);
    pillowL.rotation.set(-0.18, 0.2, 0.08);
    const pillowR = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.44, 0.18), this.matCrimsonVelvet);
    pillowR.position.set(0.85, 0.9, -0.18);
    pillowR.rotation.set(-0.16, -0.22, -0.06);

    lounge.add(base, back, armL, armR, goldBase, crown, pillowL, pillowR);

    // 圆形黑大理石茶几 + 水晶威士忌酒瓶
    const tableTop = new THREE.Mesh(
      new THREE.CylinderGeometry(0.82, 0.82, 0.08, 28),
      this.matDarkStone,
    );
    tableTop.position.set(0, 0.56, 1.45);
    const tableRim = new THREE.Mesh(new THREE.TorusGeometry(0.83, 0.025, 8, 32), this.matGold);
    tableRim.rotation.x = Math.PI / 2;
    tableRim.position.set(0, 0.56, 1.45);
    const tablePedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.42, 0.52, 20),
      this.matDarkWood,
    );
    tablePedestal.position.set(0, 0.26, 1.45);

    const decanter = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.3, 0.18),
      new THREE.MeshPhysicalMaterial({
        color: 0xe68422,
        emissive: 0x6b2c04,
        emissiveIntensity: 0.45,
        roughness: 0.12,
        clearcoat: 1.0,
      }),
    );
    decanter.position.set(-0.14, 0.76, 1.42);
    lounge.add(tableTop, tableRim, tablePedestal, decanter);

    // 沙发旁暖光黄铜台灯
    const sideStand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 0.72, 18),
      this.matDarkWood,
    );
    sideStand.position.set(2.05, 0.36, -0.1);
    const lampPole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.055, 0.56, 10),
      this.matGold,
    );
    lampPole.position.set(2.05, 1.0, -0.1);
    const lampShade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.34, 0.38, 20, 1, true),
      new THREE.MeshStandardMaterial({
        color: 0xffe4b8,
        emissive: 0xffa64d,
        emissiveIntensity: 1.75,
        side: THREE.DoubleSide,
      }),
    );
    lampShade.position.set(2.05, 1.38, -0.1);
    const lampLight = new THREE.PointLight(0xffb566, 3.6, 8, 1.5);
    lampLight.position.set(2.05, 1.32, 0.1);
    lounge.add(sideStand, lampPole, lampShade, lampLight);

    this.group.add(lounge);
  }

  _buildReflectiveMarbleFloor() {
    const size = this.halfSize * 2;
    const mirrorFloor = new Reflector(new THREE.PlaneGeometry(size, size), {
      clipBias: 0.003,
      textureWidth: Math.min(1024, Math.floor(window.innerWidth * 0.75)),
      textureHeight: Math.min(1024, Math.floor(window.innerHeight * 0.75)),
      color: 0x745f4f,
    });
    mirrorFloor.rotation.x = -Math.PI / 2;
    mirrorFloor.position.y = 0;
    this.group.add(mirrorFloor);

    // 暗黑大理石镶金线釉面：中心反光清晰倒映圣诞树，四周过渡到深邃大理石质感
    const glazeCanvas = document.createElement('canvas');
    glazeCanvas.width = 512;
    glazeCanvas.height = 512;
    const gctx = glazeCanvas.getContext('2d');
    const rad = gctx.createRadialGradient(256, 256, 28, 256, 256, 256);
    rad.addColorStop(0, 'rgba(14, 11, 16, 0.36)');
    rad.addColorStop(0.52, 'rgba(12, 10, 15, 0.58)');
    rad.addColorStop(0.92, 'rgba(10, 8, 13, 0.78)');
    rad.addColorStop(1, 'rgba(9, 7, 11, 0.88)');
    gctx.fillStyle = rad;
    gctx.fillRect(0, 0, 512, 512);

    gctx.strokeStyle = 'rgba(218, 178, 107, 0.22)';
    gctx.lineWidth = 2;
    [98, 168, 228].forEach((r) => {
      gctx.beginPath();
      gctx.arc(256, 256, r, 0, Math.PI * 2);
      gctx.stroke();
    });

    const glazeTex = new THREE.CanvasTexture(glazeCanvas);
    glazeTex.colorSpace = THREE.SRGBColorSpace;
    const glazeMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(size, size),
      new THREE.MeshBasicMaterial({ map: glazeTex, transparent: true, depthWrite: false }),
    );
    glazeMesh.rotation.x = -Math.PI / 2;
    glazeMesh.position.y = 0.005;
    this.group.add(glazeMesh);
  }

  setMood(mode) {
    const isWarm = mode === 'warm';
    this.wallMaterials.forEach((m) => {
      m.emissive.setHex(isWarm ? 0xfff4ea : 0x7c92c4);
      m.emissiveIntensity = isWarm ? 0.72 : 0.42;
    });
  }

  cycleFireLevel() {
    this.fireLevel = (this.fireLevel % 3) + 1;
    return this.fireLevel;
  }

  update(elapsed) {
    if (this.fireShaderMat) {
      this.fireShaderMat.uniforms.uTime.value = elapsed;
      this.fireShaderMat.uniforms.uFireScale.value =
        this.fireLevel === 1 ? 0.65 : this.fireLevel === 3 ? 1.32 : 1.0;
    }

    if (this.fireplaceLight) {
      const base = this.fireLevel === 1 ? 4.2 : this.fireLevel === 3 ? 10.5 : 7.5;
      const flicker = Math.sin(elapsed * 9.5) * 0.45 + Math.sin(elapsed * 16.3) * 0.25;
      this.fireplaceLight.intensity = base + flicker;
    }

    this.candles.forEach((f) => {
      f.scale.setScalar(0.85 + 0.24 * Math.sin(elapsed * 7.5 + f.userData.phase));
    });
    this.garlandLights.forEach((b) => {
      b.scale.setScalar(0.82 + 0.26 * Math.sin(elapsed * 2.8 + b.userData.phase));
    });
  }
}
