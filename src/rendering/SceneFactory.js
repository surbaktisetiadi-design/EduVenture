import * as THREE from 'three';
import { gameConfig } from '../config/gameConfig.js';
import { TextureFactory } from './TextureFactory.js';
import { AmbientLife } from './AmbientLife.js';
import { HouseModel } from './models/HouseModel.js';
import { MuseumModel } from './models/MuseumModel.js';
import { KnowledgeHallModel } from './models/KnowledgeHallModel.js';
import { SolarSystemObservatoryModel } from './models/SolarSystemObservatoryModel.js';
import { ParkPropsBuilder } from './models/GazeboModel.js';
import { NPC } from '../entities/NPC.js';
import { TheaterScreen } from '../world/TheaterScreen.js';
import { SortingGame } from '../minigames/SortingGame.js';

export class SceneFactory {
  constructor(scene) {
    this.scene = scene;
    this.colliders = [];
    this.walkableFloors = [];
    this.interactionZones = [];
    this.cameraObstacles = [];
    this.fountainDrops = [];
    this.npcs = [];
    this.orbs = [];
    this.observatoryModel = null;
    this.theaterScreen = null;
    this.sortingGame = null;
    this.museumModel = null;
    this.knowledgeHallModel = null;
    this.parkPropsBuilder = null;
    this.ambientLife = null;
    this.hemiLight = null;
    this.sunLight = null;
    this.elapsedTime = 0;
  }

  buildWorld() {
    this._setupLights();
    this._buildGroundAndPaths();
    this._buildPerimeterHillsAndForest();
    this._buildFountain();
    this._buildTrees();
    this._buildBuildings();
    this._buildParkProps();
    this._buildObservatory();
    this._buildLearningZones();
    this._buildNPCs();
    this._buildKnowledgeOrbs();
    this.ambientLife = new AmbientLife(this.scene);

    return {
      colliders: this.colliders,
      walkableFloors: this.walkableFloors,
      interactionZones: this.interactionZones,
      cameraObstacles: this.cameraObstacles,
      npcs: this.npcs,
    };
  }

