import * as THREE from 'three';
import { gameConfig } from '../config/gameConfig.js';

export class CameraController {
  constructor(camera, targetPlayer, input, cameraObstacles = []) {
    this.camera = camera;
    this.target = targetPlayer;
    this.input = input;
    this.cameraObstacles = cameraObstacles;

    this.yaw = 0;
    this.pitch = 0.18;
    this.currentPos = new THREE.Vector3();
    this.currentLookAt = new THREE.Vector3();
    this.initialized = false;
    this.focusTarget = null;
    this.focusOffset = null;

    this.raycaster = new THREE.Raycaster();
  }

  update(dt) {
    const sensitivity = 0.0028;
    this.yaw -= this.input.lookDelta.x * sensitivity;
    this.pitch += this.input.lookDelta.y * sensitivity;

    this.pitch = THREE.MathUtils.clamp(
      this.pitch,
      gameConfig.camera.minPitch,
      gameConfig.camera.maxPitch
    );

    const cfg = gameConfig.camera;
    const headHeight = this.target.isCrouching ? cfg.heightOffset * 0.72 : cfg.heightOffset;

    const rightVec = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const pivot = new THREE.Vector3(
      this.target.position.x,
      this.target.position.y + headHeight,
      this.target.position.z
    ).addScaledVector(rightVec, cfg.shoulderOffset);

    const horizontalDist = cfg.distance * Math.cos(this.pitch);
    const verticalDist = cfg.distance * Math.sin(this.pitch);

    const idealOffset = new THREE.Vector3(
      Math.sin(this.yaw) * horizontalDist,
      verticalDist,
      Math.cos(this.yaw) * horizontalDist
    );

    let allowedDist = idealOffset.length();
    if (this.cameraObstacles.length > 0 && allowedDist > 0.01) {
      const rayDir = idealOffset.clone().normalize();
      this.raycaster.set(pivot, rayDir);
      this.raycaster.near = 0.1;
      this.raycaster.far = allowedDist;

      const hits = this.raycaster.intersectObjects(this.cameraObstacles, true);
      if (hits.length > 0) {
        allowedDist = Math.max(cfg.minDistance, hits[0].distance - 0.35);
      }
    }

    const desiredPos = pivot
      .clone()
      .addScaledVector(idealOffset.normalize(), allowedDist);

    if (desiredPos.y < 0.45) {
      desiredPos.y = 0.45;
    }

    const lookTarget = new THREE.Vector3(
      pivot.x - Math.sin(this.yaw) * 6,
      pivot.y - Math.sin(this.pitch) * 3,
      pivot.z - Math.cos(this.yaw) * 6
    );

    if (!this.initialized) {
      this.currentPos.copy(desiredPos);
      this.currentLookAt.copy(lookTarget);
      this.initialized = true;
    } else {
      const alpha = Math.min(1, dt * cfg.smoothFactor);
      this.currentPos.lerp(desiredPos, alpha);
      this.currentLookAt.lerp(lookTarget, alpha);
    }

    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLookAt);
    if (this.focusTarget && this.focusOffset) {
      const focusedPosition = this.focusTarget.clone().add(this.focusOffset);
      this.camera.position.lerp(focusedPosition, Math.min(1, dt * 5));
      this.camera.lookAt(this.focusTarget);
    }
  }

  focusOn(position, distance = 3.2) {
    this.focusTarget = position.clone();
    const direction = this.camera.position.clone().sub(this.focusTarget);
    if (direction.lengthSq() < 0.001) direction.set(0, 0.5, 1);
    this.focusOffset = direction.normalize().multiplyScalar(distance);
  }

  clearFocus() {
    this.focusTarget = null;
    this.focusOffset = null;
  }
}
