import * as THREE from 'three';
import { TextureFactory } from '../TextureFactory.js';

export class ParkPropsBuilder {
  constructor(config) {
    this.config = config;
    this.solarPlanets = [];
    this.obsPlanets = [];
    this.koiFish = [];
    this.lampGlowMat = null;
    this.elapsed = 0;
  }

  buildAll() {
    const group = new THREE.Group();
    const colliders = [];
    const walkableFloors = [];
    const interactionZones = [];
    const cameraObstacles = [];

    const woodMat = new THREE.MeshStandardMaterial({
      map: TextureFactory.createWoodTexture(2, 2),
      roughness: 0.62,
    });
    const roofMat = new THREE.MeshStandardMaterial({
      map: TextureFactory.createRoofTileTexture(5, 3),
      roughness: 0.68,
    });
    const andesiteMat = new THREE.MeshStandardMaterial({
      map: TextureFactory.createAndesiteTexture(2, 2),
      roughness: 0.88,
    });
    const metalMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.72,
      roughness: 0.3,
    });
    const stuccoMat = new THREE.MeshStandardMaterial({
      map: TextureFactory.createStuccoTexture(3),
      roughness: 0.8,
    });
    this.lampGlowMat = new THREE.MeshStandardMaterial({
      color: 0xfef9c3,
      emissive: 0xfde047,
      emissiveIntensity: 1.5,
    });
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: 0x0284c7,
      roughness: 0.12,
      transmission: 0.5,
      transparent: true,
      opacity: 0.85,
    });

    // 1. GAZEBO / PENDOPO BELAJAR (Bisa Dinaiki)
    const gz = this.config.buildings.gazebo.position;
    const gazebo = new THREE.Group();
    gazebo.position.set(gz.x, 0, gz.z);

    const deck = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.45, 6.2), woodMat);
    deck.position.y = 0.225;
    deck.castShadow = true;
    deck.receiveShadow = true;
    gazebo.add(deck);

    for (const px of [-2.6, 2.6]) {
      for (const pz of [-2.6, 2.6]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 3.2, 12), woodMat);
        post.position.set(px, 2.05, pz);
        post.castShadow = true;
        gazebo.add(post);
        colliders.push({
          type: 'cylinder',
          x: gz.x + px,
          z: gz.z + pz,
          radius: 0.22,
          minY: 0.45,
          maxY: 3.6,
        });
      }
    }

    const gzRoof = new THREE.Mesh(new THREE.ConeGeometry(5.3, 2.2, 4), roofMat);
    gzRoof.position.y = 4.7;
    gzRoof.rotation.y = Math.PI / 4;
    gzRoof.castShadow = true;
    gazebo.add(gzRoof);
    cameraObstacles.push(gzRoof);

    const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.12, 20), woodMat);
    tableTop.position.y = 1.05;
    tableTop.castShadow = true;
    const tableLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 0.6, 12), woodMat);
    tableLeg.position.y = 0.72;
    gazebo.add(tableTop, tableLeg);

    walkableFloors.push({
      minX: gz.x - 3.1,
      maxX: gz.x + 3.1,
      minZ: gz.z - 3.1,
      maxZ: gz.z + 3.1,
      topY: 0.45,
    });
    walkableFloors.push({
      type: 'cylinder',
      x: gz.x,
      z: gz.z,
      radius: 0.95,
      topY: 1.11,
    });
    colliders.push({
      type: 'cylinder',
      x: gz.x,
      z: gz.z,
      radius: 0.88,
      minY: 0.45,
      maxY: 1.05,
    });
    group.add(gazebo);

    // 2. GAPURA SELAMAT DATANG SAJA (TANPA PAGAR KELILING)
    const gt = this.config.buildings.gate.position;
    const gate = new THREE.Group();
    gate.position.set(gt.x, 0, gt.z);

    for (const sx of [-4.6, 4.6]) {
      const stonePillar = new THREE.Mesh(new THREE.BoxGeometry(1.2, 4.8, 1.2), andesiteMat);
      stonePillar.position.set(sx, 2.4, 0);
      stonePillar.castShadow = true;
      stonePillar.receiveShadow = true;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(1.05, 0.75, 4), roofMat);
      cap.position.set(sx, 5.15, 0);
      cap.rotation.y = Math.PI / 4;
      gate.add(stonePillar, cap);
      cameraObstacles.push(stonePillar);

      colliders.push({
        minX: gt.x + sx - 0.6,
        maxX: gt.x + sx + 0.6,
        minY: 0,
        maxY: 5.0,
        minZ: gt.z - 0.6,
        maxZ: gt.z + 0.6,
      });
    }

    const bannerTex = TextureFactory.createSignTexture(
      'SELAMAT DATANG DI EDUVENTURE',
      ['Taman Belajar 3D & Gedung Pilar Mapel'],
      '#0f172a',
      '#f8fafc',
      '#f59e0b'
    );
    const bannerMat = new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.45 });
    const archBeam = new THREE.Mesh(new THREE.BoxGeometry(10.6, 1.75, 0.48), bannerMat);
    archBeam.position.set(0, 4.6, 0);
    archBeam.castShadow = true;
    gate.add(archBeam);
    group.add(gate);

    // 3. GEDUNG OBSERVATORIUM TATA SURYA (Baru di Barat Daya)
    const obsCfg = this.config.buildings.observatory;
    if (obsCfg) {
      const ob = obsCfg.position;
      const obsGroup = new THREE.Group();
      obsGroup.position.set(ob.x, 0, ob.z);

      const obsFloor = new THREE.Mesh(new THREE.CylinderGeometry(7.6, 8.0, 0.35, 32), andesiteMat);
      obsFloor.position.y = 0.175;
      obsFloor.receiveShadow = true;
      obsGroup.add(obsFloor);

      // Dinding melingkar dengan celah pintu masuk di sisi timur (+X)
      const wallSegs = 20;
      const wallR = 6.8;
      for (let i = 0; i < wallSegs; i++) {
        const ang = (i / wallSegs) * Math.PI * 2;
        // Sisakan bukaan pintu menghadap ke timur (sudut dekat 0)
        if (Math.abs(Math.sin(ang)) < 0.32 && Math.cos(ang) > 0.7) continue;

        const wx = Math.cos(ang) * wallR;
        const wz = Math.sin(ang) * wallR;
        const wallBlock = new THREE.Mesh(new THREE.BoxGeometry(0.65, 4.2, 2.3), stuccoMat);
        wallBlock.position.set(wx, 2.3, wz);
        wallBlock.rotation.y = -ang;
        wallBlock.castShadow = true;
        wallBlock.receiveShadow = true;
        obsGroup.add(wallBlock);
        cameraObstacles.push(wallBlock);

        colliders.push({
          type: 'cylinder',
          x: ob.x + wx,
          z: ob.z + wz,
          radius: 0.85,
          minY: 0,
          maxY: 4.5,
        });
      }

      // Kubah Observatorium Biru Transparan
      const domeMat = new THREE.MeshPhysicalMaterial({
        color: 0x1d4ed8,
        emissive: 0x1e3a8a,
        emissiveIntensity: 0.35,
        roughness: 0.2,
        transparent: true,
        opacity: 0.65,
      });
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(6.9, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.5),
        domeMat
      );
      dome.position.y = 4.35;
      obsGroup.add(dome);

      // Papan Nama Observatorium di atas pintu masuk (+X)
      const obsSignTex = TextureFactory.createSignTexture(
        'OBSERVATORIUM TATA SURYA',
        ['Diorama Planet & Kuis Astronomi'],
        '#1e1b4b',
        '#e0e7ff',
        '#38bdf8'
      );
      const obsSign = new THREE.Mesh(
        new THREE.BoxGeometry(0.25, 1.0, 4.4),
        new THREE.MeshStandardMaterial({ map: obsSignTex })
      );
      obsSign.position.set(7.1, 4.1, 0);
      obsGroup.add(obsSign);

      // Diorama Tata Surya Raksasa di tengah ruangan observatorium
      const centerSun = new THREE.Mesh(
        new THREE.SphereGeometry(0.95, 24, 24),
        new THREE.MeshStandardMaterial({
          color: 0xfacc15,
          emissive: 0xf97316,
          emissiveIntensity: 1.4,
        })
      );
      centerSun.position.y = 2.5;
      obsGroup.add(centerSun);

      const obsOrbits = [
        { r: 0.16, dist: 1.7, color: 0x94a3b8, speed: 1.5 },
        { r: 0.24, dist: 2.4, color: 0xfbbf24, speed: 1.15 },
        { r: 0.26, dist: 3.1, color: 0x38bdf8, speed: 0.9 },
        { r: 0.21, dist: 3.8, color: 0xef4444, speed: 0.72 },
        { r: 0.45, dist: 4.7, color: 0xf59e0b, speed: 0.48 },
        { r: 0.38, dist: 5.6, color: 0xfde047, speed: 0.35 },
      ];
      obsOrbits.forEach((p, idx) => {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(p.dist, 0.025, 8, 48),
          new THREE.MeshBasicMaterial({ color: 0x60a5fa })
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 2.5;
        obsGroup.add(ring);

        const planetMesh = new THREE.Mesh(
          new THREE.SphereGeometry(p.r, 16, 16),
          new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.35 })
        );
        planetMesh.position.y = 2.5;
        obsGroup.add(planetMesh);
        this.obsPlanets.push({
          mesh: planetMesh,
          dist: p.dist,
          speed: p.speed,
          angle: idx * 1.1,
        });
      });

      walkableFloors.push({
        type: 'cylinder',
        x: ob.x,
        z: ob.z,
        radius: 7.5,
        topY: 0.35,
      });
      colliders.push({
        type: 'cylinder',
        x: ob.x,
        z: ob.z,
        radius: 1.1,
        minY: 0,
        maxY: 3.5,
      });

      interactionZones.push({
        type: 'quiz',
        topic: obsCfg.quizTopic,
        x: ob.x + 2.4,
        z: ob.z,
        radius: 2.6,
        label: 'Diorama Tata Surya (Kuis Astronomi)',
      });

      group.add(obsGroup);
    }

    // 4. AMFITEATER MINI BATU ALAM (Sisi Barat)
    const am = this.config.buildings.amphitheater.position;
    const amphi = new THREE.Group();
    amphi.position.set(am.x, 0, am.z);

    const stage = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.4, 0.35, 28), andesiteMat);
    stage.position.y = 0.175;
    stage.receiveShadow = true;
    amphi.add(stage);

    walkableFloors.push({
      type: 'cylinder',
      x: am.x,
      z: am.z,
      radius: 3.3,
      topY: 0.35,
    });

    for (let tier = 0; tier < 3; tier++) {
      const rInner = 4.2 + tier * 1.15;
      const h = 0.45 + tier * 0.42;
      const seatCount = 7 + tier * 2;
      for (let s = 0; s < seatCount; s++) {
        const ang = -Math.PI * 0.45 + (s / (seatCount - 1)) * Math.PI * 0.9 - Math.PI / 2;
        const bx = Math.cos(ang) * rInner;
        const bz = Math.sin(ang) * rInner;
        const block = new THREE.Mesh(new THREE.BoxGeometry(1.3, h, 0.85), andesiteMat);
        block.position.set(bx, h / 2, bz);
        block.rotation.y = -ang + Math.PI / 2;
        block.castShadow = true;
        block.receiveShadow = true;
        amphi.add(block);

        walkableFloors.push({
          type: 'cylinder',
          x: am.x + bx,
          z: am.z + bz,
          radius: 0.65,
          topY: h,
        });
      }
    }
    group.add(amphi);

    // 5. KOLAM IKAN KOI & JEMBATAN KAYU LENGKUNG BERTANGGA (Dipindah ke Area Tenggara yang Luas)
    const pd = this.config.buildings.pond.position;
    const pondGroup = new THREE.Group();
    pondGroup.position.set(pd.x, 0, pd.z);

    const pondFloor = new THREE.Mesh(
      new THREE.CylinderGeometry(5.2, 5.2, 0.08, 36),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 })
    );
    pondFloor.position.y = 0.04;
    pondFloor.receiveShadow = true;

    const pondRim = new THREE.Mesh(new THREE.TorusGeometry(5.3, 0.36, 12, 40), andesiteMat);
    pondRim.rotation.x = Math.PI / 2;
    pondRim.position.y = 0.24;
    pondRim.receiveShadow = true;

    const pondWater = new THREE.Mesh(new THREE.CylinderGeometry(5.18, 5.18, 0.18, 36), waterMat);
    pondWater.position.y = 0.22;

    pondGroup.add(pondFloor, pondRim, pondWater);

    const bridgeLength = 12.2;
    const bridgeWidth = 2.4;
    const archMaxHeight = 1.55;
    const stepSegments = 20;
    const segLen = bridgeLength / stepSegments;

    for (let i = 0; i < stepSegments; i++) {
      const t = (i + 0.5) / stepSegments;
      const zLocal = -bridgeLength / 2 + t * bridgeLength;
      const archY = 0.14 + Math.sin(t * Math.PI) * archMaxHeight;

      const plank = new THREE.Mesh(
        new THREE.BoxGeometry(bridgeWidth, 0.18, segLen + 0.05),
        woodMat
      );
      plank.position.set(0, archY, zLocal);
      plank.castShadow = true;
      plank.receiveShadow = true;
      pondGroup.add(plank);

      walkableFloors.push({
        minX: pd.x - bridgeWidth / 2 + 0.1,
        maxX: pd.x + bridgeWidth / 2 - 0.1,
        minZ: pd.z + zLocal - segLen * 0.58,
        maxZ: pd.z + zLocal + segLen * 0.58,
        topY: archY + 0.09,
      });

      if (i % 2 === 0 || i === stepSegments - 1) {
        for (const rx of [-bridgeWidth / 2 + 0.12, bridgeWidth / 2 - 0.12]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.78, 8), woodMat);
          post.position.set(rx, archY + 0.44, zLocal);
          post.castShadow = true;
          pondGroup.add(post);
        }
      }

      if (i < stepSegments - 1) {
        const tNext = (i + 1.5) / stepSegments;
        const zNext = -bridgeLength / 2 + tNext * bridgeLength;
        const yNext = 0.14 + Math.sin(tNext * Math.PI) * archMaxHeight;
        const dz = zNext - zLocal;
        const dy = yNext - archY;
        const railLen = Math.hypot(dz, dy) + 0.04;
        const slopeAngle = Math.atan2(dy, dz);

        for (const rx of [-bridgeWidth / 2 + 0.12, bridgeWidth / 2 - 0.12]) {
          const railSeg = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, railLen), woodMat);
          railSeg.position.set(rx, (archY + yNext) / 2 + 0.82, (zLocal + zNext) / 2);
          railSeg.rotation.x = -slopeAngle;
          railSeg.castShadow = true;
          pondGroup.add(railSeg);
        }
      }
    }

    const koiColors = [0xf97316, 0xef4444, 0xfacc15, 0xfb923c, 0xffffff, 0xea580c];
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });
    const eyeFishMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });

    for (let f = 0; f < 8; f++) {
      const fishGroup = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({
        color: koiColors[f % koiColors.length],
        roughness: 0.28,
      });

      const body = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 12), bodyMat);
      body.scale.set(0.75, 0.85, 2.1);
      fishGroup.add(body);

      const spot = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), whiteMat);
      spot.scale.set(0.8, 0.8, 1.1);
      spot.position.set(0, 0.03, 0.05);
      fishGroup.add(spot);

      for (const ex of [-0.08, 0.08]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 6), eyeFishMat);
        eye.position.set(ex, 0.03, 0.21);
        fishGroup.add(eye);
      }

      const dorsalFin = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.11, 0.2), bodyMat);
      dorsalFin.position.set(0, 0.12, -0.02);
      dorsalFin.rotation.x = -0.35;
      fishGroup.add(dorsalFin);

      for (const sx of [-0.14, 0.14]) {
        const sideFin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.02, 0.1), bodyMat);
        sideFin.position.set(sx, -0.03, 0.08);
        sideFin.rotation.z = sx > 0 ? -0.35 : 0.35;
        fishGroup.add(sideFin);
      }

      const tailPivot = new THREE.Group();
      tailPivot.position.set(0, 0, -0.26);
      const tailFin = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.24, 4), bodyMat);
      tailFin.rotation.x = -Math.PI / 2;
      tailFin.scale.set(0.25, 1, 1.2);
      tailFin.position.z = -0.1;
      tailPivot.add(tailFin);
      fishGroup.add(tailPivot);

      fishGroup.position.y = 0.17;
      pondGroup.add(fishGroup);

      this.koiFish.push({
        mesh: fishGroup,
        tail: tailPivot,
        angle: (f / 8) * Math.PI * 2,
        radius: 1.7 + (f % 4) * 0.72,
        speed: 0.55 + (f % 3) * 0.16,
        dir: f % 2 === 0 ? 1 : -1,
      });
    }

    group.add(pondGroup);

    // 6. MONUMEN TATA SURYA MINI (Sisi Tenggara)
    const sm = this.config.buildings.solarMonument.position;
    const solarGroup = new THREE.Group();
    solarGroup.position.set(sm.x, 0, sm.z);

    const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 1.1, 20), andesiteMat);
    ped.position.y = 0.55;
    ped.castShadow = true;

    const sunSphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 20, 20),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 1.2 })
    );
    sunSphere.position.y = 1.85;
    solarGroup.add(ped, sunSphere);

    const planetsCfg = [
      { r: 0.14, dist: 1.1, color: 0x38bdf8, speed: 1.4 },
      { r: 0.18, dist: 1.65, color: 0xef4444, speed: 1.0 },
      { r: 0.26, dist: 2.3, color: 0xfbbf24, speed: 0.65 },
    ];
    planetsCfg.forEach((p, idx) => {
      const orbitRing = new THREE.Mesh(
        new THREE.TorusGeometry(p.dist, 0.02, 8, 36),
        new THREE.MeshBasicMaterial({ color: 0x94a3b8 })
      );
      orbitRing.rotation.x = Math.PI / 2;
      orbitRing.position.y = 1.85;
      solarGroup.add(orbitRing);

      const planet = new THREE.Mesh(
        new THREE.SphereGeometry(p.r, 14, 14),
        new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.4 })
      );
      planet.position.y = 1.85;
      solarGroup.add(planet);
      this.solarPlanets.push({ mesh: planet, dist: p.dist, speed: p.speed, angle: idx * 2.1 });
    });

    colliders.push({ type: 'cylinder', x: sm.x, z: sm.z, radius: 1.3, minY: 0, maxY: 2.5 });
    group.add(solarGroup);

    // 7. POS / KIOS INFORMASI EDUKASI (Sisi Timur)
    const ks = this.config.buildings.kiosk.position;
    const kiosk = new THREE.Group();
    kiosk.position.set(ks.x, 0, ks.z);

    const kBase = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.3, 4.2), andesiteMat);
    kBase.position.y = 0.15;
    const kBody = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.7, 3.6), stuccoMat);
    kBody.position.y = 1.65;
    kBody.castShadow = true;
    kBody.receiveShadow = true;
    const kCounter = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.18, 0.7), woodMat);
    kCounter.position.set(0, 1.25, 2.0);
    const kRoof = new THREE.Mesh(new THREE.ConeGeometry(4.2, 1.6, 4), roofMat);
    kRoof.position.y = 3.8;
    kRoof.rotation.y = Math.PI / 4;
    kRoof.castShadow = true;
    const kSignTex = TextureFactory.createSignTexture('POS INFORMASI', ['Peta & Bantuan EduVenture'], '#1e3a8a');
    const kSign = new THREE.Mesh(
      new THREE.BoxGeometry(3.0, 0.75, 0.12),
      new THREE.MeshStandardMaterial({ map: kSignTex })
    );
    kSign.position.set(0, 2.65, 1.88);
    kiosk.add(kBase, kBody, kCounter, kRoof, kSign);
    cameraObstacles.push(kBody, kRoof);
    group.add(kiosk);

    colliders.push({
      minX: ks.x - 2.6,
      maxX: ks.x + 2.6,
      minY: 0,
      maxY: 4.5,
      minZ: ks.z - 2.1,
      maxZ: ks.z + 2.2,
    });
    interactionZones.push({
      type: 'info',
      x: ks.x,
      z: ks.z + 3.4,
      radius: 3.4,
      label: 'Pos Informasi EduVenture',
      title: 'ℹ️ Peta Kawasan EduVenture 3D',
      body:
        'Panduan Lokasi Gedung:\n' +
        '• Utara Tengah: Gedung 16 Pilar Pengetahuan (Buka Web Mata Pelajaran)\n' +
        '• Barat Laut: Rumah Tropis (Kuis Matematika)\n' +
        '• Timur Laut: Museum EduVenture (Interior 2 Lantai & Kuis Sains)\n' +
        '• Barat Daya: Observatorium Tata Surya (Diorama Planet & Kuis Astronomi)\n' +
        '• Barat: Amfiteater Batu & Gazebo Belajar\n' +
        '• Tenggara: Kolam Ikan Koi & Jembatan Lengkung',
    });

    // 8. PAPAN PENGUMUMAN INTERAKTIF
    const nb = this.config.buildings.noticeBoard.position;
    const boardGroup = new THREE.Group();
    boardGroup.position.set(nb.x, 0, nb.z);

    for (const px of [-1.25, 1.25]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 2.8, 10), woodMat);
      post.position.set(px, 1.4, 0);
      post.castShadow = true;
      boardGroup.add(post);
    }
    const boardTex = TextureFactory.createSignTexture(
      'PAPAN PENGUMUMAN',
      ['1. Gedung 16 Pilar Mapel di Utara', '2. Observatorium di Barat Daya'],
      '#292524',
      '#fef3c7'
    );
    const boardFace = new THREE.Mesh(
      new THREE.BoxGeometry(2.5, 1.45, 0.14),
      new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.65 })
    );
    boardFace.position.set(0, 1.9, 0);
    boardFace.castShadow = true;
    const boardRoof = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.16, 0.9), roofMat);
    boardRoof.position.set(0, 2.75, 0);
    boardRoof.rotation.x = 0.2;
    boardRoof.castShadow = true;
    boardGroup.add(boardFace, boardRoof);
    group.add(boardGroup);

    colliders.push({
      minX: nb.x - 1.35,
      maxX: nb.x + 1.35,
      minY: 0,
      maxY: 2.8,
      minZ: nb.z - 0.35,
      maxZ: nb.z + 0.35,
    });
    interactionZones.push({
      type: 'info',
      x: nb.x,
      z: nb.z + 1.4,
      radius: 3.2,
      label: 'Papan Pengumuman',
      title: '📋 Papan Pengumuman EduVenture',
      body:
        'Selamat datang di Kawasan EduVenture 3D!\n\n' +
        '• Selesaikan daftar Misi Eksplorasi di pojok layar untuk mendapatkan bonus poin!\n' +
        '• Kunjungi Gedung 16 Pilar Pengetahuan, Observatorium Tata Surya, Rumah Matematika, dan Lantai 2 Museum.',
    });

    // 9. BANGKU TAMAN REALISTIS
    const benches = [
      { x: -6.2, z: 3.6, rotY: Math.PI / 2 },
      { x: 6.2, z: 3.6, rotY: -Math.PI / 2 },
      { x: -6.2, z: -3.6, rotY: Math.PI / 2 },
      { x: 6.2, z: -3.6, rotY: -Math.PI / 2 },
      { x: 4.5, z: 16.5, rotY: -Math.PI / 2 },
    ];
    for (const b of benches) {
      const bench = new THREE.Group();
      bench.position.set(b.x, 0, b.z);
      bench.rotation.y = b.rotY;

      const seat = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.1, 0.65), woodMat);
      seat.position.y = 0.52;
      seat.castShadow = true;
      seat.receiveShadow = true;

      const back = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.52, 0.08), woodMat);
      back.position.set(0, 0.85, -0.28);
      back.rotation.x = -0.15;
      back.castShadow = true;

      for (const lx of [-0.85, 0.85]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.52, 0.6), metalMat);
        leg.position.set(lx, 0.26, 0);
        bench.add(leg);
      }
      bench.add(seat, back);
      group.add(bench);

      walkableFloors.push({
        minX: b.x - 0.45,
        maxX: b.x + 0.45,
        minZ: b.z - 1.05,
        maxZ: b.z + 1.05,
        topY: 0.57,
      });
      colliders.push({
        minX: b.x - 0.35,
        maxX: b.x + 0.35,
        minY: 0,
        maxY: 0.52,
        minZ: b.z - 1.05,
        maxZ: b.z + 1.05,
      });
    }

    // 10. LAMPU TAMAN KLASIK
    const lamps = [
      { x: -4.2, z: 14 },
      { x: 4.2, z: 14 },
      { x: -4.2, z: -12 },
      { x: 4.2, z: -12 },
      { x: -13, z: -4.2 },
      { x: 13, z: -4.2 },
      { x: -4.2, z: 34 },
      { x: 4.2, z: 34 },
    ];
    for (const lp of lamps) {
      const lampPost = new THREE.Group();
      lampPost.position.set(lp.x, 0, lp.z);

      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.45, 10), metalMat);
      base.position.y = 0.225;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 3.8, 10), metalMat);
      pole.position.y = 2.1;
      pole.castShadow = true;
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 12), this.lampGlowMat);
      globe.position.y = 4.15;
      lampPost.add(base, pole, globe);
      group.add(lampPost);

      colliders.push({
        type: 'cylinder',
        x: lp.x,
        z: lp.z,
        radius: 0.24,
        minY: 0,
        maxY: 4.2,
      });
    }

    // 11. BUNGA & SEMAK HIAS ORGANIK
    const bushMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.85 });
    const flowerColors = [0xf43f5e, 0xfacc15, 0xa855f7, 0xfb923c];
    const flowerMats = flowerColors.map(
      (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 })
    );
    const flowerSpots = [
      { x: -5.2, z: 18 },
      { x: 5.2, z: 18 },
      { x: -16, z: 12 },
      { x: -24, z: 12 },
      { x: 16, z: 10 },
      { x: -10, z: -10 },
      { x: 10, z: -10 },
      { x: -18, z: -10 },
      { x: 18, z: -10 },
    ];
    flowerSpots.forEach((fs, idx) => {
      const patch = new THREE.Group();
      patch.position.set(fs.x, 0, fs.z);
      for (let i = 0; i < 3; i++) {
        const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.45 + (i % 2) * 0.15, 1), bushMat);
        b.position.set((i - 1) * 0.55, 0.28, (i % 2) * 0.35);
        b.scale.y = 0.7;
        b.castShadow = true;
        patch.add(b);

        const fl = new THREE.Mesh(
          new THREE.SphereGeometry(0.11, 6, 6),
          flowerMats[(idx + i) % flowerMats.length]
        );
        fl.position.set((i - 1) * 0.55, 0.58, (i % 2) * 0.35);
        patch.add(fl);
      }
      group.add(patch);
    });

    return { mesh: group, colliders, walkableFloors, interactionZones, cameraObstacles };
  }

  setLampIntensity(intensity) {
    if (this.lampGlowMat) {
      this.lampGlowMat.emissiveIntensity = intensity;
    }
  }

  update(dt) {
    this.elapsed += dt;
    for (const p of this.solarPlanets) {
      p.angle += p.speed * dt;
      p.mesh.position.x = Math.cos(p.angle) * p.dist;
      p.mesh.position.z = Math.sin(p.angle) * p.dist;
    }
    for (const p of this.obsPlanets) {
      p.angle += p.speed * dt;
      p.mesh.position.x = Math.cos(p.angle) * p.dist;
      p.mesh.position.z = Math.sin(p.angle) * p.dist;
    }
    for (const f of this.koiFish) {
      f.angle += f.speed * f.dir * dt;
      f.mesh.position.x = Math.cos(f.angle) * f.radius;
      f.mesh.position.z = Math.sin(f.angle) * f.radius;
      f.mesh.rotation.y = f.dir > 0 ? -f.angle : -f.angle + Math.PI;
      f.tail.rotation.y = Math.sin(this.elapsed * 9 + f.angle * 3) * 0.45;
    }
  }
}