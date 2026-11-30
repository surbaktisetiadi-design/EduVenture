import * as THREE from 'three';
import { TextureFactory } from '../TextureFactory.js';

export class KnowledgeHallModel {
  constructor(config) {
    this.config = config;
    this.pillarsData = [...config.defaultPillars];
    this.pillarMeshes = [];
    this.signMeshes = [];
    this.crystals = [];
    this.interactionZones = [];
    this.centerCrystal = null;
    this.centerWire = null;
    this.elapsed = 0;
  }

  build() {
    const group = new THREE.Group();
    const { x, y, z } = this.config.position;
    group.position.set(x, y, z);

    const marbleMat = new THREE.MeshStandardMaterial({
      map: TextureFactory.createMarbleTexture(6),
      roughness: 0.3,
      metalness: 0.08,
    });
    const andesiteMat = new THREE.MeshStandardMaterial({
      map: TextureFactory.createAndesiteTexture(4, 4),
      roughness: 0.85,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      metalness: 0.85,
      roughness: 0.2,
    });
    const roofMat = new THREE.MeshStandardMaterial({
      map: TextureFactory.createRoofTileTexture(8, 8),
      roughness: 0.65,
    });
    const cyanGlowMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    });

    const outerRadius = 12.2;
    const innerRadius = 11.2;
    const pillarRingRadius = 8.4;

    // 1. Lantai Undakan Melingkar (2 Tingkat)
    const baseStep1 = new THREE.Mesh(
      new THREE.CylinderGeometry(outerRadius, outerRadius + 0.6, 0.22, 32),
      andesiteMat
    );
    baseStep1.position.y = 0.11;
    baseStep1.receiveShadow = true;

    const baseStep2 = new THREE.Mesh(
      new THREE.CylinderGeometry(innerRadius, innerRadius + 0.35, 0.22, 32),
      marbleMat
    );
    baseStep2.position.y = 0.33;
    baseStep2.receiveShadow = true;

    // Cincin Navigasi Bercahaya di Lantai Aula
    const floorRingOuter = new THREE.Mesh(
      new THREE.TorusGeometry(pillarRingRadius, 0.05, 8, 64),
      cyanGlowMat
    );
    floorRingOuter.rotation.x = Math.PI / 2;
    floorRingOuter.position.y = 0.45;

    const floorRingInner = new THREE.Mesh(
      new THREE.TorusGeometry(3.4, 0.05, 8, 48),
      goldMat
    );
    floorRingInner.rotation.x = Math.PI / 2;
    floorRingInner.position.y = 0.45;

    group.add(baseStep1, baseStep2, floorRingOuter, floorRingInner);

    // 2. Podium Tengah Aula (Central Dais) & Inti Kristal Pengetahuan
    const dais = new THREE.Mesh(
      new THREE.CylinderGeometry(2.1, 2.5, 0.3, 16),
      andesiteMat
    );
    dais.position.y = 0.59;
    dais.receiveShadow = true;
    dais.castShadow = true;

    const daisTop = new THREE.Mesh(
      new THREE.CylinderGeometry(1.85, 1.95, 0.12, 16),
      marbleMat
    );
    daisTop.position.y = 0.8;

    this.centerCrystal = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.75, 0),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 1.1,
        roughness: 0.15,
        metalness: 0.3,
      })
    );
    this.centerCrystal.position.y = 5.4;

    this.centerWire = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.12, 0),
      new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        wireframe: true,
        transparent: true,
        opacity: 0.65,
      })
    );
    this.centerWire.position.y = 5.4;

    group.add(dais, daisTop, this.centerCrystal, this.centerWire);

    const colliders = [
      {
        type: 'cylinder',
        x,
        z,
        radius: 2.35,
        minY: 0,
        maxY: 1.2,
      },
    ];

    // 3. 8 Tiang Luar Penyangga Atap Oktagonal
    const outerColRadius = 10.6;
    for (let i = 0; i < 8; i++) {
      const angle = ((i + 0.5) / 8) * Math.PI * 2;
      const cx = Math.sin(angle) * outerColRadius;
      const cz = Math.cos(angle) * outerColRadius;

      const col = new THREE.Mesh(
        new THREE.CylinderGeometry(0.38, 0.45, 6.2, 16),
        marbleMat
      );
      col.position.set(cx, 3.54, cz);
      col.castShadow = true;
      group.add(col);

      colliders.push({
        type: 'cylinder',
        x: x + cx,
        z: z + cz,
        radius: 0.52,
        minY: 0,
        maxY: 6.6,
      });
    }

    // 4. Mahkota Atap Kubah Oktagonal & Papan Nama Gedung
    const architrave = new THREE.Mesh(
      new THREE.CylinderGeometry(11.3, 11.3, 0.55, 8),
      marbleMat
    );
    architrave.position.y = 6.85;
    architrave.rotation.y = Math.PI / 8;
    architrave.castShadow = true;

    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(12.2, 3.2, 8),
      roofMat
    );
    roof.position.y = 8.7;
    roof.rotation.y = Math.PI / 8;
    roof.castShadow = true;

    const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), goldMat);
    finial.position.y = 10.6;

    const hallSignTex = TextureFactory.createSignTexture(
      'GEDUNG 16 PILAR PENGETAHUAN',
      ['Masuk ke Aula & Tekan [E] di Depan Pilar untuk Membuka Web Mapel'],
      '#0f172a',
      '#f8fafc',
      '#38bdf8'
    );
    const hallSign = new THREE.Mesh(
      new THREE.BoxGeometry(9.6, 1.3, 0.22),
      new THREE.MeshStandardMaterial({ map: hallSignTex })
    );
    hallSign.position.set(0, 6.85, 10.65);

    group.add(architrave, roof, finial, hallSign);

    // 5. 16 PILAR MATA PELAJARAN MELINGKAR DI DALAM AULA
    const totalPillars = this.pillarsData.length;
    this.pillarsData.forEach((pData, idx) => {
      // Mulai dari sisi utara (-Z) searah jarum jam
      const angle = (idx / totalPillars) * Math.PI * 2;
      const px = Math.sin(angle) * pillarRingRadius;
      const pz = -Math.cos(angle) * pillarRingRadius;

      const pGroup = new THREE.Group();
      pGroup.position.set(px, 0.44, pz);
      // Putar tiap pilar tepat menghadap ke pusat lingkaran aula
      pGroup.rotation.y = -angle;

      const pedestal = new THREE.Mesh(
        new THREE.CylinderGeometry(0.64, 0.76, 0.68, 16),
        andesiteMat
      );
      pedestal.position.y = 0.34;
      pedestal.castShadow = true;

      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.38, 0.44, 3.3, 16),
        marbleMat
      );
      shaft.position.y = 2.33;
      shaft.castShadow = true;

      const ringGold = new THREE.Mesh(
        new THREE.TorusGeometry(0.47, 0.045, 10, 24),
        goldMat
      );
      ringGold.rotation.x = Math.PI / 2;
      ringGold.position.y = 4.0;

      const crystalMat = new THREE.MeshStandardMaterial({
        color: pData.accent_color || '#2563eb',
        emissive: pData.accent_color || '#2563eb',
        emissiveIntensity: 0.85,
        roughness: 0.2,
      });
      const crystal = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.34, 0),
        crystalMat
      );
      crystal.position.y = 4.52;
      this.crystals.push({ mesh: crystal, baseY: 4.52, offset: idx * 0.45 });

      // Papan Nama Mata Pelajaran di sisi dalam pilar menghadap ke pusat aula
      const signTex = this._makePillarSignTexture(pData);
      const signMesh = new THREE.Mesh(
        new THREE.BoxGeometry(1.65, 0.86, 0.1),
        new THREE.MeshStandardMaterial({ map: signTex })
      );
      signMesh.position.set(0, 2.35, 0.48);
      this.signMeshes.push(signMesh);

      pGroup.add(pedestal, shaft, ringGold, crystal, signMesh);
      group.add(pGroup);
      this.pillarMeshes.push(pGroup);

      // Collider Fisik Pilar
      colliders.push({
        type: 'cylinder',
        x: x + px,
        z: z + pz,
        radius: 0.78,
        minY: 0,
        maxY: 4.5,
      });

      // Titik Interaksi [E] digeser 1.35m ke arah dalam aula
      const inwardDist = pillarRingRadius - 1.35;
      const ix = x + Math.sin(angle) * inwardDist;
      const iz = z - Math.cos(angle) * inwardDist;

      this.interactionZones.push({
        type: 'webpage',
        pillarIndex: idx,
        x: ix,
        z: iz,
        radius: 1.55,
        label: `Pilar ${pData.pillar_index + 1}: ${pData.subject_name}`,
        subjectName: pData.subject_name,
        description: pData.description,
        webUrl: pData.web_url,
      });
    });

    // Lantai Melingkar yang Bisa Diinjak Pemain
    const walkableFloors = [
      {
        type: 'cylinder',
        x,
        z,
        radius: outerRadius,
        topY: 0.22,
      },
      {
        type: 'cylinder',
        x,
        z,
        radius: innerRadius,
        topY: 0.44,
      },
    ];

    return {
      mesh: group,
      colliders,
      walkableFloors,
      interactionZones: this.interactionZones,
      cameraObstacles: [roof, architrave],
    };
  }

  _makePillarSignTexture(pData) {
    return TextureFactory.createSignTexture(
      `PILAR ${String(pData.pillar_index + 1).padStart(2, '0')}`,
      [pData.subject_name.toUpperCase(), 'Tekan [E] Buka Web'],
      '#0f172a',
      '#ffffff',
      pData.accent_color || '#38bdf8'
    );
  }

  updatePillarsData(newList) {
    if (!Array.isArray(newList)) return;
    newList.forEach((item) => {
      const idx = item.pillar_index;
      if (idx >= 0 && idx < this.pillarsData.length) {
        this.pillarsData[idx] = { ...this.pillarsData[idx], ...item };
        if (this.signMeshes[idx]) {
          this.signMeshes[idx].material.map = this._makePillarSignTexture(
            this.pillarsData[idx]
          );
          this.signMeshes[idx].material.needsUpdate = true;
        }
        if (this.crystals[idx] && item.accent_color) {
          this.crystals[idx].mesh.material.color.set(item.accent_color);
          this.crystals[idx].mesh.material.emissive.set(item.accent_color);
        }
        if (this.interactionZones[idx]) {
          this.interactionZones[idx].label = `Pilar ${this.pillarsData[idx].pillar_index + 1}: ${this.pillarsData[idx].subject_name}`;
          this.interactionZones[idx].subjectName = this.pillarsData[idx].subject_name;
          this.interactionZones[idx].description = this.pillarsData[idx].description;
          this.interactionZones[idx].webUrl = this.pillarsData[idx].web_url;
        }
      }
    });
  }

  update(dt) {
    this.elapsed += dt;
    if (this.centerCrystal && this.centerWire) {
      this.centerCrystal.rotation.y += dt * 0.7;
      this.centerCrystal.position.y = 5.4 + Math.sin(this.elapsed * 2.0) * 0.18;
      this.centerWire.rotation.y -= dt * 0.45;
      this.centerWire.position.y = this.centerCrystal.position.y;
    }
    for (const c of this.crystals) {
      c.mesh.rotation.y += dt * 1.8;
      c.mesh.position.y = c.baseY + Math.sin(this.elapsed * 2.8 + c.offset) * 0.14;
    }
  }
}