import * as THREE from 'three';
import { gameConfig } from '../config/gameConfig.js';
import { Player } from './Player.js';

export class LocalPlayer extends Player {
  constructor(id, name, spawnPos, worldData, appearance = {}) {
    super(id, name, spawnPos, appearance);
    this.worldData = worldData;

    this.velocity = new THREE.Vector3();
    this.isGrounded = false;
    this.radius = gameConfig.player.radius;
  }

  applyMovement(moveDir, speed, jump, crouch, dt) {
    this.isCrouching = crouch;
    this.isMoving = moveDir.lengthSq() > 0.001;

    this.velocity.x = moveDir.x * speed;
    this.velocity.z = moveDir.z * speed;

    if (this.isMoving) {
      const targetYaw = Math.atan2(moveDir.x, moveDir.z);
      let diff = targetYaw - this.rotationY;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.rotationY += diff * Math.min(1, dt * 14);
    }

    if (jump && this.isGrounded) {
      this.velocity.y = gameConfig.player.jumpForce;
      this.isGrounded = false;
    }

    this.velocity.y -= gameConfig.player.gravity * dt;

    this.position.x += this.velocity.x * dt;
    this.position.z += this.velocity.z * dt;
    this._resolveHorizontalCollisions();

    // Batas eksplorasi di dalam pagar selatan dan sabuk hutan keliling
    this.position.x = THREE.MathUtils.clamp(this.position.x, -45, 45);
    this.position.z = THREE.MathUtils.clamp(this.position.z, -44, 34);

    const prevY = this.position.y;
    this.position.y += this.velocity.y * dt;

    const floorY = this._getWalkableFloorY(this.position.x, prevY, this.position.z);

    if (this.position.y <= floorY) {
      if (floorY > prevY && this.velocity.y <= 0.1) {
        this.position.y = THREE.MathUtils.lerp(prevY, floorY, Math.min(1, dt * 22));
        if (Math.abs(floorY - this.position.y) < 0.03) {
          this.position.y = floorY;
        }
      } else {
        this.position.y = floorY;
      }
      this.velocity.y = 0;
      this.isGrounded = true;
    } else {
      this.isGrounded = false;
    }
  }

  _resolveHorizontalCollisions() {
    const stepClearance = 0.58;
    const playerBottom = this.position.y + stepClearance;
    const playerTop = this.position.y + (this.isCrouching ? 1.6 : 2.35);

    for (let iter = 0; iter < 2; iter++) {
      for (const col of this.worldData.colliders) {
        if (playerTop <= col.minY || playerBottom >= col.maxY) continue;

        if (col.type === 'cylinder') {
          const dx = this.position.x - col.x;
          const dz = this.position.z - col.z;
          const distSq = dx * dx + dz * dz;
          const minDist = this.radius + col.radius;
          if (distSq < minDist * minDist) {
            const dist = Math.sqrt(distSq) || 0.0001;
            const overlap = minDist - dist;
            this.position.x += (dx / dist) * overlap;
            this.position.z += (dz / dist) * overlap;
          }
          continue;
        }

        const closestX = THREE.MathUtils.clamp(this.position.x, col.minX, col.maxX);
        const closestZ = THREE.MathUtils.clamp(this.position.z, col.minZ, col.maxZ);
        const dx = this.position.x - closestX;
        const dz = this.position.z - closestZ;
        const distSq = dx * dx + dz * dz;

        if (distSq < this.radius * this.radius) {
          if (distSq > 0.00001) {
            const dist = Math.sqrt(distSq);
            const overlap = this.radius - dist;
            this.position.x += (dx / dist) * overlap;
            this.position.z += (dz / dist) * overlap;
          } else {
            const penLeft = Math.abs(this.position.x - col.minX);
            const penRight = Math.abs(col.maxX - this.position.x);
            const penBack = Math.abs(this.position.z - col.minZ);
            const penFront = Math.abs(col.maxZ - this.position.z);
            const minPen = Math.min(penLeft, penRight, penBack, penFront);
            if (minPen === penLeft) this.position.x = col.minX - this.radius;
            else if (minPen === penRight) this.position.x = col.maxX + this.radius;
            else if (minPen === penBack) this.position.z = col.minZ - this.radius;
            else this.position.z = col.maxZ + this.radius;
          }
        }
      }
    }
  }

  _getWalkableFloorY(x, refY, z) {
    let highestFloor = 0;
    const stepAllowance = 0.65;

    for (const floor of this.worldData.walkableFloors) {
      let inside = false;

      if (floor.type === 'cylinder') {
        const dx = x - floor.x;
        const dz = z - floor.z;
        const r = floor.radius + this.radius * 0.45;
        inside = dx * dx + dz * dz <= r * r;
      } else {
        inside =
          x >= floor.minX - this.radius * 0.4 &&
          x <= floor.maxX + this.radius * 0.4 &&
          z >= floor.minZ - this.radius * 0.4 &&
          z <= floor.maxZ + this.radius * 0.4;
      }

      if (inside && floor.topY <= refY + stepAllowance && floor.topY > highestFloor) {
        highestFloor = floor.topY;
      }
    }

    return highestFloor;
  }

  getNetworkState() {
    return {
      x: Number(this.position.x.toFixed(2)),
      y: Number(this.position.y.toFixed(2)),
      z: Number(this.position.z.toFixed(2)),
      rotY: Number(this.rotationY.toFixed(2)),
      isMoving: this.isMoving,
      isSprinting: this.isSprinting,
      isCrouching: this.isCrouching,
      isGrounded: this.isGrounded,
      isRaisingHand: this.isRaisingHand,
    };
  }
}
