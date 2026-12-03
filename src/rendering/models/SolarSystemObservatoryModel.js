import * as THREE from 'three';
import { TextureFactory } from '../TextureFactory.js';

const PLANETS = [
  {
    name: 'Merkurius',
    radius: 0.13,
    distance: 1.35,
    orbitalDistanceAu: 0.39,
    diameterKm: 4879,
    satellites: 0,
    color: 0xaaa49a,
    speed: 0.9,
    fact: 'Merkurius adalah planet terkecil dan terdekat dari Matahari. Permukaannya berkawah dan hampir tidak memiliki atmosfer tebal untuk menahan panas.',
  },
  {
    name: 'Venus',
    radius: 0.19,
    distance: 1.95,
    orbitalDistanceAu: 0.72,
    diameterKm: 12104,
    satellites: 0,
    color: 0xe7bd72,
    speed: 0.68,
    fact: 'Venus diselimuti atmosfer karbon dioksida yang sangat tebal. Efek rumah kaca membuat permukaannya menjadi yang terpanas di antara planet-planet.',
  },
  {
    name: 'Bumi',
    radius: 0.2,
    distance: 2.6,
    orbitalDistanceAu: 1,
    diameterKm: 12742,
    satellites: 1,
    color: 0x2475d0,
    speed: 0.53,
    fact: 'Bumi memiliki air dalam bentuk cair di permukaannya dan sejauh ini diketahui menjadi tempat hidup. Bulan adalah satelit alami Bumi.',
  },
  {
    name: 'Mars',
    radius: 0.16,
    distance: 3.25,
    orbitalDistanceAu: 1.52,
    diameterKm: 6779,
    satellites: 2,
    color: 0xc6533b,
    speed: 0.42,
    fact: 'Mars tampak merah karena banyak batuannya mengandung oksida besi. Planet ini memiliki gunung berapi Olympus Mons yang sangat besar.',
  },
  {
    name: 'Jupiter',
    radius: 0.43,
    distance: 4.25,
    orbitalDistanceAu: 5.2,
    diameterKm: 139820,
    satellites: 95,
    color: 0xd8a675,
    speed: 0.25,
    fact: 'Jupiter adalah planet terbesar di Tata Surya. Bintik Merah Besar yang terlihat pada atmosfernya merupakan badai raksasa yang telah berlangsung lama.',
  },
  {
    name: 'Saturnus',
    radius: 0.37,
    distance: 5.15,
    orbitalDistanceAu: 9.58,
    diameterKm: 116460,
    satellites: 146,
    color: 0xe6cf91,
    speed: 0.19,
    fact: 'Saturnus terkenal dengan sistem cincinnya yang lebar. Cincin tersebut tersusun terutama dari bongkahan es dan batuan yang mengorbit planet.',
  },
  {
    name: 'Uranus',
    radius: 0.3,
    distance: 5.95,
    orbitalDistanceAu: 19.2,
    diameterKm: 50724,
    satellites: 28,
    color: 0x85d7dc,
    speed: 0.14,
    fact: 'Uranus tampak biru kehijauan karena metana di atmosfernya. Sumbu rotasinya sangat miring, sehingga planet ini seolah berputar sambil berguling.',
  },
  {
    name: 'Neptunus',
    radius: 0.29,
    distance: 6.55,
    orbitalDistanceAu: 30.05,
    diameterKm: 49244,
    satellites: 16,
    color: 0x3157c8,
    speed: 0.11,
    fact: 'Neptunus adalah planet terjauh dari Matahari. Atmosfernya yang dingin memiliki angin yang sangat kencang.',
  },
];

export class SolarSystemObservatoryModel {
  constructor(config) {
    this.config = config;
    this.planets = [];
    this.clickableObjects = [];
    this.displayHeight = 2.45;
  }

  build() {
    const group = new THREE.Group();
    const { x, y, z } = this.config.position;
    group.position.set(x, y, z);

    const stoneMat = new THREE.MeshStandardMaterial({
      map: TextureFactory.createAndesiteTexture(2, 2),
      roughness: 0.88,
    });
    const wallMat = new THREE.MeshStandardMaterial({
      map: TextureFactory.createStuccoTexture(3),
      roughness: 0.8,
    });

    const floor = new THREE.Mesh(new THREE.CylinderGeometry(7.8, 8, 0.35, 40), stoneMat);
    floor.position.y = 0.175;
    floor.receiveShadow = true;
    group.add(floor);

    const colliders = [];
    const cameraObstacles = [];
    const wallRadius = 6.8;
    const wallSegments = 24;
    for (let i = 0; i < wallSegments; i++) {
      const angle = (i / wallSegments) * Math.PI * 2;
      if (Math.abs(Math.sin(angle)) < 0.28 && Math.cos(angle) > 0.7) continue;

      const wallX = Math.cos(angle) * wallRadius;
      const wallZ = Math.sin(angle) * wallRadius;
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.65, 4.2, 1.95), wallMat);
      wall.position.set(wallX, 2.3, wallZ);
      wall.rotation.y = -angle;
      wall.castShadow = true;
      wall.receiveShadow = true;
      group.add(wall);
      cameraObstacles.push(wall);

