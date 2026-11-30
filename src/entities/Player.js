import * as THREE from 'three';

export class Player {
  constructor(id, name, spawnPos = { x: 0, y: 0, z: 0 }, appearance = {}) {
    this.id = id;
    this.name = name;
    this.role = appearance.role ?? 'student';
    this.gender = appearance.gender ?? 'male';
    this.score = appearance.score ?? 0;

    this.position = new THREE.Vector3(spawnPos.x, spawnPos.y, spawnPos.z);
    this.rotationY = 0;

    this.isMoving = false;
    this.isSprinting = false;
    this.isCrouching = false;
    this.isGrounded = true;
    this.isRaisingHand = false;
    this.walkCycle = 0;

    this.mesh = new THREE.Group();
    this.mesh.position.copy(this.position);

    this._buildBlockyCharacter(appearance);
    this._buildNameTag();
    this._buildSpeechBubble();
    this._startBlinkLoop();
  }

  _buildBlockyCharacter(app) {
    const isTeacher = this.role === 'teacher';
    const skinColor = app.skinColor ?? 0xf1c27d;
    const shirtColor = app.shirtColor ?? (isTeacher ? 0x1e293b : 0x3b82f6);
    const tieColor = app.tieColor ?? 0xdc2626;
    const pantsColor = app.pantsColor ?? 0x1e293b;
    const hairColor = app.hairColor ?? 0x1f2937;
    const hasTie = app.hasTie ?? isTeacher;
    const hasGlasses = app.hasGlasses ?? isTeacher;
    const charScale = app.scale ?? (isTeacher ? 1.0 : 0.92);

    const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.6 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.5 });
    const tieMat = new THREE.MeshStandardMaterial({ color: tieColor, roughness: 0.4 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.7 });
    const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.8 });
    const glassesMat = new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.5, roughness: 0.2 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111827 });

    this.bodyRoot = new THREE.Group();
    this.bodyRoot.scale.setScalar(charScale);
    this.baseScale = charScale;
    this.mesh.add(this.bodyRoot);

    const legGeo = new THREE.BoxGeometry(0.26, 0.95, 0.28);
    this.leftLegPivot = new THREE.Group();
    this.leftLegPivot.position.set(-0.18, 0.95, 0);
    const leftLeg = new THREE.Mesh(legGeo, pantsMat);
    leftLeg.position.y = -0.475;
    leftLeg.castShadow = true;
    this.leftLegPivot.add(leftLeg);

    this.rightLegPivot = new THREE.Group();
    this.rightLegPivot.position.set(0.18, 0.95, 0);
    const rightLeg = new THREE.Mesh(legGeo, pantsMat);
    rightLeg.position.y = -0.475;
    rightLeg.castShadow = true;
    this.rightLegPivot.add(rightLeg);

    this.bodyRoot.add(this.leftLegPivot, this.rightLegPivot);

    if (!isTeacher && (this.gender === 'female' || this.gender === 'female_hijab')) {
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.48, 0.42), pantsMat);
      skirt.position.set(0, 0.84, 0);
      skirt.castShadow = true;
      this.bodyRoot.add(skirt);
    }

    const torsoGeo = new THREE.BoxGeometry(0.72, 0.95, 0.38);
    const torso = new THREE.Mesh(torsoGeo, shirtMat);
    torso.position.y = 1.425;
    torso.castShadow = true;
    this.bodyRoot.add(torso);

    if (hasTie) {
      const tieGeo = new THREE.BoxGeometry(0.1, 0.55, 0.05);
      const tie = new THREE.Mesh(tieGeo, tieMat);
      tie.position.set(0, 1.52, 0.2);
      this.bodyRoot.add(tie);
    }

    const armGeo = new THREE.BoxGeometry(0.22, 0.85, 0.22);
    this.leftArmPivot = new THREE.Group();
    this.leftArmPivot.position.set(-0.5, 1.82, 0);
    const leftArm = new THREE.Mesh(armGeo, shirtMat);
    leftArm.position.y = -0.38;
    leftArm.castShadow = true;
    this.leftArmPivot.add(leftArm);

    this.rightArmPivot = new THREE.Group();
    this.rightArmPivot.position.set(0.5, 1.82, 0);
    const rightArm = new THREE.Mesh(armGeo, shirtMat);
    rightArm.position.y = -0.38;
    rightArm.castShadow = true;
    this.rightArmPivot.add(rightArm);

    this.bodyRoot.add(this.leftArmPivot, this.rightArmPivot);

    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 2.2, 0);

    const headMesh = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.54, 0.54), skinMat);
    headMesh.castShadow = true;
    this.headGroup.add(headMesh);

    if (!isTeacher && this.gender === 'female_hijab') {
      const hijabMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.72 });
      // Tudung kepala bagian atas, samping, dan belakang (tidak menutupi wajah depan z = +0.27)
      const hijabHood = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.54), hijabMat);
      hijabHood.position.set(0, 0.02, -0.04);
      hijabHood.castShadow = true;

      // Bingkai kerudung rapi di dahi & dagu
      const hijabForehead = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.11, 0.08), hijabMat);
      hijabForehead.position.set(0, 0.24, 0.25);

      const hijabChin = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.1, 0.12), hijabMat);
      hijabChin.position.set(0, -0.25, 0.23);

      // Jilbab menjuntai rapi di bahu & dada
      const hijabShawl = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.34, 0.46), hijabMat);
      hijabShawl.position.set(0, -0.38, -0.01);
      hijabShawl.castShadow = true;

      this.headGroup.add(hijabHood, hijabForehead, hijabChin, hijabShawl);
    } else if (!isTeacher && this.gender === 'female') {
      const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.16, 0.58), hairMat);
      hairTop.position.y = 0.28;
      const backHair = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.76, 0.2), hairMat);
      backHair.position.set(0, -0.1, -0.24);
      this.headGroup.add(hairTop, backHair);
    } else {
      const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.14, 0.58), hairMat);
      hairTop.position.y = 0.28;
      this.headGroup.add(hairTop);
    }

    const eyeGeo = new THREE.BoxGeometry(0.08, 0.08, 0.04);
    this.leftEye = new THREE.Mesh(eyeGeo, eyeMat);
    this.leftEye.position.set(-0.13, 0.03, 0.275);

    this.rightEye = new THREE.Mesh(eyeGeo, eyeMat);
    this.rightEye.position.set(0.13, 0.03, 0.275);
    this.headGroup.add(this.leftEye, this.rightEye);

    if (hasGlasses) {
      const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.03), glassesMat);
      frameL.position.set(-0.13, 0.03, 0.288);
      const frameR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.03), glassesMat);
      frameR.position.set(0.13, 0.03, 0.288);
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.03, 0.03), glassesMat);
      bridge.position.set(0, 0.04, 0.288);
      this.headGroup.add(frameL, frameR, bridge);
    }

    this.bodyRoot.add(this.headGroup);
  }

  _buildNameTag() {
    this.nameCanvas = document.createElement('canvas');
    this.nameCanvas.width = 512;
    this.nameCanvas.height = 128;
    this.nameTexture = new THREE.CanvasTexture(this.nameCanvas);

    const spriteMat = new THREE.SpriteMaterial({ map: this.nameTexture, transparent: true });
    this.nameSprite = new THREE.Sprite(spriteMat);
    this.nameSprite.position.set(0, 2.95, 0);
    this.nameSprite.scale.set(2.6, 0.65, 1);
    this.mesh.add(this.nameSprite);

    this.updateNameTag(this.score);
  }

  updateNameTag(newScore) {
    this.score = newScore;
    const ctx = this.nameCanvas.getContext('2d');
    ctx.clearRect(0, 0, 512, 128);

    ctx.fillStyle = this.role === 'teacher' ? 'rgba(220, 38, 38, 0.88)' : 'rgba(15, 23, 42, 0.82)';
    ctx.beginPath();
    ctx.roundRect(36, 22, 440, 82, 22);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    const label = this.role === 'teacher'
      ? `👨‍🏫 ${this.name} (GURU)`
      : `${this.name} • ⭐${this.score}`;
    ctx.fillText(label, 256, 72);

    this.nameTexture.needsUpdate = true;
  }

  _buildSpeechBubble() {
    this.bubbleCanvas = document.createElement('canvas');
    this.bubbleCanvas.width = 512;
    this.bubbleCanvas.height = 128;
    this.bubbleTexture = new THREE.CanvasTexture(this.bubbleCanvas);

    const mat = new THREE.SpriteMaterial({ map: this.bubbleTexture, transparent: true });
    this.bubbleSprite = new THREE.Sprite(mat);
    this.bubbleSprite.position.set(0, 3.65, 0);
    this.bubbleSprite.scale.set(3.0, 0.75, 1);
    this.bubbleSprite.visible = false;
    this.mesh.add(this.bubbleSprite);
  }

  showSpeechBubble(text) {
    const ctx = this.bubbleCanvas.getContext('2d');
    ctx.clearRect(0, 0, 512, 128);

    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.roundRect(20, 16, 472, 90, 26);
    ctx.fill();

    ctx.fillStyle = '#713f12';
    ctx.font = 'bold 26px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(text, 256, 70);

    this.bubbleTexture.needsUpdate = true;
    this.bubbleSprite.visible = true;

    clearTimeout(this.bubbleTimer);
    this.bubbleTimer = setTimeout(() => {
      this.bubbleSprite.visible = false;
    }, 4500);
  }

  _startBlinkLoop() {
    const blink = () => {
      if (this.leftEye && this.rightEye) {
        this.leftEye.scale.y = 0.1;
        this.rightEye.scale.y = 0.1;
        setTimeout(() => {
          if (this.leftEye && this.rightEye) {
            this.leftEye.scale.y = 1;
            this.rightEye.scale.y = 1;
          }
        }, 140);
      }
      const nextBlink = 2200 + Math.random() * 3000;
      this._blinkTimer = setTimeout(blink, nextBlink);
    };
    this._blinkTimer = setTimeout(blink, 2000);
  }

  updateAnimation(dt) {
    const targetScaleY = (this.isCrouching ? 0.68 : 1.0) * this.baseScale;
    this.bodyRoot.scale.y += (targetScaleY - this.bodyRoot.scale.y) * Math.min(1, dt * 14);

    const lerpRate = Math.min(1, dt * 14);

    if (!this.isGrounded) {
      this.leftLegPivot.rotation.x += (0.18 - this.leftLegPivot.rotation.x) * lerpRate;
      this.rightLegPivot.rotation.x += (-0.12 - this.rightLegPivot.rotation.x) * lerpRate;
      this.leftArmPivot.rotation.x += (-0.32 - this.leftArmPivot.rotation.x) * lerpRate;
      this.rightArmPivot.rotation.x += (this.isRaisingHand ? -Math.PI + 0.3 : -0.32 - this.rightArmPivot.rotation.x) * lerpRate;
    } else if (this.isMoving) {
      const freq = this.isSprinting ? 14 : 9;
      const amp = this.isSprinting ? 0.85 : 0.55;
      this.walkCycle += dt * freq;

      const swing = Math.sin(this.walkCycle) * amp;
      this.leftLegPivot.rotation.x = swing;
      this.rightLegPivot.rotation.x = -swing;
      this.leftArmPivot.rotation.x = -swing * 0.85;
      this.rightArmPivot.rotation.x = this.isRaisingHand ? -Math.PI + 0.3 : swing * 0.85;
    } else {
      this.walkCycle = 0;
      this.leftLegPivot.rotation.x += (0 - this.leftLegPivot.rotation.x) * lerpRate;
      this.rightLegPivot.rotation.x += (0 - this.rightLegPivot.rotation.x) * lerpRate;
      this.leftArmPivot.rotation.x += (0 - this.leftArmPivot.rotation.x) * lerpRate;
      const targetRightArm = this.isRaisingHand ? -Math.PI + 0.3 : 0;
      this.rightArmPivot.rotation.x += (targetRightArm - this.rightArmPivot.rotation.x) * lerpRate;
    }

    this.mesh.position.copy(this.position);
    this.mesh.rotation.y = this.rotationY;
  }
}