import * as THREE from 'three';

const WASTE = [
  { name: 'Daun', category: 'organic', color: 0x22c55e, shape: 'leaf' },
  { name: 'Kulit Pisang', category: 'organic', color: 0xeab308, shape: 'leaf' },
  { name: 'Botol Plastik', category: 'recyclable', color: 0x38bdf8, shape: 'bottle' },
  { name: 'Kaleng', category: 'recyclable', color: 0x94a3b8, shape: 'can' },
  { name: 'Baterai', category: 'hazardous', color: 0xef4444, shape: 'battery' },
  { name: 'Lampu Bekas', category: 'hazardous', color: 0xf97316, shape: 'battery' },
];

const BINS = [
  { id: 'organic', title: 'ORGANIK', color: 0x16a34a, x: -3 },
  { id: 'recyclable', title: 'ANORGANIK', color: 0x2563eb, x: 0 },
  { id: 'hazardous', title: 'B3', color: 0xdc2626, x: 3 },
];

export class SortingGame {
  constructor(position) {
    this.position = position;
    this.items = [];
    this.bins = [];
    this.selectedItem = null;
    this.completed = false;
  }

  build() {
    const group = new THREE.Group();
    group.position.set(this.position.x, 0, this.position.z);
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(8, 8.5, 0.25, 32),
      new THREE.MeshStandardMaterial({ color: 0x86a75a, roughness: 0.9 })
    );
    base.position.y = 0.12;
    group.add(base);

    for (const bin of BINS) {
      const binGroup = new THREE.Group();
      binGroup.position.set(bin.x, 0.2, -2);
      const material = new THREE.MeshStandardMaterial({ color: bin.color, roughness: 0.55 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.65, 1.5), material);
      body.position.y = 0.85;
      body.castShadow = true;
      binGroup.add(body);
      binGroup.userData.binCategory = bin.id;
      binGroup.add(this._createLabel(bin.title, bin.color));
      group.add(binGroup);
      this.bins.push(binGroup);
    }

    WASTE.forEach((waste, index) => {
      const mesh = this._createWasteMesh(waste);
      const x = (index % 3) * 2.4 - 2.4;
      const z = 2.5 + Math.floor(index / 3) * 1.6;
      mesh.position.set(x, 0.55, z);
      mesh.userData.waste = waste;
      mesh.castShadow = true;
      group.add(mesh);
      this.items.push({ mesh, waste, sorted: false, baseScale: 1 });
    });

    return {
      mesh: group,
      interactionZone: {
        type: 'sorting',
        x: this.position.x,
        z: this.position.z,
        radius: 12,
        label: 'Laboratorium Pilah Sampah',
        prompt: 'Tekan [E], klik objek sampah, lalu pilih tempat sampah yang sesuai',
      },
    };
  }

  interact() {
    if (this.completed) this.reset();
  }

  handleClick(raycaster) {
    const roots = [...this.items.map((item) => item.mesh), ...this.bins];
    const hits = raycaster.intersectObjects(roots, true);
    for (const hit of hits) {
      let root = hit.object;
      while (root && !root.userData.waste && !root.userData.binCategory) {
        root = root.parent;
      }
      if (root?.userData.waste) {
        const selected = this._selectItem(root);
        if (selected) return selected;
      }
      if (root?.userData.binCategory) return this._sortInto(root.userData.binCategory);
    }
    return null;
  }

  _selectItem(mesh) {
    const item = this.items.find((candidate) => candidate.mesh === mesh);
    if (!item || item.sorted) return null;
    if (this.selectedItem) this.selectedItem.mesh.scale.setScalar(this.selectedItem.baseScale);
    this.selectedItem = item;
    item.mesh.scale.setScalar(1.35);
    return { type: 'selected', name: item.waste.name };
  }

  _sortInto(category) {
    if (!this.selectedItem) return { type: 'select-first' };
    if (this.selectedItem.waste.category !== category) {
      return { type: 'incorrect', name: this.selectedItem.waste.name };
    }

    this.selectedItem.sorted = true;
    this.selectedItem.mesh.visible = false;
    this.selectedItem = null;
    const sortedCount = this.items.filter((item) => item.sorted).length;
    this.completed = sortedCount === this.items.length;
    return { type: 'correct', sortedCount, total: this.items.length, completed: this.completed };
  }

  reset() {
    for (const item of this.items) {
      item.sorted = false;
      item.mesh.visible = true;
      item.mesh.scale.setScalar(item.baseScale);
    }
    this.selectedItem = null;
    this.completed = false;
  }

  _createWasteMesh(waste) {
    let geometry;
    if (waste.shape === 'bottle') {
      geometry = new THREE.CylinderGeometry(0.28, 0.34, 0.95, 12);
    } else if (waste.shape === 'can') {
      geometry = new THREE.CylinderGeometry(0.34, 0.34, 0.7, 16);
    } else if (waste.shape === 'battery') {
      geometry = new THREE.CylinderGeometry(0.27, 0.27, 0.72, 12);
    } else {
      geometry = new THREE.SphereGeometry(0.42, 8, 4);
    }
    const mesh = new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({ color: waste.color, roughness: 0.65 })
    );
    if (waste.shape === 'leaf') mesh.scale.set(1.2, 0.45, 0.7);
    return mesh;
  }

  _createLabel(text, color) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 80;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = `#${color.toString(16).padStart(6, '0')}`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 40);
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true })
    );
    sprite.position.set(0, 2.15, 0.8);
    sprite.scale.set(2, 0.62, 1);
    return sprite;
  }
}