      colliders.push({
        type: 'cylinder',
        x: x + wallX,
        z: z + wallZ,
        radius: 0.8,
        minY: 0,
        maxY: 4.5,
      });
    }

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(6.9, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.5),
      new THREE.MeshPhysicalMaterial({
        color: 0x6bb8e8,
        emissive: 0x1e3a8a,
        emissiveIntensity: 0.22,
        roughness: 0.2,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
      })
    );
    dome.position.y = 4.35;
    group.add(dome);

    const signTexture = TextureFactory.createSignTexture(
      'OBSERVATORIUM TATA SURYA',
      ['Diorama Pengetahuan Planet'],
      '#1e1b4b',
      '#e0e7ff',
      '#38bdf8'
    );
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(4.5, 0.95),
      new THREE.MeshStandardMaterial({ map: signTexture, roughness: 0.5, side: THREE.DoubleSide })
    );
    sign.position.set(7.05, 4.15, 0);
    sign.rotation.y = Math.PI / 2;
    group.add(sign);

    const walkableFloors = [
      {
        type: 'cylinder',
        x,
        z,
        radius: 8.2,
        topY: 0.35,
      },
    ];
    const stepHeights = [0.35, 0.23, 0.11];
    for (let i = 0; i < 3; i++) {
      const stepX = 7.65 + i * 0.8;
      const stepHeight = stepHeights[i];
      const step = new THREE.Mesh(new THREE.BoxGeometry(1.25, stepHeight, 3.2), stoneMat);
      step.position.set(stepX, stepHeight / 2, 0);
      step.receiveShadow = true;
      group.add(step);
      walkableFloors.push({
        minX: x + stepX - 0.625,
        maxX: x + stepX + 0.625,
        minZ: z - 1.6,
        maxZ: z + 1.6,
        topY: stepHeight,
      });
    }

    this._buildSolarSystem(group);

    const interactionZone = {
      type: 'knowledge',
      x,
      z,
      radius: 9.5,
      label: 'Observatorium Tata Surya',
      title: 'Diorama Pengetahuan Tata Surya',
      body: 'Dekati diorama, lalu klik atau ketuk Matahari dan planet untuk membaca pengetahuannya.',
    };

    return {
      mesh: group,
      colliders,
      walkableFloors,
      interactionZone,
      cameraObstacles,
    };
  }

  _buildSolarSystem(group) {
    const sunGroup = new THREE.Group();
    sunGroup.position.y = this.displayHeight;

    const sun = new THREE.Mesh(
      new THREE.SphereGeometry(0.82, 32, 24),
      new THREE.MeshStandardMaterial({
        color: 0xffc928,
        emissive: 0xff7900,
        emissiveIntensity: 1.35,
        roughness: 0.42,
      })
    );
    sun.castShadow = true;
    sunGroup.add(sun);

    const corona = new THREE.Mesh(
      new THREE.SphereGeometry(0.96, 24, 20),
      new THREE.MeshBasicMaterial({
        color: 0xffa51e,
        transparent: true,
        opacity: 0.2,
        side: THREE.BackSide,
      })
    );
    sunGroup.add(corona);
    const sunLabel = this._createPlanetLabel('Matahari');
    sunLabel.position.y = 1.08;
    sunGroup.add(sunLabel);
    sunGroup.userData.knowledge = {
      title: 'Matahari',
      body: 'Matahari adalah bintang di pusat Tata Surya. Gravitasi Matahari menjaga planet-planet tetap mengorbit, sementara energi dan cahayanya berasal dari fusi hidrogen di bagian inti.',
      facts: { diameterKm: 1392700, orbitalDistanceAu: 0, satellites: 0 },
    };
    group.add(sunGroup);
    this.clickableObjects.push(sunGroup);

    const sunLight = new THREE.PointLight(0xffc56a, 2.1, 24, 1.6);
    sunLight.position.y = this.displayHeight;
    group.add(sunLight);

    const orbitMat = new THREE.MeshBasicMaterial({
      color: 0x93c5fd,
      transparent: true,
      opacity: 0.45,
    });
    for (const planet of PLANETS) {
      const orbit = new THREE.Mesh(
        new THREE.TorusGeometry(planet.distance, 0.018, 6, 96),
        orbitMat
      );
      orbit.rotation.x = Math.PI / 2;
      orbit.position.y = this.displayHeight;
      group.add(orbit);

      const planetGroup = this._createPlanet(planet);
      planetGroup.userData.knowledge = {
        title: planet.name,
        body: planet.fact,
        facts: {
          diameterKm: planet.diameterKm,
          orbitalDistanceAu: planet.orbitalDistanceAu,
          satellites: planet.satellites,
        },
      };
      const angle = (this.planets.length / PLANETS.length) * Math.PI * 2;
      planetGroup.position.set(
        Math.cos(angle) * planet.distance,
        this.displayHeight,
        Math.sin(angle) * planet.distance
      );
      group.add(planetGroup);
      this.clickableObjects.push(planetGroup);
      this.planets.push({
        mesh: planetGroup,
        distance: planet.distance,
        speed: planet.speed,
        angle,
      });
    }
  }

  _createPlanet(planet) {
    const group = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(planet.radius, 24, 18),
      new THREE.MeshStandardMaterial({
        color: planet.color,
        roughness: 0.78,
        metalness: 0.02,
      })
    );
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    if (planet.name === 'Bumi') {
      const landMat = new THREE.MeshStandardMaterial({ color: 0x55a75b, roughness: 0.85 });
      for (const [px, py, pz, scale] of [
        [0.07, 0.06, 0.14, 0.36],
        [-0.11, -0.02, 0.12, 0.28],
        [0.02, -0.12, 0.15, 0.22],
      ]) {
        const land = new THREE.Mesh(
          new THREE.SphereGeometry(planet.radius * scale, 10, 8),
          landMat
        );
        land.position.set(px, py, pz);
        group.add(land);
      }
    } else if (planet.name === 'Jupiter') {
      const bandMat = new THREE.MeshStandardMaterial({ color: 0xb77d57, roughness: 0.88 });
      for (const y of [-0.16, -0.07, 0.08, 0.17]) {
        const band = new THREE.Mesh(
          new THREE.TorusGeometry(planet.radius * 0.91, 0.018, 5, 32),
          bandMat
        );
        band.rotation.x = Math.PI / 2;
        band.position.y = y;
        group.add(band);
      }
      const storm = new THREE.Mesh(
        new THREE.SphereGeometry(0.065, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0xb94f37, roughness: 0.8 })
      );
      storm.position.set(0.14, -0.02, 0.36);
      group.add(storm);
    } else if (planet.name === 'Saturnus' || planet.name === 'Uranus') {
      const isSaturn = planet.name === 'Saturnus';
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(
          planet.radius * (isSaturn ? 1.48 : 1.55),
          isSaturn ? 0.075 : 0.025,
          8,
          48
        ),
        new THREE.MeshStandardMaterial({
          color: isSaturn ? 0xd8c28c : 0x9bd5dc,
          roughness: 0.75,
          side: THREE.DoubleSide,
        })
      );
      ring.rotation.x = isSaturn ? Math.PI / 2 : 1.12;
      group.add(ring);

      if (isSaturn) {
        const innerRing = new THREE.Mesh(
          new THREE.TorusGeometry(planet.radius * 1.17, 0.035, 6, 48),
          new THREE.MeshStandardMaterial({ color: 0xf0dda9, roughness: 0.8, side: THREE.DoubleSide })
        );
        innerRing.rotation.x = Math.PI / 2;
        group.add(innerRing);
      }
    }

    const label = this._createPlanetLabel(planet.name);
    label.position.y = planet.radius + 0.2;
    group.add(label);
    return group;
  }

  _createPlanetLabel(name) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const context = canvas.getContext('2d');
    context.fillStyle = 'rgba(15, 23, 42, 0.82)';
    context.beginPath();
    context.roundRect(4, 4, 248, 56, 20);
    context.fill();
    context.fillStyle = '#ffffff';
    context.font = 'bold 30px Segoe UI, sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(name, 128, 32);

    const texture = new THREE.CanvasTexture(canvas);
    const label = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false })
    );
    label.scale.set(0.9, 0.23, 1);
    return label;
  }

  pick(raycaster) {
    const hits = raycaster.intersectObjects(this.clickableObjects, true);
    for (const hit of hits) {
      let object = hit.object;
      while (object) {
        if (object.userData.knowledge) {
          return {
            ...object.userData.knowledge,
            position: object.getWorldPosition(new THREE.Vector3()),
          };
        }
        object = object.parent;
      }
    }
    return null;
  }

  update(dt) {
    for (const planet of this.planets) {
      planet.angle += planet.speed * dt;
      planet.mesh.position.set(
        Math.cos(planet.angle) * planet.distance,
        this.displayHeight,
        Math.sin(planet.angle) * planet.distance
      );
      planet.mesh.rotation.y += dt * 0.35;
    }
  }
}
