import * as THREE from 'three';

/**
 * FireworkSystem
 *
 * 360° 暖金高空烟花与漫天飘雪系统（复刻参考图冬夜星火与雪景氛围）：
 * - 1,200 颗柔和雪花与暖金光斑环绕整个 360° 客厅空间缓缓飘落
 * - 点击「放烟花」或自动定时在圣诞树四周高空绽放暖金星火烟花
 */
export class FireworkSystem {
  constructor(scene, bokehTexture) {
    this.scene = scene;
    this.bokehTexture = bokehTexture;
    this.bursts = [];
    this.autoTimer = 1.8;

    this._buildSnowSystem();
  }

  _buildSnowSystem() {
    const count = 1200;
    const pos = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    this._snowMeta = [];

    const cSnow = new THREE.Color(0xeef4ff);
    const cGoldFlake = new THREE.Color(0xffe0a3);

    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const rad = 1.2 + Math.random() * 13.5;
      const y = 0.2 + Math.random() * 10.5;
      pos[i * 3] = Math.cos(angle) * rad;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = Math.sin(angle) * rad;

      const isGold = i % 4 === 0;
      const col = isGold ? cGoldFlake : cSnow;
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;

      this._snowMeta.push({
        speedY: 0.35 + Math.random() * 0.55,
        phase: Math.random() * Math.PI * 2,
        swayAmp: 0.15 + Math.random() * 0.25,
      });
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    this.snowPoints = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        map: this.bokehTexture,
        size: 0.14,
        vertexColors: true,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.scene.add(this.snowPoints);
  }

  launchBurst(customOrigin = null) {
    const angle = Math.random() * Math.PI * 2;
    const dist = 4.2 + Math.random() * 3.6;
    const origin =
      customOrigin ??
      new THREE.Vector3(Math.cos(angle) * dist, 4.6 + Math.random() * 2.4, Math.sin(angle) * dist);

    const count = 150;
    const pos = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const vels = [];

    const cGold = new THREE.Color(2.1, 1.45, 0.55);
    const cCream = new THREE.Color(2.4, 2.05, 1.35);
    const cRuby = new THREE.Color(2.0, 0.38, 0.48);

    for (let i = 0; i < count; i += 1) {
      pos[i * 3] = origin.x;
      pos[i * 3 + 1] = origin.y;
      pos[i * 3 + 2] = origin.z;

      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 1.2 + Math.random() * 2.6;
      vels.push(
        new THREE.Vector3(
          Math.sin(phi) * Math.cos(theta) * speed,
          Math.cos(phi) * speed + 0.55,
          Math.sin(phi) * Math.sin(theta) * speed,
        ),
      );

      const pick = Math.random();
      const col = pick < 0.55 ? cGold : pick < 0.85 ? cCream : cRuby;
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      map: this.bokehTexture,
      size: 0.2,
      vertexColors: true,
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const points = new THREE.Points(geo, mat);
    this.scene.add(points);
    this.bursts.push({ points, vels, age: 0, life: 2.3 });
  }

  update(dt, elapsed) {
    // 1. 飘雪更新
    const sPos = this.snowPoints.geometry.attributes.position;
    for (let i = 0; i < sPos.count; i += 1) {
      const m = this._snowMeta[i];
      let y = sPos.getY(i) - m.speedY * dt;
      let x = sPos.getX(i) + Math.sin(elapsed * 0.8 + m.phase) * m.swayAmp * dt;
      if (y < 0.08) {
        y = 10.6;
      }
      sPos.setY(i, y);
      sPos.setX(i, x);
    }
    sPos.needsUpdate = true;

    // 2. 自动节日烟花节奏
    this.autoTimer -= dt;
    if (this.autoTimer <= 0) {
      this.launchBurst();
      this.autoTimer = 4.2 + Math.random() * 2.5;
    }

    // 3. 烟花粒子物理重力衰减
    for (let i = this.bursts.length - 1; i >= 0; i -= 1) {
      const b = this.bursts[i];
      b.age += dt;
      const pAttr = b.points.geometry.attributes.position;
      for (let j = 0; j < b.vels.length; j += 1) {
        b.vels[j].multiplyScalar(Math.exp(-1.1 * dt));
        b.vels[j].y -= 1.05 * dt;
        pAttr.setX(j, pAttr.getX(j) + b.vels[j].x * dt);
        pAttr.setY(j, pAttr.getY(j) + b.vels[j].y * dt);
        pAttr.setZ(j, pAttr.getZ(j) + b.vels[j].z * dt);
      }
      pAttr.needsUpdate = true;

      const t = b.age / b.life;
      b.points.material.opacity = Math.max(0, 1 - t * t);
      if (b.age >= b.life) {
        this.scene.remove(b.points);
        b.points.geometry.dispose();
        b.points.material.dispose();
        this.bursts.splice(i, 1);
      }
    }
  }
}
