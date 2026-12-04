import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';

/**
 * GothicLivingRoom
 *
 * 暗点老大顶层豪宅尺度：34m × 34m × 15.5m 四面各异哥特奢华大厅（彻底消除方块家具）：
 * - 北墙 (z = -17)：精雕黑大理石真火壁炉与红黑现代挂画（叠加 3D GLSL 动态壁炉火 + 摇曳暖橙光）
 * - 西墙 (x = -17)：博物馆级玻璃枪械展示墙与哥特雪窗（支持点击互动）
 * - 东墙 (x = +17)：精雕巴洛克暗金黑皮沙发、黑大理石威士忌茶几与暖光黑胶书柜（支持点击互动）
 * - 南墙 (z = +17)：三连落地哥特雪夜观景窗与酒红丝绒垂帘
 * - 地面：34m × 34m Three.js Reflector 实时镜面反射暗黑大理石地板
 * - 穹顶：15.5m 挑高格栅藻井天花板 + 24 烛火 3.8m 巨型黑金王冠吊灯
 *
 * 【后续接入 Blender .glb 精模家具接口】
 * 在本类构造器中利用 GLTFLoader 加载自定义 .glb 沙发/壁炉模型并添加至 this.group 即可。
 */
export class GothicLivingRoom {
  constructor(scene, bokehTexture, registerInteractive) {
    this.scene = scene;
    this.bokehTexture = bokehTexture;
    this.registerInteractive = registerInteractive;

    this.halfSize = 17.0;
    this.height = 15.5;
    this.fireLevel = 2; // 1: 低火, 2: 中火, 3: 旺火

    this.group = new THREE.Group();
    this.candles = [];
    this.wallMaterials = [];

    this._buildMaterials();
    this._buildFourUniqueWalls();
    this._buildMonumentalArchitecture();
    this._buildNorthFireplaceFX();
    this._buildReflectiveMarbleFloor();

    this.scene.add(this.group);
  }

  _buildMaterials() {
    this.matDarkStone = new THREE.MeshStandardMaterial({
      color: 0x1a181f,
      roughness: 0.78,
      metalness: 0.16,
    });
    this.matDarkWood = new THREE.MeshStandardMaterial({
      color: 0x16100f,
      roughness: 0.62,
      metalness: 0.15,
    });
    this.matGold = new THREE.MeshStandardMaterial({
      color: 0xdab26b,
      roughness: 0.24,
      metalness: 0.9,
    });
  }

