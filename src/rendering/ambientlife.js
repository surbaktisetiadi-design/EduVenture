import * as THREE from 'three';

export class AmbientLife {
  constructor(scene) {
    this.scene = scene;
    this.clouds = [];
    this.birds = [];
    this.rabbits = [];
    this.butterflies = [];
    this.time = 0;

    this._buildClouds();
    this._buildBirds();
    this._buildRabbits();
    this._buildButterflies();
  }

  _buildClouds() {
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.95,
      metalness: 0.0,
      transparent: true,
      opacity: 0.92,
    });

    const cloudConfigs = [
      { x: -55, y: 34, z: -45, s: 2.2, speed: 0.85 },
      { x: 10, y: 38, z: -60, s: 2.6, speed: 0.65 },
      { x: 65, y: 33, z: -20, s: 2.0, speed: 0.95 },
      { x: -30, y: 40, z: 25, s: 2.4, speed: 0.75 },
      { x: 45, y: 36, z: 45, s: 2.1, speed: 0.8 },
      { x: -75, y: 35, z: 5, s: 2.3, speed: 0.7 },
      { x: 0, y: 42, z: -10, s: 1.9, speed: 0.9 },
    ];

    for (const c of cloudConfigs) {
      const group = new THREE.Group();
      const puffs = [
        { x: 0, y: 0, z: 0, r: 2.6 },
        { x: 2.1, y: -0.3, z: 0.4, r: 2.0 },
        { x: -2.2, y: -0.35, z: -0.3, r: 2.1 },
        { x: 0.8, y: 0.9, z: -0.5, r: 1.8 },
        { x: -1.0, y: 0.65, z: 0.6, r: 1.7 },
      ];
      for (const p of puffs) {
        const mesh = new THREE.Mesh(new THREE.SphereGeometry(p.r, 12, 10), cloudMat);
        mesh.position.set(p.x, p.y, p.z);
        mesh.scale.y = 0.68;
        group.add(mesh);
      }
      group.position.set(c.x, c.y, c.z);
      group.scale.setScalar(c.s);
      group.userData = { speed: c.speed };
      this.scene.add(group);
      this.clouds.push(group);
    }
  }

  _buildBirds() {
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });
    const wingMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
    const beakMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5 });

    for (let i = 0; i < 6; i++) {
      const bird = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), bodyMat);
      body.scale.set(0.75, 0.7, 1.5);
      bird.add(body);

      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.2, 6), beakMat);
      beak.rotation.x = Math.PI / 2;
      beak.position.set(0, 0.02, 0.36);
      bird.add(beak);

      const wingGeo = new THREE.BoxGeometry(0.65, 0.04, 0.26);
      const leftWing = new THREE.Group();
      const lwMesh = new THREE.Mesh(wingGeo, wingMat);
      lwMesh.position.x = -0.32;
      leftWing.add(lwMesh);

      const rightWing = new THREE.Group();
      const rwMesh = new THREE.Mesh(wingGeo, wingMat);
      rwMesh.position.x = 0.32;
      rightWing.add(rwMesh);

      bird.add(leftWing, rightWing);
      bird.userData = {
        leftWing,
        rightWing,
        orbitRadius: 16 + i * 5.5,
        orbitHeight: 15 + (i % 3) * 4.2,
        angle: (i / 6) * Math.PI * 2,
        speed: 0.32 + (i % 3) * 0.08,
        flapPhase: i * 1.3,
      };
      this.scene.add(bird);
      this.birds.push(bird);
    }
  }

  _buildRabbits() {
    const furColors = [0xf8fafc, 0xd6d3d1, 0xb45309];
    const earInnerMat = new THREE.MeshStandardMaterial({ color: 0xfda4af, roughness: 0.7 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111827 });

    const spots = [
      { cx: -14, cz: 5, r: 4.5 },
      { cx: 14, cz: 4, r: 4.2 },
      { cx: -10, cz: -14, r: 4.0 },
      { cx: 11, cz: -10, r: 3.8 },
    ];

    spots.forEach((s, idx) => {
      const furMat = new THREE.MeshStandardMaterial({
        color: furColors[idx % furColors.length],
        roughness: 0.85,
      });
      const rabbit = new THREE.Group();

      const body = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), furMat);
      body.scale.set(0.85, 0.8, 1.25);
      body.position.y = 0.22;
      body.castShadow = true;

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 10), furMat);
      head.position.set(0, 0.36, 0.26);
      head.castShadow = true;

      const tail = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), furMat);
      tail.position.set(0, 0.22, -0.32);

      for (const ex of [-0.07, 0.07]) {
        const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.26, 8), furMat);
        ear.position.set(ex, 0.56, 0.22);
        ear.rotation.x = -0.2;
        const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.18, 6), earInnerMat);
        inner.position.set(ex, 0.56, 0.24);
        inner.rotation.x = -0.2;
        rabbit.add(ear, inner);
      }

      for (const ex of [-0.09, 0.09]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), eyeMat);
        eye.position.set(ex, 0.39, 0.39);
        rabbit.add(eye);
      }

      rabbit.add(body, head, tail);
      rabbit.position.set(s.cx, 0, s.cz);
      rabbit.userData = {
        cx: s.cx,
        cz: s.cz,
        radius: s.r,
        angle: idx * 1.6,
        hopPhase: idx * 2.0,
        speed: 0.45 + idx * 0.06,
      };
      this.scene.add(rabbit);
      this.rabbits.push(rabbit);
    });
  }

  _buildButterflies() {
    const colors = [0xfacc15, 0x38bdf8, 0xf472b6, 0xfb923c];
    const centers = [
      { x: -16, z: 14 },
      { x: -20, z: 16 },
      { x: 5, z: -5 },
      { x: -6, z: 6 },
      { x: 18, z: 12 },
    ];

    centers.forEach((c, idx) => {
      const bf = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({
        color: colors[idx % colors.length],
        side: THREE.DoubleSide,
      });
      const wingGeo = new THREE.CircleGeometry(0.14, 8);

      const lw = new THREE.Mesh(wingGeo, mat);
      lw.position.x = -0.1;
      const rw = new THREE.Mesh(wingGeo, mat);
      rw.position.x = 0.1;

      bf.add(lw, rw);
      bf.userData = {
        cx: c.x,
        cz: c.z,
        lw,
        rw,
        phase: idx * 1.4,
      };
      this.scene.add(bf);
      this.butterflies.push(bf);
    });
  }

  update(dt) {
    this.time += dt;

    for (const c of this.clouds) {
      c.position.x += c.userData.speed * dt;
      if (c.position.x > 110) {
        c.position.x = -110;
      }
    }

    for (const b of this.birds) {
      const u = b.userData;
      u.angle += u.speed * dt;
      const nx = Math.cos(u.angle) * u.orbitRadius;
      const nz = Math.sin(u.angle) * u.orbitRadius;
      b.position.set(nx, u.orbitHeight + Math.sin(this.time * 1.5 + u.flapPhase) * 0.6, nz);
      b.rotation.y = -u.angle;

      const flap = Math.sin(this.time * 10 + u.flapPhase) * 0.65;
      u.leftWing.rotation.z = flap;
      u.rightWing.rotation.z = -flap;
    }

    for (const r of this.rabbits) {
      const u = r.userData;
      u.angle += u.speed * dt;
      u.hopPhase += dt * 5.2;
      const hop = Math.max(0, Math.sin(u.hopPhase)) * 0.42;

      const nx = u.cx + Math.cos(u.angle) * u.radius;
      const nz = u.cz + Math.sin(u.angle) * u.radius;
      r.position.set(nx, hop, nz);
      r.rotation.y = -u.angle;
    }

    for (const bf of this.butterflies) {
      const u = bf.userData;
      const t = this.time * 1.4 + u.phase;
      bf.position.set(
        u.cx + Math.sin(t) * 2.2,
        1.2 + Math.sin(t * 2.5) * 0.45,
        u.cz + Math.cos(t * 0.85) * 2.2
      );
      bf.rotation.y = t;
      const flap = Math.sin(this.time * 18 + u.phase) * 0.9;
      u.lw.rotation.y = flap;
      u.rw.rotation.y = -flap;
    }
  }
}
