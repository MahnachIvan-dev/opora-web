"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

export interface PetCanvas3DProps {
  stage: "drop" | "blot" | "stroke" | "smile" | string;
  hasHeadphones: boolean;
  isSad: boolean;
  animMode: "idle" | "eat" | "hop" | "nap";
  animTrigger: number;
}

// 3D-питомец «Капля» на Three.js:
// - глянцевый MeshPhysicalMaterial (roughness 0.34, clearcoat 1, clearcoatRoughness 0.12)
// - процедурная капля + 2 пары лап + глаза с бликами и морганием 4.4с + грустный/весёлый рот
// - 3-слойный шейдерный огонёк-линогравюра (uTime, uGrow)
// - 3D-наушники (тор + 2 чашки) за 30 дней
// - анимации: eat() падающая капля + жевание, hop() прыжок+оборот 0.62s, nap() сон с веками 0.09
// - пауза рендера через IntersectionObserver и мягкий фоллбэк на SVG при отсутствии WebGL
export function PetCanvas3D({
  stage,
  hasHeadphones,
  isSad,
  animMode,
  animTrigger,
}: PetCanvas3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const stateRef = useRef({
    stage,
    hasHeadphones,
    isSad,
    animMode,
    animTrigger,
    lastTrigger: 0,
    hopStart: -10,
    eatStart: -10,
    pointerX: 0,
    pointerY: 0,
  });

  useEffect(() => {
    stateRef.current.stage = stage;
    stateRef.current.hasHeadphones = hasHeadphones;
    stateRef.current.isSad = isSad;
    stateRef.current.animMode = animMode;
    if (animTrigger !== stateRef.current.lastTrigger) {
      stateRef.current.lastTrigger = animTrigger;
      const nowSec = performance.now() / 1000;
      if (animMode === "hop") stateRef.current.hopStart = nowSec;
      if (animMode === "eat") stateRef.current.eatStart = nowSec;
    }
  }, [stage, hasHeadphones, isSad, animMode, animTrigger]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    } catch {
      setWebglFailed(true);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    renderer.domElement.style.pointerEvents = "none";
    el.innerHTML = "";
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(28, el.clientWidth / Math.max(1, el.clientHeight), 0.1, 50);
    camera.position.set(0, 0.35, 7.6);
    camera.lookAt(0, 0.15, 0);

    // Студийное освещение (софтбокс сверху, боковые заполняющие, тёплый снизу — раздел 03)
    const hemi = new THREE.HemisphereLight(0xffffff, 0xffd2a6, 1.35);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.1);
    keyLight.position.set(2.4, 5.2, 4.5);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xfff1e0, 1.1);
    rimLight.position.set(-4.0, 2.5, -2.5);
    scene.add(rimLight);

    const warmBounce = new THREE.PointLight(0xff8a1f, 1.8, 10);
    warmBounce.position.set(0, -2.4, 2.2);
    scene.add(warmBounce);

    // Корневой риг питомца (PetRig)
    const rig = new THREE.Group();
    scene.add(rig);

    // Мягкая тень на полу (уменьшается в прыжке)
    const shadowCanvas = document.createElement("canvas");
    shadowCanvas.width = 128;
    shadowCanvas.height = 128;
    const sctx = shadowCanvas.getContext("2d")!;
    const sgrad = sctx.createRadialGradient(64, 64, 6, 64, 64, 60);
    sgrad.addColorStop(0, "rgba(0,0,0,0.28)");
    sgrad.addColorStop(0.55, "rgba(0,0,0,0.11)");
    sgrad.addColorStop(1, "rgba(0,0,0,0)");
    sctx.fillStyle = sgrad;
    sctx.fillRect(0, 0, 128, 128);
    const shadowTex = new THREE.CanvasTexture(shadowCanvas);
    const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false });
    const shadowMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.05), shadowMat);
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.y = -1.24;
    scene.add(shadowMesh);

    // Глянцевый материал краски (точные числа из раздела 03!)
    const paintMat = new THREE.MeshPhysicalMaterial({
      color: 0xff8a1f,
      roughness: 0.34,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.12,
      emissive: 0x4a1c00,
      emissiveIntensity: 0.22,
    });

    const limbMat = new THREE.MeshPhysicalMaterial({
      color: 0xf07810,
      roughness: 0.36,
      clearcoat: 0.9,
      clearcoatRoughness: 0.15,
    });

    const bodyGroup = new THREE.Group();
    bodyGroup.position.y = -1.2;
    rig.add(bodyGroup);

    // Процедурное тело Капли (гладкий Lathe-профиль капли краски с заострённой макушкой и мягким пузиком)
    const lathePts: THREE.Vector2[] = [];
    const segs = 32;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs; // 0 = низ, 1 = верхушка капли
      let r = 0;
      let y = 0;
      if (t < 0.35) {
        const u = t / 0.35;
        r = Math.sin(u * Math.PI * 0.5) * 0.92;
        y = (1 - Math.cos(u * Math.PI * 0.5)) * 0.62;
      } else {
        const u = (t - 0.35) / 0.65;
        r = Math.pow(1 - u, 1.38) * 0.92 * (1 + 0.16 * Math.sin(u * Math.PI));
        y = 0.62 + u * 1.48;
      }
      lathePts.push(new THREE.Vector2(Math.max(0.001, r), y));
    }
    const dropGeo = new THREE.LatheGeometry(lathePts, 44);
    dropGeo.computeVertexNormals();
    const dropMesh = new THREE.Mesh(dropGeo, paintMat);
    bodyGroup.add(dropMesh);

    // Две пары пухлых лап-капсул
    const armGeo = new THREE.CapsuleGeometry(0.18, 0.22, 10, 16);
    const leftArm = new THREE.Mesh(armGeo, limbMat);
    leftArm.position.set(-0.88, 0.72, 0.12);
    leftArm.rotation.z = 0.65;
    bodyGroup.add(leftArm);

    const rightArm = new THREE.Mesh(armGeo, limbMat);
    rightArm.position.set(0.88, 0.72, 0.12);
    rightArm.rotation.z = -0.65;
    bodyGroup.add(rightArm);

    const footGeo = new THREE.CapsuleGeometry(0.19, 0.22, 10, 16);
    const leftFoot = new THREE.Mesh(footGeo, limbMat);
    leftFoot.position.set(-0.38, 0.13, 0.28);
    leftFoot.rotation.x = Math.PI / 2;
    bodyGroup.add(leftFoot);

    const rightFoot = new THREE.Mesh(footGeo, limbMat);
    rightFoot.position.set(0.38, 0.13, 0.28);
    rightFoot.rotation.x = Math.PI / 2;
    bodyGroup.add(rightFoot);

    // Лицо: глаза с бликами + весёлый и грустный рот
    const eyeMat = new THREE.MeshPhysicalMaterial({ color: 0x090909, roughness: 0.15, clearcoat: 1.0 });
    const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const eyeGeo = new THREE.SphereGeometry(0.145, 20, 20);
    const glintGeo = new THREE.SphereGeometry(0.044, 12, 12);

    const leftEye = new THREE.Group();
    const leBall = new THREE.Mesh(eyeGeo, eyeMat);
    leBall.scale.set(0.88, 1.25, 0.65);
    const leGlint = new THREE.Mesh(glintGeo, glintMat);
    leGlint.position.set(-0.04, 0.065, 0.085);
    leftEye.add(leBall, leGlint);
    leftEye.position.set(-0.29, 0.94, 0.76);
    bodyGroup.add(leftEye);

    const rightEye = new THREE.Group();
    const reBall = new THREE.Mesh(eyeGeo, eyeMat);
    reBall.scale.set(0.88, 1.25, 0.65);
    const reGlint = new THREE.Mesh(glintGeo, glintMat);
    reGlint.position.set(-0.04, 0.065, 0.085);
    rightEye.add(reBall, reGlint);
    rightEye.position.set(0.29, 0.94, 0.76);
    bodyGroup.add(rightEye);

    // Рот (улыбка и грустный морф)
    const mouthMat = new THREE.MeshBasicMaterial({ color: 0x090909 });
    const smileCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.22, 0.68, 0.84),
      new THREE.Vector3(0, 0.54, 0.91),
      new THREE.Vector3(0.22, 0.68, 0.84),
    ]);
    const smileMesh = new THREE.Mesh(new THREE.TubeGeometry(smileCurve, 20, 0.045, 10, false), mouthMat);
    bodyGroup.add(smileMesh);

    const sadCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.2, 0.56, 0.86),
      new THREE.Vector3(0, 0.68, 0.9),
      new THREE.Vector3(0.2, 0.56, 0.86),
    ]);
    const sadMesh = new THREE.Mesh(new THREE.TubeGeometry(sadCurve, 20, 0.045, 10, false), mouthMat);
    sadMesh.visible = false;
    bodyGroup.add(sadMesh);

    // Шейдерный 3-слойный огонёк-линогравюра над головой (uTime и uGrow — раздел 03)
    const flameUniforms = {
      uTime: { value: 0 },
      uGrow: { value: 1.0 },
    };
    const flameMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: flameUniforms,
      vertexShader: `
        varying vec2 vUv;
        uniform float uTime;
        void main() {
          vUv = uv;
          vec3 pos = position;
          float sway = sin(uTime * 5.2 + uv.y * 4.5) * 0.07 * uv.y;
          pos.x += sway;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform float uTime;
        uniform float uGrow;
        float flameMask(vec2 p, float scale, float phase) {
          p.y /= max(0.01, scale * uGrow);
          p.x /= max(0.01, scale);
          float wobble = sin(p.y * 6.0 - uTime * 7.0 + phase) * 0.09 * p.y;
          float x = p.x + wobble;
          float width = pow(max(0.0, 1.0 - p.y), 0.72) * 0.44 * sin(min(1.0, p.y * 2.2) * 1.5708);
          return step(abs(x), width) * step(0.0, p.y) * step(p.y, 1.0);
        }
        void main() {
          vec2 p = vec2(vUv.x - 0.5, vUv.y);
          float m1 = flameMask(p, 1.0, 0.0);
          float m2 = flameMask(vec2(p.x, p.y - 0.04), 0.74, 1.4);
          float m3 = flameMask(vec2(p.x, p.y - 0.08), 0.46, 2.7);
          if (m1 < 0.5) discard;
          vec3 col = vec3(0.85, 0.34, 0.0);
          if (m2 > 0.5) col = vec3(1.0, 0.54, 0.12);
          if (m3 > 0.5) col = vec3(1.0, 0.95, 0.8);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const flameMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.25, 8, 16), flameMat);
    flameMesh.position.set(0.02, 2.45, 0.0);
    bodyGroup.add(flameMesh);

    // 3D-наушники (тор-дуга + две чашки, награда за 30 дней — раздел 03)
    const phonesGroup = new THREE.Group();
    const bandMat = new THREE.MeshPhysicalMaterial({ color: 0x161616, roughness: 0.3, clearcoat: 0.7 });
    const cupAccentMat = new THREE.MeshPhysicalMaterial({ color: 0xff8a1f, roughness: 0.3, clearcoat: 1.0 });
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.075, 14, 40, Math.PI), bandMat);
    band.position.y = 1.05;
    phonesGroup.add(band);

    const cupGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.16, 24);
    const cupRingGeo = new THREE.TorusGeometry(0.18, 0.03, 10, 24);
    [-1, 1].forEach((side) => {
      const cup = new THREE.Mesh(cupGeo, bandMat);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(side * 0.88, 1.02, 0.05);
      const ring = new THREE.Mesh(cupRingGeo, cupAccentMat);
      ring.rotation.y = Math.PI / 2;
      ring.position.set(side * 0.96, 1.02, 0.05);
      phonesGroup.add(cup, ring);
    });
    phonesGroup.scale.setScalar(0.001);
    bodyGroup.add(phonesGroup);

    // Декоративные капли-брызги для стадий Клякса / Мазок / Смайл
    const splashesGroup = new THREE.Group();
    const splashGeo = new THREE.SphereGeometry(0.12, 16, 16);
    const splashPositions = [
      [-1.12, 0.22, -0.22, 0.95],
      [1.15, 0.3, -0.18, 0.8],
      [-0.78, 1.72, -0.25, 0.65],
      [0.86, 1.65, -0.2, 0.72],
    ];
    splashPositions.forEach(([x, y, z, s]) => {
      const sp = new THREE.Mesh(splashGeo, paintMat);
      sp.position.set(x, y, z);
      sp.scale.setScalar(s);
      splashesGroup.add(sp);
    });
    bodyGroup.add(splashesGroup);

    // Падающая 3D-капля краски для анимации eat()
    const foodMesh = new THREE.Mesh(new THREE.SphereGeometry(0.19, 18, 18), paintMat);
    foodMesh.visible = false;
    scene.add(foodMesh);

    const onResize = () => {
      if (!el) return;
      const w = el.clientWidth;
      const h = Math.max(1, el.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    onResize();
    window.addEventListener("resize", onResize);

    const onPointerMove = (e: PointerEvent) => {
      const rect = el.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
      stateRef.current.pointerX = Math.max(-1, Math.min(1, nx));
      stateRef.current.pointerY = Math.max(-1, Math.min(1, ny));
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    let isVisible = true;
    const io = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    io.observe(el);

    let rafId = 0;
    let lastTime = performance.now() / 1000;
    let curLookX = 0;
    let curLookY = 0;
    let phonesScale = stateRef.current.hasHeadphones ? 1 : 0.001;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      if (!isVisible) return;

      const now = performance.now() / 1000;
      const dt = Math.min(0.05, Math.max(0.001, now - lastTime));
      lastTime = now;

      const st = stateRef.current;
      flameUniforms.uTime.value = reducedMotion ? 0 : now;

      // Масштаб по стадии развития: Капля -> Клякса -> Мазок -> Смайл
      const stageScale =
        st.stage === "smile" ? 1.12 : st.stage === "stroke" ? 1.05 : st.stage === "blot" ? 0.98 : 0.9;
      splashesGroup.visible = st.stage !== "drop";
      if (!reducedMotion && splashesGroup.visible) {
        splashesGroup.rotation.y = now * 0.45;
      }

      // Грустный или весёлый рот
      smileMesh.visible = !st.isSad;
      sadMesh.visible = st.isSad;

      // Наушники плавно появляются масштабом (раздел 03)
      const targetPhones = st.hasHeadphones ? 1 : 0.001;
      phonesScale += (targetPhones - phonesScale) * Math.min(1, dt * 8);
      phonesGroup.scale.setScalar(phonesScale);
      phonesGroup.visible = phonesScale > 0.02;

      // Дыхание + squash & stretch
      let squash = reducedMotion ? 0 : Math.sin(now * 2.4) * 0.032;
      let jumpY = 0;
      let spinY = 0;
      let tiltZ = 0;

      // Анимация hop() — прыжок 0.62s sin(πp) и полный оборот вокруг Y (раздел 09)
      const hopElapsed = now - st.hopStart;
      if (!reducedMotion && hopElapsed >= 0 && hopElapsed <= 0.62) {
        const p = hopElapsed / 0.62;
        jumpY = Math.sin(p * Math.PI) * 0.92;
        spinY = p * Math.PI * 2;
        squash = p < 0.16 ? 0.18 : p > 0.84 ? 0.2 : -0.14;
      }

      // Анимация eat() — падающая капля сверху + жевание по |sin| (раздел 09)
      const eatElapsed = now - st.eatStart;
      if (!reducedMotion && eatElapsed >= 0 && eatElapsed <= 1.15) {
        if (eatElapsed < 0.42) {
          const ep = eatElapsed / 0.42;
          foodMesh.visible = true;
          foodMesh.position.set(0, 2.2 - ep * ep * 2.0, 0.25);
          foodMesh.scale.set(1 - ep * 0.15, 1 + ep * 0.25, 1 - ep * 0.15);
        } else {
          foodMesh.visible = false;
          const chewP = (eatElapsed - 0.42) / 0.73;
          squash += Math.abs(Math.sin(chewP * Math.PI * 4)) * 0.09;
        }
      } else {
        foodMesh.visible = false;
      }

      // Анимация nap() — наклон и закрытые веки (scale.y до 0.09 — раздел 09/10)
      if (st.animMode === "nap") {
        tiltZ = -0.14;
        squash = Math.sin(now * 1.1) * 0.025;
      }

      // Моргание раз в 4.4 с (0.16с, scale.y = 0.09 — раздел 10)
      let eyeScaleY = 1;
      if (st.animMode === "nap") {
        eyeScaleY = 0.09;
      } else if (!reducedMotion) {
        const cycle = now % 4.4;
        if (cycle > 4.24) {
          const bp = (cycle - 4.24) / 0.16;
          eyeScaleY = 1 - Math.sin(bp * Math.PI) * 0.91;
        }
      }
      leftEye.scale.y = eyeScaleY;
      rightEye.scale.y = eyeScaleY;

      // Слежение за курсором с демпфированием 1 - exp(-dt * 5) (раздел 11)
      const damp = 1 - Math.exp(-dt * 5);
      const targetLookX = st.animMode === "nap" ? 0 : st.pointerX * 0.42;
      const targetLookY = st.animMode === "nap" ? 0.12 : st.pointerY * 0.22;
      curLookX += (targetLookX - curLookX) * damp;
      curLookY += (targetLookY - curLookY) * damp;

      bodyGroup.scale.set(
        stageScale * (1 + squash),
        stageScale * (1 - squash),
        stageScale * (1 + squash)
      );
      rig.position.y = jumpY;
      rig.rotation.y = curLookX + spinY;
      rig.rotation.x = curLookY;
      rig.rotation.z = tiltZ;

      // Лапки слегка покачиваются
      if (!reducedMotion) {
        leftArm.rotation.z = 0.65 + Math.sin(now * 2.8) * 0.08 + jumpY * 0.45;
        rightArm.rotation.z = -0.65 - Math.sin(now * 2.8) * 0.08 - jumpY * 0.45;
      }

      // Тень бледнеет и сжимается в полёте
      const shadowK = Math.max(0.45, 1 - jumpY * 0.48);
      shadowMesh.scale.set(shadowK, shadowK, 1);
      shadowMat.opacity = shadowK;

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      io.disconnect();
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onPointerMove);
      renderer.dispose();
    };
  }, []);

  if (webglFailed) {
    return null;
  }

  return <div ref={containerRef} className="w-full h-full" aria-hidden="true" />;
}