  _setupLights() {
    this.hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x3b5e2b, 0.92);
    this.hemiLight.position.set(0, 75, 0);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff7e6, 1.5);
    this.sunLight.position.set(55, 80, 45);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 220;
    const d = 92;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
  }

  setTimeOfDay(mode) {
    const presets = {
      day: {
        sky: 0x9bd6f7,
        hemiSky: 0xdbeafe,
        hemiGround: 0x3b5e2b,
        hemiInt: 0.92,
        sunColor: 0xfff7e6,
        sunInt: 1.5,
        sunPos: [55, 80, 45],
        lampGlow: 1.4,
      },
      sunset: {
        sky: 0xfdba74,
        hemiSky: 0xfed7aa,
        hemiGround: 0x451a03,
        hemiInt: 0.78,
        sunColor: 0xf97316,
        sunInt: 1.35,
        sunPos: [-75, 28, 35],
        lampGlow: 2.4,
      },
      night: {
        sky: 0x0f172a,
        hemiSky: 0x1e293b,
        hemiGround: 0x090d16,
        hemiInt: 0.55,
        sunColor: 0x93c5fd,
        sunInt: 0.52,
        sunPos: [-45, 65, -40],
        lampGlow: 3.8,
      },
    };

    const p = presets[mode] || presets.day;
    this.scene.background = new THREE.Color(p.sky);
    if (this.scene.fog) {
      this.scene.fog.color = new THREE.Color(p.sky);
    }
    if (this.hemiLight) {
      this.hemiLight.color.setHex(p.hemiSky);
      this.hemiLight.groundColor.setHex(p.hemiGround);
      this.hemiLight.intensity = p.hemiInt;
    }
    if (this.sunLight) {
      this.sunLight.color.setHex(p.sunColor);
      this.sunLight.intensity = p.sunInt;
      this.sunLight.position.set(...p.sunPos);
    }
    this.parkPropsBuilder?.setLampIntensity(p.lampGlow);
  }

  _buildGroundAndPaths() {
    const size = gameConfig.world.groundSize;
    const pathW = gameConfig.world.pathWidth;

    const grassTex = TextureFactory.createGrassTexture(56);
    const grassMat = new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.92 });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(size, size), grassMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    const pathTexNS = TextureFactory.createCobblePathTexture(3, 58);
    const pathTexEW = TextureFactory.createCobblePathTexture(58, 3);
    const pathMatNS = new THREE.MeshStandardMaterial({ map: pathTexNS, roughness: 0.85 });
    const pathMatEW = new THREE.MeshStandardMaterial({ map: pathTexEW, roughness: 0.85 });

    // Jalan Utara-Selatan diperpanjang sampai gapura selatan (z = 52)
    const pathNS = new THREE.Mesh(new THREE.BoxGeometry(pathW, 0.06, 90), pathMatNS);
    pathNS.position.set(0, 0.03, 9);
    pathNS.receiveShadow = true;

    // Jalan Timur-Barat diperpanjang agar menjangkau area lebih luas
    const pathEW = new THREE.Mesh(new THREE.BoxGeometry(92, 0.06, pathW), pathMatEW);
    pathEW.position.y = 0.03;
    pathEW.receiveShadow = true;

    const plazaTex = TextureFactory.createCobblePathTexture(6, 6);
    const plazaMat = new THREE.MeshStandardMaterial({ map: plazaTex, roughness: 0.82 });
    const plaza = new THREE.Mesh(new THREE.CylinderGeometry(8.2, 8.5, 0.09, 36), plazaMat);
    plaza.position.y = 0.045;
    plaza.receiveShadow = true;

    this.scene.add(pathNS, pathEW, plaza);

    const addPathSegment = (start, end, width = 4.4) => {
      const dx = end.x - start.x;
      const dz = end.z - start.z;
      const length = Math.hypot(dx, dz);
      const path = new THREE.Mesh(
        new THREE.BoxGeometry(width, 0.06, length),
        pathMatNS
      );
      path.position.set((start.x + end.x) / 2, 0.03, (start.z + end.z) / 2);
      path.rotation.y = Math.atan2(dx, dz);
      path.receiveShadow = true;
      this.scene.add(path);
    };

    addPathSegment({ x: 0, z: -17.3 }, { x: -28, z: -17.3 });
    addPathSegment({ x: 0, z: -17.3 }, { x: 28, z: -17.3 });
    addPathSegment({ x: -24, z: 0 }, { x: -24, z: 12.8 });
    addPathSegment({ x: 0, z: 10 }, { x: 17, z: 10 });
    addPathSegment({ x: -40, z: 0 }, { x: -40, z: 26 });
    addPathSegment({ x: -40, z: 26 }, { x: -36.5, z: 34 });
    addPathSegment({ x: 0, z: 24 }, { x: 36, z: 24 });
    addPathSegment({ x: 0, z: 26 }, { x: 9, z: 26 });
  }

  _buildPerimeterHillsAndForest() {
    const hillMat = new THREE.MeshStandardMaterial({ color: 0x3b7a24, roughness: 0.92 });
    const hills = [
      { x: -102, z: -98, r: 28, h: 14 },
      { x: 0, z: -112, r: 34, h: 16 },
      { x: 102, z: -96, r: 30, h: 15 },
      { x: -112, z: 0, r: 30, h: 12 },
      { x: 112, z: 4, r: 32, h: 13 },
      { x: -102, z: 98, r: 28, h: 11 },
      { x: 102, z: 98, r: 28, h: 11 },
      { x: 0, z: 114, r: 32, h: 12 },
    ];
    for (const h of hills) {
      const hill = new THREE.Mesh(new THREE.ConeGeometry(h.r, h.h, 16), hillMat);
      hill.position.set(h.x, h.h / 2 - 0.5, h.z);
      hill.receiveShadow = true;
      this.scene.add(hill);
    }

    const barkMat = new THREE.MeshStandardMaterial({
      map: TextureFactory.createBarkTexture(),
      roughness: 0.92,
    });
    const pineMat1 = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.85 });
    const pineMat2 = new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.85 });

    // Sabuk hutan keliling diperluas ke +/- 86m (menyisakan pintu masuk selatan di sekitar x = 0)
    const borderPoints = [];
    for (let x = -86; x <= 86; x += 7) {
      borderPoints.push({ x, z: -86 });
      if (Math.abs(x) > 10) {
        borderPoints.push({ x, z: 86 });
      }
    }
    for (let z = -80; z <= 80; z += 7) {
      borderPoints.push({ x: -86, z });
      borderPoints.push({ x: 86, z });
    }

    borderPoints.forEach((pt, idx) => {
      const tree = new THREE.Group();
      const s = 0.95 + (idx % 3) * 0.18;
      tree.position.set(pt.x, 0, pt.z);
      tree.scale.setScalar(s);

      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.4, 3.2, 8), barkMat);
      trunk.position.y = 1.6;
      trunk.castShadow = true;

      const cone1 = new THREE.Mesh(new THREE.ConeGeometry(2.1, 3.6, 8), idx % 2 === 0 ? pineMat1 : pineMat2);
      cone1.position.y = 4.2;
      cone1.castShadow = true;

      const cone2 = new THREE.Mesh(new THREE.ConeGeometry(1.5, 2.8, 8), pineMat1);
      cone2.position.y = 6.0;
      cone2.castShadow = true;

      tree.add(trunk, cone1, cone2);
      this.scene.add(tree);

      this.colliders.push({
        type: 'cylinder',
        x: pt.x,
        z: pt.z,
        radius: 0.55 * s,
        minY: 0,
        maxY: 4.0,
      });
    });
  }

  _buildFountain() {
    const { x, z } = gameConfig.fountain.position;
    const group = new THREE.Group();
    group.position.set(x, 0, z);

    const marbleTex = TextureFactory.createMarbleTexture(2);
    const stoneMat = new THREE.MeshStandardMaterial({
      map: marbleTex,
      color: 0xf1f5f9,
      roughness: 0.48,
      metalness: 0.06,
    });

    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      emissive: 0x0369a1,
      emissiveIntensity: 0.32,
      roughness: 0.14,
      metalness: 0.18,
      transparent: true,
      opacity: 0.88,
    });

    const basinOuter = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.85, 0.7, 36), stoneMat);
    basinOuter.position.y = 0.35;
    basinOuter.castShadow = true;
    basinOuter.receiveShadow = true;
    group.add(basinOuter);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(3.55, 0.19, 12, 36), stoneMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.74;
    rim.castShadow = true;
    group.add(rim);

    const waterLower = new THREE.Mesh(new THREE.CylinderGeometry(3.45, 3.45, 0.08, 36), waterMat);
    waterLower.position.y = 0.74;
    group.add(waterLower);

    const waterMid = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.42, 0.06, 28), waterMat);
    waterMid.position.y = 1.94;
    group.add(waterMid);

    const lathePoints = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.95, 0.0),
      new THREE.Vector2(0.75, 0.35),
      new THREE.Vector2(0.45, 0.85),
      new THREE.Vector2(0.42, 1.45),
      new THREE.Vector2(1.45, 1.75),
      new THREE.Vector2(1.55, 1.95),
      new THREE.Vector2(0.35, 1.85),
      new THREE.Vector2(0.28, 2.55),
      new THREE.Vector2(0.75, 2.75),
      new THREE.Vector2(0.18, 3.15),
      new THREE.Vector2(0.0, 3.25),
    ];
    const pedestal = new THREE.Mesh(new THREE.LatheGeometry(lathePoints, 28), stoneMat);
    pedestal.castShadow = true;
    pedestal.receiveShadow = true;
    group.add(pedestal);

    const dropGeo = new THREE.SphereGeometry(0.075, 8, 8);
    const dropMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.45,
      roughness: 0.1,
      transparent: true,
      opacity: 0.88,
    });
    for (let i = 0; i < 48; i++) {
      const drop = new THREE.Mesh(dropGeo, dropMat);
      const angle = (i / 48) * Math.PI * 2;
      drop.userData = {
        angle,
        phase: Math.random() * Math.PI * 2,
        speed: 2.3 + Math.random() * 1.2,
        tier: i % 2,
      };
      group.add(drop);
      this.fountainDrops.push(drop);
    }

    this.scene.add(group);

    this.walkableFloors.push({
      type: 'cylinder',
      x,
      z,
      radius: 3.72,
      topY: 0.84,
    });
    this.colliders.push({
      type: 'cylinder',
      x,
      z,
      radius: 3.85,
      minY: 0,
      maxY: 0.8,
    });
    this.colliders.push({
      type: 'cylinder',
      x,
      z,
      radius: 1.05,
      minY: 0,
      maxY: 3.2,
    });
  }

  _buildTrees() {
    const barkMat = new THREE.MeshStandardMaterial({
      map: TextureFactory.createBarkTexture(),
      roughness: 0.92,
    });
    const leafColors = [0x1e5e20, 0x267326, 0x2e8530, 0x194d1b];
    const leafMats = leafColors.map(
      (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.82 })
    );

    for (const t of gameConfig.trees) {
      const tree = new THREE.Group();
      tree.position.set(t.x, 0, t.z);
      tree.scale.setScalar(t.scale);

      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.46, 3.6, 12), barkMat);
      trunk.position.y = 1.8;
      trunk.castShadow = true;
      trunk.receiveShadow = true;
      tree.add(trunk);

      const branchAngles = [0.4, 2.5, 4.6];
      branchAngles.forEach((ang, idx) => {
        const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.16, 1.8, 8), barkMat);
        branch.position.set(Math.cos(ang) * 0.55, 3.1 + idx * 0.25, Math.sin(ang) * 0.55);
        branch.rotation.z = -Math.cos(ang) * 0.65;
        branch.rotation.x = Math.sin(ang) * 0.65;
        branch.castShadow = true;
        tree.add(branch);
      });

      const foliageOffsets = [
        { x: 0, y: 4.5, z: 0, r: 1.85 },
        { x: 1.2, y: 3.9, z: 0.6, r: 1.35 },
        { x: -1.15, y: 4.0, z: 0.7, r: 1.4 },
        { x: 0.2, y: 3.85, z: -1.25, r: 1.35 },
        { x: -0.7, y: 4.9, z: -0.5, r: 1.25 },
        { x: 0.85, y: 5.0, z: -0.35, r: 1.15 },
      ];

      foliageOffsets.forEach((f, idx) => {
        const geo = new THREE.IcosahedronGeometry(f.r, 2);
        this._perturbGeometry(geo, 0.16, t.seed + idx * 7);
        const crown = new THREE.Mesh(geo, leafMats[idx % leafMats.length]);
        crown.position.set(f.x, f.y, f.z);
        crown.scale.y = 0.82;
        crown.castShadow = true;
        crown.receiveShadow = true;
        tree.add(crown);
      });

      this.scene.add(tree);

      this.colliders.push({
        type: 'cylinder',
        x: t.x,
        z: t.z,
        radius: 0.48 * t.scale,
        minY: 0,
        maxY: 3.8 * t.scale,
      });
    }
  }

  _perturbGeometry(geometry, intensity, seed) {
    const pos = geometry.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const n =
        Math.sin(v.x * 2.3 + seed) *
        Math.cos(v.y * 2.7 - seed * 0.7) *
        Math.sin(v.z * 2.1 + seed * 1.3);
      v.multiplyScalar(1 + n * intensity);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    geometry.computeVertexNormals();
  }

  _buildBuildings() {
    const houseModel = new HouseModel(gameConfig.buildings.house);
    const houseRes = houseModel.build();
    this.scene.add(houseRes.mesh);
    this.colliders.push(...houseRes.colliders);
    this.walkableFloors.push(...houseRes.walkableFloors);
    this.interactionZones.push(houseRes.interactionZone);
    this.cameraObstacles.push(...houseRes.cameraObstacles);

    this.museumModel = new MuseumModel(gameConfig.buildings.museum);
    const museumRes = this.museumModel.build();
    this.scene.add(museumRes.mesh);
    this.colliders.push(...museumRes.colliders);
    this.walkableFloors.push(...museumRes.walkableFloors);
    this.interactionZones.push(museumRes.interactionZone);
    this.cameraObstacles.push(...museumRes.cameraObstacles);

    this.knowledgeHallModel = new KnowledgeHallModel(gameConfig.buildings.knowledgeHall);
    const hallRes = this.knowledgeHallModel.build();
    this.scene.add(hallRes.mesh);
    this.colliders.push(...hallRes.colliders);
    this.walkableFloors.push(...hallRes.walkableFloors);
    this.interactionZones.push(...hallRes.interactionZones);
    this.cameraObstacles.push(...hallRes.cameraObstacles);
  }

  _buildParkProps() {
    this.parkPropsBuilder = new ParkPropsBuilder(gameConfig);
    const res = this.parkPropsBuilder.buildAll();
    this.scene.add(res.mesh);
    this.colliders.push(...res.colliders);
    this.walkableFloors.push(...res.walkableFloors);
    this.interactionZones.push(...res.interactionZones);
    this.cameraObstacles.push(...res.cameraObstacles);
  }

  _buildObservatory() {
    this.observatoryModel = new SolarSystemObservatoryModel(gameConfig.buildings.observatory);
    const res = this.observatoryModel.build();
    this.scene.add(res.mesh);
    this.colliders.push(...res.colliders);
    this.walkableFloors.push(...res.walkableFloors);
    this.interactionZones.push(res.interactionZone);
    this.cameraObstacles.push(...res.cameraObstacles);
  }

  _buildLearningZones() {
    const theaterPosition = gameConfig.buildings.amphitheater.position;
    this.theaterScreen = new TheaterScreen(theaterPosition);
    const theater = this.theaterScreen.build();
    this.scene.add(theater.mesh);
    this.interactionZones.push(theater.interactionZone);

    this.sortingGame = new SortingGame(gameConfig.buildings.sortingStation.position);
    const sorting = this.sortingGame.build();
    this.scene.add(sorting.mesh);
    this.interactionZones.push(sorting.interactionZone);
  }

  _buildNPCs() {
    for (const cfg of gameConfig.npcs) {
      const npc = new NPC(cfg);
      this.scene.add(npc.mesh);
      this.npcs.push(npc);
    }
  }

  _buildKnowledgeOrbs() {
    const geo = new THREE.OctahedronGeometry(0.45, 0);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.75,
      roughness: 0.2,
    });

    gameConfig.knowledgeOrbs.forEach((item, idx) => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(item.x, item.y, item.z);
      this.scene.add(mesh);
      this.orbs.push({ id: idx, mesh, baseY: item.y, fact: item.fact, collected: false });
    });
  }

  update(dt, playerPos, onCollectOrb) {
    this.elapsedTime += dt;

    for (const drop of this.fountainDrops) {
      drop.userData.phase += dt * drop.userData.speed;
      const t = (drop.userData.phase % (Math.PI * 2)) / (Math.PI * 2);
      const isTop = drop.userData.tier === 0;
      const startY = isTop ? 3.22 : 1.96;
      const maxR = isTop ? 1.35 : 2.95;
      const r = 0.15 + t * maxR;
      const y = startY + Math.sin(t * Math.PI) * (isTop ? 0.95 : 0.75) - t * (startY - 0.76);
      drop.position.set(
        Math.cos(drop.userData.angle) * r,
        Math.max(0.76, y),
        Math.sin(drop.userData.angle) * r
      );
    }

    for (const orb of this.orbs) {
      if (orb.collected) continue;
      orb.mesh.rotation.y += dt * 2.2;
      orb.mesh.position.y = orb.baseY + Math.sin(this.elapsedTime * 3 + orb.id) * 0.2;
      const dist = Math.hypot(playerPos.x - orb.mesh.position.x, playerPos.z - orb.mesh.position.z);
      if (dist < 1.6 && Math.abs(playerPos.y - orb.baseY) < 2.2) {
        orb.collected = true;
        orb.mesh.visible = false;
        onCollectOrb?.(orb);
      }
    }

    if (this.museumModel) {
      this.museumModel.update(dt, playerPos);
    }
    if (this.knowledgeHallModel) {
      this.knowledgeHallModel.update(dt);
    }
    if (this.parkPropsBuilder) {
      this.parkPropsBuilder.update(dt);
    }
    if (this.observatoryModel) {
      this.observatoryModel.update(dt);
    }
    if (this.ambientLife) {
      this.ambientLife.update(dt);
    }
    for (const npc of this.npcs) {
      npc.updateNPC(dt, playerPos);
    }
  }
}