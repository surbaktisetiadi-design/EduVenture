import { Player } from './Player.js';

export class NPC extends Player {
  constructor(cfg) {
    super(cfg.id, cfg.name, cfg.position, {
      role: 'npc',
      gender: cfg.gender ?? 'male',
      shirtColor: cfg.shirtColor,
      pantsColor: cfg.pantsColor,
      hairColor: cfg.hairColor,
      scale: cfg.scale ?? 0.9,
      hasTie: cfg.id === 'npc-guide',
      hasGlasses: cfg.id === 'npc-guide',
    });

    const ctx = this.nameCanvas.getContext('2d');
    ctx.clearRect(0, 0, 512, 128);
    ctx.fillStyle = 'rgba(15, 118, 110, 0.85)';
    ctx.beginPath();
    ctx.roundRect(40, 24, 432, 76, 20);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(cfg.name, 256, 70);
    this.nameTexture.needsUpdate = true;

    this.dialog = cfg.dialog;
    this.patrol = cfg.patrol || [];
    this.patrolIndex = 0;
    this.walkSpeed = 1.9;
    this.pauseTimer = 0;
  }

  updateNPC(dt, playerPos) {
    const distToPlayer = Math.hypot(
      playerPos.x - this.position.x,
      playerPos.z - this.position.z
    );

    if (distToPlayer < 4.0 || this.patrol.length < 2) {
      this.isMoving = false;
      if (distToPlayer < 6.0) {
        const targetYaw = Math.atan2(
          playerPos.x - this.position.x,
          playerPos.z - this.position.z
        );
        let diff = targetYaw - this.rotationY;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.rotationY += diff * Math.min(1, dt * 6);
      }
    } else if (this.pauseTimer > 0) {
      this.pauseTimer -= dt;
      this.isMoving = false;
    } else {
      const target = this.patrol[this.patrolIndex];
      const dx = target.x - this.position.x;
      const dz = target.z - this.position.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 0.35) {
        this.patrolIndex = (this.patrolIndex + 1) % this.patrol.length;
        this.pauseTimer = 1.2 + Math.random() * 1.4;
        this.isMoving = false;
      } else {
        this.isMoving = true;
        const step = Math.min(dist, this.walkSpeed * dt);
        this.position.x += (dx / dist) * step;
        this.position.z += (dz / dist) * step;

        const targetYaw = Math.atan2(dx, dz);
        let diff = targetYaw - this.rotationY;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.rotationY += diff * Math.min(1, dt * 8);
      }
    }

    this.updateAnimation(dt);
  }
}