  _loadWallMat(texturePath) {
    const mat = new THREE.MeshStandardMaterial({
      color: 0x18161d,
      emissive: new THREE.Color(0xfff4ea),
      emissiveIntensity: 0.76,
      roughness: 0.88,
      metalness: 0.05,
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

    // 1. 北墙 (z = -S)：精雕黑大理石壁炉与红黑挂画
    const northWall = new THREE.Mesh(
      new THREE.PlaneGeometry(W, H),
      this._loadWallMat('/textures/north_fireplace_wall.jpg'),
    );
    northWall.position.set(0, H / 2, -S);
    this.group.add(northWall);

    // 2. 西墙 (x = -S)：博物馆级玻璃枪械展示墙与哥特雪窗
    const westWall = new THREE.Mesh(
      new THREE.PlaneGeometry(W, H),
      this._loadWallMat('/textures/west_gun_wall.jpg'),
    );
    westWall.rotation.y = Math.PI / 2;
    westWall.position.set(-S, H / 2, 0);
    this.registerInteractive(westWall, 'GUN_WALL', '枪械展示墙 · 点击触发语音');
    this.group.add(westWall);

    // 3. 东墙 (x = +S)：巴洛克雕花黑皮沙发、威士忌茶几与暖光黑胶书柜
    const eastWall = new THREE.Mesh(
      new THREE.PlaneGeometry(W, H),
      this._loadWallMat('/textures/east_lounge_wall.jpg'),
    );
    eastWall.rotation.y = -Math.PI / 2;
    eastWall.position.set(S, H / 2, 0);
    this.registerInteractive(eastWall, 'EAST_LOUNGE', '黑胶唱片与巴洛克沙发 · 点击自选 BGM');
    this.group.add(eastWall);

    // 4. 南墙 (z = +S)：三连落地哥特雪夜观景窗与酒红丝绒垂帘
    const southWall = new THREE.Mesh(
      new THREE.PlaneGeometry(W, H),
      this._loadWallMat('/textures/south_snow_window.jpg'),
    );
    southWall.rotation.y = Math.PI;
    southWall.position.set(0, H / 2, S);
    this.group.add(southWall);
  }

  _buildMonumentalArchitecture() {
    const S = this.halfSize;
    const H = this.height;

    // 四角巨型古典暗石立柱与暗金柱头
    [
      [-S + 0.35, -S + 0.35],
      [S - 0.35, -S + 0.35],
      [-S + 0.35, S - 0.35],
      [S - 0.35, S - 0.35],
    ].forEach(([cx, cz]) => {
      const col = new THREE.Mesh(new THREE.BoxGeometry(1.15, H, 1.15), this.matDarkStone);
      col.position.set(cx, H / 2, cz);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.45, 1.48), this.matGold);
      cap.position.set(cx, H - 0.4, cz);
      this.group.add(col, cap);
    });

    // 顶层大厅暗金檐口线脚
    const corniceGeo = new THREE.BoxGeometry(S * 2, 0.38, 0.42);
    [
      { x: 0, z: -S + 0.2, ry: 0 },
      { x: 0, z: S - 0.2, ry: 0 },
      { x: -S + 0.2, z: 0, ry: Math.PI / 2 },
      { x: S - 0.2, z: 0, ry: Math.PI / 2 },
    ].forEach((c) => {
      const mesh = new THREE.Mesh(corniceGeo, this.matGold);
      mesh.position.set(c.x, H - 0.24, c.z);
      mesh.rotation.y = c.ry;
      this.group.add(mesh);
    });

    // 15.5m 挑高格栅藻井天花板
    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(S * 2, S * 2),
      new THREE.MeshStandardMaterial({ color: 0x0b0a0f, roughness: 0.9, side: THREE.DoubleSide }),
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = H;
    this.group.add(ceiling);

    for (let i = -1; i <= 1; i += 1) {
      const beamX = new THREE.Mesh(new THREE.BoxGeometry(S * 2, 0.45, 0.55), this.matDarkWood);
      beamX.position.set(0, H - 0.22, i * 8.5);
      const beamZ = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.45, S * 2), this.matDarkWood);
      beamZ.position.set(i * 8.5, H - 0.22, 0);
      this.group.add(beamX, beamZ);
    }

    // 巨型 3.8m 哥特黑金荆棘王冠吊灯（24 支烛火）
    const chandelier = new THREE.Group();
    chandelier.position.set(0, 12.6, 0);

    const ringIron = new THREE.Mesh(
      new THREE.TorusGeometry(3.8, 0.14, 12, 64),
      new THREE.MeshStandardMaterial({ color: 0x14131a, metalness: 0.74, roughness: 0.3 }),
    );
    ringIron.rotation.x = Math.PI / 2;
    const ringGold = new THREE.Mesh(new THREE.TorusGeometry(3.86, 0.04, 8, 64), this.matGold);
    ringGold.rotation.x = Math.PI / 2;
    ringGold.position.y = -0.08;
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.0, 10), this.matGold);
    rod.position.y = 1.5;
    chandelier.add(ringIron, ringGold, rod);

    for (let i = 0; i < 24; i += 1) {
      const a = (i / 24) * Math.PI * 2;
      const x = Math.cos(a) * 3.8;
      const z = Math.sin(a) * 3.8;
      const candle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.045, 0.045, 0.36, 8),
        new THREE.MeshStandardMaterial({ color: 0xf7efe0, roughness: 0.55 }),
      );
      candle.position.set(x, 0.22, z);
      const flame = new THREE.Mesh(
        new THREE.SphereGeometry(0.068, 8, 8),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.55, 0.7) }),
      );
      flame.position.set(x, 0.45, z);
      flame.userData.phase = i * 0.5;
      this.candles.push(flame);
      chandelier.add(candle, flame);
    }
    this.group.add(chandelier);
  }

  _buildNorthFireplaceFX() {
    // 精准对齐 north_fireplace_wall.jpg 中央火塘开口的 3D GLSL 动态火焰与摇曳光影
    const S = this.halfSize;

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
          float taper = mix(0.92, 0.14, pow(y, 0.78));
          float shape = 1.0 - smoothstep(taper * 0.4, taper, abs(x) + (n - 0.5) * 0.52);
          float vMask = smoothstep(0.0, 0.14, y) * (1.0 - smoothstep(0.45, 0.96, y + (n - 0.45) * 0.35));
          float flame = clamp(shape * vMask * uFireScale, 0.0, 1.5);
          if (flame < 0.02) discard;

          vec3 col = mix(vec3(0.85, 0.14, 0.06), vec3(1.5, 0.65, 0.18), smoothstep(0.15, 0.65, flame));
          col = mix(col, vec3(2.3, 1.8, 1.0), smoothstep(0.7, 1.25, flame));
          gl_FragColor = vec4(col * flame, clamp(flame * 0.9, 0.0, 0.92));
        }
      `,
    });

    const flameMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.8), this.fireShaderMat);
    flameMesh.position.set(0, 2.75, -S + 0.25);
    this.group.add(flameMesh);

    this.fireplaceLight = new THREE.PointLight(0xff8c3a, 14, 28, 1.4);
    this.fireplaceLight.position.set(0, 2.9, -S + 1.8);
    this.group.add(this.fireplaceLight);

    const fireHit = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 6.2, 1.2),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    fireHit.position.set(0, 3.1, -S + 0.3);
    this.registerInteractive(fireHit, 'FIREPLACE', '真火壁炉 · 点击切换火势与听语音');
    this.group.add(fireHit);
  }

  _buildReflectiveMarbleFloor() {
    const size = this.halfSize * 2;
    const mirrorFloor = new Reflector(new THREE.PlaneGeometry(size, size), {
      clipBias: 0.003,
      textureWidth: Math.min(1024, Math.floor(window.innerWidth * 0.75)),
      textureHeight: Math.min(1024, Math.floor(window.innerHeight * 0.75)),
      color: 0x725e4f,
    });
    mirrorFloor.rotation.x = -Math.PI / 2;
    mirrorFloor.position.y = 0;
    this.group.add(mirrorFloor);

    // 暗黑大理石镶金边大厅地面釉面
    const glazeCanvas = document.createElement('canvas');
    glazeCanvas.width = 512;
    glazeCanvas.height = 512;
    const gctx = glazeCanvas.getContext('2d');
    const rad = gctx.createRadialGradient(256, 256, 32, 256, 256, 256);
    rad.addColorStop(0, 'rgba(13, 10, 15, 0.34)');
    rad.addColorStop(0.55, 'rgba(11, 9, 14, 0.56)');
    rad.addColorStop(0.92, 'rgba(9, 7, 12, 0.78)');
    rad.addColorStop(1, 'rgba(8, 7, 10, 0.88)');
    gctx.fillStyle = rad;
    gctx.fillRect(0, 0, 512, 512);

    gctx.strokeStyle = 'rgba(218, 178, 107, 0.24)';
    gctx.lineWidth = 2;
    [96, 172, 232].forEach((r) => {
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
    glazeMesh.position.y = 0.008;
    this.group.add(glazeMesh);
  }

  setMood(mode) {
    const isWarm = mode === 'warm';
    this.wallMaterials.forEach((m) => {
      m.emissive.setHex(isWarm ? 0xfff4ea : 0x7c92c4);
      m.emissiveIntensity = isWarm ? 0.76 : 0.42;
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
      const base = this.fireLevel === 1 ? 8 : this.fireLevel === 3 ? 20 : 14;
      const flicker = Math.sin(elapsed * 9.5) * 0.8 + Math.sin(elapsed * 16.3) * 0.45;
      this.fireplaceLight.intensity = base + flicker;
    }

    this.candles.forEach((f) => {
      f.scale.setScalar(0.85 + 0.24 * Math.sin(elapsed * 7.5 + f.userData.phase));
    });
  }
}
