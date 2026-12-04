import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/**
 * GiftShowcase3D
 *
 * 极简高奢珠宝级实时 3D 展示台（无廉价 AI 贴图，无多余乌鸦造型）：
 * 1. ruby_pendant: 鸽血红宝石切面吊坠（高折射祖母绿/垫形切割红宝石 + 18K 香槟金四爪镶座 + 微光光环）
 * 2. ruby_ring: 暗金黑曜石红宝石戒（拉丝香槟金戒托 + 黑曜石内镶 + 方切鸽血红主石）
 * 3. crystal_decanter: 暗夜巴卡拉风水晶醒酒樽（高透切面水晶瓶身 + 琥珀威士忌酒液 + 金边瓶颈）
 * 支持鼠标/触控 360° 自由拖拽赏鉴，关闭弹窗时自动停止渲染循环。
 */
export class GiftShowcase3D {
  constructor(canvas) {
    this.canvas = canvas;
    this.isRunning = false;
    this.rafId = null;
    this.isDragging = false;
    this.lastX = 0;
    this.lastY = 0;
    this.targetRotY = 0.4;
    this.targetRotX = 0.14;

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(34, 4 / 3, 0.1, 30);
    this.camera.position.set(0, 0.45, 4.1);
    this.camera.lookAt(0, 0.05, 0);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.48;

    // 珠宝摄影棚三点戏剧光效（低环境反光 + 强轮廓高光，呈现深邃鸽血红宝石光泽）
    this.scene.add(new THREE.AmbientLight(0x201018, 0.45));
    const keyLight = new THREE.DirectionalLight(0xffe8c4, 2.2);
    keyLight.position.set(2.8, 4.2, 4.2);
    const rimCrimson = new THREE.PointLight(0xff1438, 4.8, 12);
    rimCrimson.position.set(-2.4, 1.2, 1.8);
    const rimGold = new THREE.PointLight(0xffbe66, 2.8, 12);
    rimGold.position.set(2.4, -0.4, 2.2);
    this.scene.add(keyLight, rimCrimson, rimGold);

    // 黑色丝绒暗金镶边展示底座
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(1.18, 1.32, 0.22, 48),
      new THREE.MeshStandardMaterial({ color: 0x100d12, roughness: 0.72, metalness: 0.15 }),
    );
    plinth.position.y = -1.18;
    const plinthRim = new THREE.Mesh(
      new THREE.TorusGeometry(1.18, 0.018, 10, 48),
      new THREE.MeshStandardMaterial({ color: 0xdab26b, metalness: 0.94, roughness: 0.18 }),
    );
    plinthRim.rotation.x = Math.PI / 2;
    plinthRim.position.y = -1.07;
    this.scene.add(plinth, plinthRim);

    this.displayRoot = new THREE.Group();
    this.scene.add(this.displayRoot);

    this.gifts = {
      ruby_pendant: this._buildRubyPendant(),
      ruby_ring: this._buildRubyRing(),
      crystal_decanter: this._buildCrystalDecanter(),
    };
    Object.values(this.gifts).forEach((g) => {
      g.visible = false;
      this.displayRoot.add(g);
    });

