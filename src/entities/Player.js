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
    this.accessoryId = null;
    this.accessoryMount = new THREE.Group();
    this.accessoryMount.position.y = 0.34;
    this.headGroup.add(this.accessoryMount);
    this.equipAccessory(appearance.accessory || null);
    this._buildNameTag();
    this._buildSpeechBubble();
    this._startBlinkLoop();
  }

  _buildBlockyCharacter(app) {
    const isTeacher = this.role === 'teacher';
    const skinColor = app.skinColor ?? 0xc68642;
    const shirtColor = app.shirtColor ?? (isTeacher ? 0xc2a36b : 0xf8fafc);
    const uniformTieColors = { smp: 0x1e3a8a, sma: 0x475569, pramuka: 0x78350f };
    const tieColor = app.tieColor ?? (
      isTeacher ? 0x5b4636 : uniformTieColors[app.uniform] ?? 0xb91c1c
    );
    const pantsColor = app.pantsColor ?? (isTeacher ? 0x6b4f35 : 0xb91c1c);
    const hairColor = app.hairColor ?? 0x1f2937;
    const hasTie = app.hasTie ?? (!isTeacher && app.uniform !== 'pramuka');
    const hasGlasses = app.hasGlasses ?? isTeacher;
    const charScale = app.scale ?? (isTeacher ? 1.0 : 0.92);

    const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.6 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.5 });
    const tieMat = new THREE.MeshStandardMaterial({ color: tieColor, roughness: 0.4 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.7 });
    const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.8 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0x171717, roughness: 0.82 });
    const detailMat = new THREE.MeshStandardMaterial({
      color: isTeacher ? 0x8b6a3e : 0xb91c1c,
      roughness: 0.65,
    });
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
    const leftShoe = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.42), shoeMat);
    leftShoe.position.set(0, -0.87, 0.07);
    leftShoe.castShadow = true;
    this.leftLegPivot.add(leftLeg, leftShoe);

    this.rightLegPivot = new THREE.Group();
    this.rightLegPivot.position.set(0.18, 0.95, 0);
    const rightLeg = new THREE.Mesh(legGeo, pantsMat);
    rightLeg.position.y = -0.475;
    rightLeg.castShadow = true;
    const rightShoe = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.42), shoeMat);
    rightShoe.position.set(0, -0.87, 0.07);
    rightShoe.castShadow = true;
    this.rightLegPivot.add(rightLeg, rightShoe);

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

    const collarGeo = new THREE.BoxGeometry(0.2, 0.1, 0.07);
    const collarLeft = new THREE.Mesh(collarGeo, shirtMat);
    collarLeft.position.set(-0.09, 1.84, 0.2);
    collarLeft.rotation.z = -0.35;
    const collarRight = new THREE.Mesh(collarGeo, shirtMat);
    collarRight.position.set(0.09, 1.84, 0.2);
    collarRight.rotation.z = 0.35;
    this.bodyRoot.add(collarLeft, collarRight);

    for (const x of [-0.22, 0.22]) {
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.035), shirtMat);
      pocket.position.set(x, 1.53, 0.207);
      this.bodyRoot.add(pocket);
    }

    const buttonMat = new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.55 });
    for (const y of [1.68, 1.52, 1.36, 1.2]) {
      const button = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), buttonMat);
      button.position.set(0, y, 0.213);
      this.bodyRoot.add(button);
    }

    const flagRed = new THREE.Mesh(
      new THREE.BoxGeometry(0.13, 0.045, 0.025),
      new THREE.MeshBasicMaterial({ color: 0xce1126 })
    );
    const flagWhite = new THREE.Mesh(
      new THREE.BoxGeometry(0.13, 0.045, 0.025),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    flagRed.position.set(0.23, 1.73, 0.22);
    flagWhite.position.set(0.23, 1.685, 0.22);
    this.bodyRoot.add(flagRed, flagWhite);

    if (isTeacher) {
      for (const x of [-0.38, 0.38]) {
        const epaulette = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.24), shirtMat);
        epaulette.position.set(x, 1.86, 0);
        this.bodyRoot.add(epaulette);
      }

      const nameBadge = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.07, 0.035), detailMat);
      nameBadge.position.set(-0.22, 1.72, 0.22);
      this.bodyRoot.add(nameBadge);
    }

    const sleeveGeo = new THREE.BoxGeometry(0.22, 0.48, 0.22);
    const forearmGeo = new THREE.BoxGeometry(0.17, 0.36, 0.18);
    this.leftArmPivot = new THREE.Group();
    this.leftArmPivot.position.set(-0.5, 1.82, 0);
    const leftSleeve = new THREE.Mesh(sleeveGeo, shirtMat);
    leftSleeve.position.y = -0.12;
    leftSleeve.castShadow = true;
    const leftForearm = new THREE.Mesh(forearmGeo, skinMat);
    leftForearm.position.y = -0.54;
    const leftHand = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.18), skinMat);
    leftHand.position.y = -0.79;
    this.leftArmPivot.add(leftSleeve, leftForearm, leftHand);

    this.rightArmPivot = new THREE.Group();
    this.rightArmPivot.position.set(0.5, 1.82, 0);
    const rightSleeve = new THREE.Mesh(sleeveGeo, shirtMat);
    rightSleeve.position.y = -0.12;
    rightSleeve.castShadow = true;
    const rightForearm = new THREE.Mesh(forearmGeo, skinMat);
    rightForearm.position.y = -0.54;
    const rightHand = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.18), skinMat);
    rightHand.position.y = -0.79;
    this.rightArmPivot.add(rightSleeve, rightForearm, rightHand);

    this.bodyRoot.add(this.leftArmPivot, this.rightArmPivot);

    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 2.2, 0);

    const headMesh = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.54, 0.54), skinMat);
    headMesh.castShadow = true;
    this.headGroup.add(headMesh);

    if (!isTeacher && this.gender === 'female_hijab') {
      const hijabMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.72 });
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

  equipAccessory(accessoryId) {
    if (this.accessoryId === accessoryId) return;
    for (const child of [...this.accessoryMount.children]) {
      this.accessoryMount.remove(child);
      child.geometry?.dispose();
      if (Array.isArray(child.material)) child.material.forEach((material) => material.dispose());
      else child.material?.dispose();
    }
    this.accessoryId = accessoryId || null;
    if (!this.accessoryId) return;

    const gold = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.55, roughness: 0.32 });
    if (this.accessoryId === 'graduation_cap') {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.09, 0.72), new THREE.MeshStandardMaterial({ color: 0x111827 }));
      cap.position.y = 0.08;
      const tassel = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.3, 6), gold);
      tassel.position.set(0.22, -0.02, 0.18);
      this.accessoryMount.add(cap, tassel);
    } else if (this.accessoryId === 'astronaut_helmet') {
      const helmet = new THREE.Mesh(
        new THREE.SphereGeometry(0.39, 20, 14),
        new THREE.MeshStandardMaterial({
          color: 0x7dd3fc,
          metalness: 0.35,
          roughness: 0.2,
          transparent: true,
          opacity: 0.5,
          depthWrite: false,
        })
      );
      helmet.position.y = 0.01;
      this.accessoryMount.add(helmet);
    } else if (this.accessoryId === 'champion_crown') {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.12, 8), gold);
      band.position.y = -0.02;
      const points = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.38, 5), gold);
      points.position.y = 0.2;
      this.accessoryMount.add(band, points);
    }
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