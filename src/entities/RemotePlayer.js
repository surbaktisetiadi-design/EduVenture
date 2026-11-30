import { Player } from './Player.js';

export class RemotePlayer extends Player {
  constructor(id, userMeta) {
    super(id, userMeta.name, { x: userMeta.x ?? 0, y: userMeta.y ?? 0, z: userMeta.z ?? 20 }, userMeta);
    this.targetPosition = this.position.clone();
    this.targetRotationY = userMeta.rotY ?? 0;
  }

  applyNetworkState(state) {
    this.targetPosition.set(state.x, state.y, state.z);
    this.targetRotationY = state.rotY;
    this.isMoving = state.isMoving;
    this.isSprinting = state.isSprinting;
    this.isCrouching = state.isCrouching;
    this.isGrounded = state.isGrounded;
    this.isRaisingHand = state.isRaisingHand;
  }

  updateAnimation(dt) {
    this.position.lerp(this.targetPosition, Math.min(1, dt * 14));

    let diff = this.targetRotationY - this.rotationY;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.rotationY += diff * Math.min(1, dt * 14);

    super.updateAnimation(dt);
  }
}