    this._bindControls();
  }

  _rubyMaterial() {
    return new THREE.MeshPhysicalMaterial({
      color: 0x940318,
      emissive: 0x3b0009,
      emissiveIntensity: 0.45,
      roughness: 0.06,
      metalness: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      flatShading: true,
      ior: 1.77,
      reflectivity: 1.0,
    });
  }

  _champagneGoldMaterial() {
    return new THREE.MeshStandardMaterial({
      color: 0xebd092,
      metalness: 0.95,
      roughness: 0.16,
    });
  }

  _buildFacetedGemMesh(radius, depth, rubyMat) {
    // 真实珠宝八角祖母绿/垫形多面切割（冠部 + 腰棱 + 亭部尖底）
    const gem = new THREE.Group();
    const tableCrown = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.62, radius, depth * 0.36, 8),
      rubyMat,
    );
    tableCrown.position.y = depth * 0.18;

    const pavilion = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius * 0.04, depth * 0.68, 8),
      rubyMat,
    );
    pavilion.position.y = -depth * 0.34;

    gem.add(tableCrown, pavilion);
    gem.rotation.x = Math.PI / 2;
    return gem;
  }

  _buildRubyPendant() {
    const group = new THREE.Group();
    const goldMat = this._champagneGoldMaterial();
    const rubyMat = this._rubyMaterial();

    // 八角切面鸽血红宝石主石
    const gemStone = this._buildFacetedGemMesh(0.56, 0.56, rubyMat);
    gemStone.scale.set(0.9, 1.15, 1.0);

    // 纤细香槟金环抱外框与四爪镶座
    const frameRing = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.032, 14, 48), goldMat);
    frameRing.scale.set(0.9, 1.18, 1.0);

    [
      [-0.36, 0.46],
      [0.36, 0.46],
      [-0.36, -0.46],
      [0.36, -0.46],
    ].forEach(([px, py]) => {
      const prong = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.032, 0.24, 10), goldMat);
      prong.position.set(px, py, 0);
      prong.rotation.z = px > 0 ? -0.45 : 0.45;
      prong.rotation.x = Math.PI / 2;
      group.add(prong);
    });

    // 极简水滴金扣环与细链节
    const bail = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.024, 10, 28), goldMat);
    bail.position.y = 0.84;
    const topRing = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.016, 10, 24), goldMat);
    topRing.position.y = 1.0;
    topRing.rotation.y = Math.PI / 2;

    group.add(gemStone, frameRing, bail, topRing);
    group.scale.setScalar(0.86);
    group.position.y = -0.08;
    return group;
  }

  _buildRubyRing() {
    const group = new THREE.Group();
    const goldMat = this._champagneGoldMaterial();
    const rubyMat = this._rubyMaterial();

    // 磨砂黑曜石外镶 + 香槟金双边戒圈
    const bandOuter = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.11, 20, 48), goldMat);
    const bandInlay = new THREE.Mesh(
      new THREE.TorusGeometry(0.7, 0.065, 14, 48),
      new THREE.MeshStandardMaterial({ color: 0x15141a, metalness: 0.72, roughness: 0.26 }),
    );

    // 方形垫形切割红宝石主石
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.22, 0.48), goldMat);
    bezel.position.y = 0.78;

    const mainRuby = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), rubyMat);
    mainRuby.scale.set(1.05, 0.78, 1.05);
    mainRuby.rotation.y = Math.PI / 4;
    mainRuby.position.y = 0.92;

    group.add(bandOuter, bandInlay, bezel, mainRuby);
    group.rotation.x = 0.35;
    group.position.y = -0.15;
    return group;
  }

  _buildCrystalDecanter() {
    const group = new THREE.Group();
    const goldMat = this._champagneGoldMaterial();

    const crystalMat = new THREE.MeshPhysicalMaterial({
      color: 0xf4f8ff,
      roughness: 0.04,
      metalness: 0.05,
      transmission: 0.88,
      thickness: 0.6,
      ior: 1.54,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.92,
    });

    // 棱角分明的水晶酒瓶外廓
    const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.62, 1.15, 8), crystalMat);
    bottle.position.y = -0.25;

    // 瓶内琥珀威士忌酒液
    const whiskey = new THREE.Mesh(
      new THREE.CylinderGeometry(0.49, 0.54, 0.74, 8),
      new THREE.MeshPhysicalMaterial({
        color: 0xd96b14,
        emissive: 0x5c2102,
        emissiveIntensity: 0.6,
        roughness: 0.08,
        clearcoat: 1.0,
      }),
    );
    whiskey.position.y = -0.42;

    // 瓶颈与鎏金颈环
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 0.42, 16), crystalMat);
    neck.position.y = 0.52;
    const goldNeck = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.025, 10, 28), goldMat);
    goldNeck.rotation.x = Math.PI / 2;
    goldNeck.position.y = 0.42;

    // 宝石切面水晶瓶塞
    const stopper = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), crystalMat);
    stopper.position.y = 0.9;

    group.add(bottle, whiskey, neck, goldNeck, stopper);
    group.position.y = 0.05;
    return group;
  }

  _bindControls() {
    this.canvas.addEventListener('pointerdown', (e) => {
      this.isDragging = true;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
    });

    window.addEventListener('pointermove', (e) => {
      if (!this.isDragging || !this.isRunning) return;
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.targetRotY += dx * 0.012;
      this.targetRotX = Math.max(-0.5, Math.min(0.6, this.targetRotX + dy * 0.008));
    });

    window.addEventListener('pointerup', () => {
      this.isDragging = false;
    });
  }

  _resizeIfNeeded() {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(320, Math.floor(rect.width || 464));
    const h = Math.max(240, Math.floor(rect.height || 348));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
  }

  showGift(giftId) {
    Object.entries(this.gifts).forEach(([id, obj]) => {
      obj.visible = id === giftId;
    });
    this.targetRotY = 0.35;
    this.targetRotX = 0.14;
    this.start();
  }

  start() {
    if (this.isRunning) return;
    this.isRunning = true;
    const renderLoop = () => {
      if (!this.isRunning) return;
      this.rafId = requestAnimationFrame(renderLoop);
      this._resizeIfNeeded();

      if (!this.isDragging) {
        this.targetRotY += 0.008;
      }
      this.displayRoot.rotation.y += (this.targetRotY - this.displayRoot.rotation.y) * 0.1;
      this.displayRoot.rotation.x += (this.targetRotX - this.displayRoot.rotation.x) * 0.1;
      this.renderer.render(this.scene, this.camera);
    };
    renderLoop();
  }

  stop() {
    this.isRunning = false;
    this.isDragging = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }
}
