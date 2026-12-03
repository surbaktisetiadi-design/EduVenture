import * as THREE from 'three';

export class TheaterScreen {
  constructor(position) {
    this.position = position;
    this.canvas = document.createElement('canvas');
    this.canvas.width = 1024;
    this.canvas.height = 512;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this._draw('Layar Presentasi EduVenture', 'Guru dapat menayangkan materi di sini');
  }

  build() {
    const group = new THREE.Group();
    group.position.set(this.position.x, 0, this.position.z);

    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(13, 7.6, 0.62),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 })
    );
    frame.position.set(0, 4.1, 4);
    frame.castShadow = true;
    group.add(frame);

    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(12, 6.6),
      new THREE.MeshBasicMaterial({ map: this.texture, side: THREE.DoubleSide })
    );
    screen.position.set(0, 4.1, 4.33);
    screen.rotation.y = Math.PI;
    group.add(screen);

    const interactionZone = {
      type: 'theater',
      x: this.position.x,
      z: this.position.z + 4,
      radius: 11,
      label: 'Layar Presentasi Amfiteater',
      prompt: 'Tekan [E] untuk membuka presentasi kelas',
    };

    return { mesh: group, interactionZone };
  }

  setPresentation(title, subtitle = 'Materi sedang ditayangkan oleh Guru') {
    this._draw(title, subtitle);
  }

  _draw(title, subtitle) {
    const context = this.canvas.getContext('2d');
    context.fillStyle = '#0f172a';
    context.fillRect(0, 0, this.canvas.width, this.canvas.height);
    const gradient = context.createLinearGradient(0, 0, this.canvas.width, this.canvas.height);
    gradient.addColorStop(0, '#1e3a8a');
    gradient.addColorStop(1, '#0f172a');
    context.fillStyle = gradient;
    context.fillRect(0, 0, this.canvas.width, this.canvas.height);
    context.fillStyle = '#7dd3fc';
    context.font = 'bold 44px sans-serif';
    context.textAlign = 'center';
    context.fillText('🎓 EDUVENTURE CLASSROOM', 512, 130);
    context.fillStyle = '#ffffff';
    context.font = 'bold 48px sans-serif';
    context.fillText(String(title).slice(0, 55), 512, 265);
    context.fillStyle = '#cbd5e1';
    context.font = '28px sans-serif';
    context.fillText(String(subtitle).slice(0, 80), 512, 335);
    this.texture.needsUpdate = true;
  }
}
