"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

export interface PetCanvas3DProps {
  stage: "drop" | "blot" | "stroke" | "smile" | string;
  xp?: number;
  hasHeadphones: boolean;
  sadLevel: number; // 0 = весёлый, 0.5..1 = грустный (раздел 05: minStat < 55 -> грустит, < 30 -> сильно)
  animMode: "idle" | "eat" | "hop" | "nap" | "clean";
  animTrigger: number;
}

export function PetCanvas3D({
  stage,
  xp = 0,
  hasHeadphones,
  sadLevel,
  animMode,
  animTrigger,
}: PetCanvas3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const stateRef = useRef({
    stage,
    xp,
    hasHeadphones,
    sadLevel,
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
    stateRef.current.xp = xp;
    stateRef.current.hasHeadphones = hasHeadphones;
    stateRef.current.sadLevel = sadLevel;
    stateRef.current.animMode = animMode;
    if (animTrigger !== stateRef.current.lastTrigger) {
      stateRef.current.lastTrigger = animTrigger;
      const nowSec = performance.now() / 1000;
      if (animMode === "hop") stateRef.current.hopStart = nowSec;
      if (animMode === "eat") stateRef.current.eatStart = nowSec;
      if (animMode === "clean") stateRef.current.hopStart = nowSec;
    }
  }, [stage, xp, hasHeadphones, sadLevel, animMode, animTrigger]);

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
    // NeutralToneMapping 1.05 — не пересвечивает оранжевый (раздел 06 PDF!)
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    renderer.domElement.style.pointerEvents = "none";
    el.innerHTML = "";
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    // Камера по разделу 14 PDF: FOV 26°
    const camera = new THREE.PerspectiveCamera(26, el.clientWidth / Math.max(1, el.clientHeight), 0.1, 50);
    camera.position.set(0, 1.45, 7.8);
    camera.lookAt(0, 1.05, 0);

    // Студийный свет: мягкий софтбокс сверху, боковые заполняющие и тёплый снизу (раздел 06)
    const hemi = new THREE.HemisphereLight(0xffffff, 0xffd2a6, 1.2);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff4e6, 1.8);
    keyLight.position.set(-3, 6, 8);
    scene.add(keyLight);

    const sideWarm = new THREE.DirectionalLight(0xffb070, 0.95);
    sideWarm.position.set(4.5, 2.0, 2.5);
    scene.add(sideWarm);

    const bottomWarm = new THREE.PointLight(0xff7a20, 1.4, 9);
    bottomWarm.position.set(0, -1.6, 2.4);
    scene.add(bottomWarm);

    // Тень под питомцем (opacity 0.4, уменьшается и бледнеет в прыжке — раздел 05/14)
    const shadowCanvas = document.createElement("canvas");
    shadowCanvas.width = 128;
    shadowCanvas.height = 128;
    const sctx = shadowCanvas.getContext("2d")!;
    const sgrad = sctx.createRadialGradient(64, 64, 6, 64, 64, 60);
    sgrad.addColorStop(0, "rgba(0,0,0,0.4)");
    sgrad.addColorStop(0.55, "rgba(0,0,0,0.16)");
    sgrad.addColorStop(1, "rgba(0,0,0,0)");
    sctx.fillStyle = sgrad;
    sctx.fillRect(0, 0, 128, 128);
    const shadowTex = new THREE.CanvasTexture(shadowCanvas);
    const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false });
    const shadowMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.85), shadowMat);
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.y = -0.02;
    scene.add(shadowMesh);

    const rig = new THREE.Group();
    scene.add(rig);

    // Материалы точно по разделу 04 PDF
    const paintMat = new THREE.MeshPhysicalMaterial({
      color: 0xff8a1f,
      roughness: 0.34,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.12,
      emissive: 0xff7300,
      emissiveIntensity: 0.26,
    });

    const inkMat = new THREE.MeshPhysicalMaterial({
      color: 0x050505,
      roughness: 0.18,
      clearcoat: 1.0,
    });

    const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    const bodyGroup = new THREE.Group();
    rig.add(bodyGroup);

    // Тело-капля: пухлый эллипсоид внизу + плавный хвост-остриё вверх (как на стр. 6 PDF!)
    const lathePts: THREE.Vector2[] = [];
    const segs = 36;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      let r = 0;
      let y = 0;
      if (t < 0.42) {
        const u = t / 0.42;
        r = Math.sin(u * Math.PI * 0.52) * 0.72;
        y = 0.08 + (1 - Math.cos(u * Math.PI * 0.5)) * 0.62;
      } else {
        const u = (t - 0.42) / 0.58;
        r = Math.pow(1 - u, 1.32) * 0.72 * (1 + 0.12 * Math.sin(u * Math.PI));
        y = 0.7 + u * 1.15;
      }
      lathePts.push(new THREE.Vector2(Math.max(0.015, r), y));
    }
    const dropGeo = new THREE.LatheGeometry(lathePts, 48);
    // Лёгкий фирменный наклон кончика вперёд по X (x += 0.14 * t^3)
    const posAttr = dropGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const py = posAttr.getY(i);
      const tNorm = Math.max(0, (py - 0.7) / 1.15);
      posAttr.setX(i, posAttr.getX(i) + 0.12 * Math.pow(tNorm, 3));
    }
    dropGeo.computeVertexNormals();
    const dropMesh = new THREE.Mesh(dropGeo, paintMat);
    bodyGroup.add(dropMesh);

    // Две пары лап точно по пропорциям раздела 04 PDF
    const frontPawGeo = new THREE.SphereGeometry(1, 20, 20);
    const leftArm = new THREE.Mesh(frontPawGeo, paintMat);
    leftArm.scale.set(0.16, 0.21, 0.15);
    leftArm.position.set(-0.7, 0.58, 0.14);
    leftArm.rotation.z = 0.45;
    bodyGroup.add(leftArm);

    const rightArm = new THREE.Mesh(frontPawGeo, paintMat);
    rightArm.scale.set(0.16, 0.21, 0.15);
    rightArm.position.set(0.7, 0.58, 0.14);
    rightArm.rotation.z = -0.45;
    bodyGroup.add(rightArm);

    const backPawGeo = new THREE.SphereGeometry(1, 20, 20);
    const leftFoot = new THREE.Mesh(backPawGeo, paintMat);
    leftFoot.scale.set(0.2, 0.13, 0.24);
    leftFoot.position.set(-0.27, 0.12, 0.2);
    bodyGroup.add(leftFoot);

    const rightFoot = new THREE.Mesh(backPawGeo, paintMat);
    rightFoot.scale.set(0.2, 0.13, 0.24);
    rightFoot.position.set(0.27, 0.12, 0.2);
    bodyGroup.add(rightFoot);

    // Глаза-чернила (#050505) с чёткими белыми бликами (раздел 04)
    const eyeGeo = new THREE.SphereGeometry(1, 22, 22);
    const glintGeo = new THREE.SphereGeometry(0.032, 12, 12);

    const leftEye = new THREE.Group();
    const leBall = new THREE.Mesh(eyeGeo, inkMat);
    leBall.scale.set(0.095, 0.145, 0.06);
    const leGlint = new THREE.Mesh(glintGeo, glintMat);
    leGlint.position.set(0.026, 0.058, 0.048);
    leftEye.add(leBall, leGlint);
    leftEye.position.set(-0.24, 0.86, 0.64);
    bodyGroup.add(leftEye);

    const rightEye = new THREE.Group();
    const reBall = new THREE.Mesh(eyeGeo, inkMat);
    reBall.scale.set(0.095, 0.145, 0.06);
    const reGlint = new THREE.Mesh(glintGeo, glintMat);
    reGlint.position.set(0.026, 0.058, 0.048);
    rightEye.add(reBall, reGlint);
    rightEye.position.set(0.24, 0.86, 0.64);
    bodyGroup.add(rightEye);

    // Рот-дуга (весёлый и грустный морф)
    const smileCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.17, 0.64, 0.69),
      new THREE.Vector3(0, 0.54, 0.74),
      new THREE.Vector3(0.17, 0.64, 0.69),
    ]);
    const smileMesh = new THREE.Mesh(new THREE.TubeGeometry(smileCurve, 22, 0.036, 10, false), inkMat);
    bodyGroup.add(smileMesh);

    const sadCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.16, 0.55, 0.7),
      new THREE.Vector3(0, 0.64, 0.73),
      new THREE.Vector3(0.16, 0.55, 0.7),
    ]);
    const sadMesh = new THREE.Mesh(new THREE.TubeGeometry(sadCurve, 22, 0.036, 10, false), inkMat);
    sadMesh.visible = false;
    bodyGroup.add(sadMesh);

    // 3-слойный шейдерный огонёк-линогравюра: #ff4d00, #ff9e1a, #fff2d1, fwidth + smoothstep (раздел 05)
    const flameUniforms = {
      uTime: { value: 0 },
      uGrow: { value: 0.92 },
    };
    const flameMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: flameUniforms,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform float uTime;
        uniform float uGrow;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float vnoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash(i);
          float b = hash(i + vec2(1.0, 0.0));
          float c = hash(i + vec2(0.0, 1.0));
          float d = hash(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        float flameSDF(vec2 uv, float scale, float phase) {
          float h = mix(0.25, 0.96, uGrow) * scale;
          vec2 p = vec2((uv.x - 0.5) / max(0.01, scale), uv.y / max(0.01, h));
          float n1 = vnoise(vec2(p.x * 2.5, p.y * 3.0 - uTime * 3.4 + phase));
          float n2 = vnoise(vec2(p.x * 4.5 + 3.1, p.y * 5.0 - uTime * 5.2 + phase));
          float f = n1 * 0.65 + n2 * 0.35;
          p.x += (f - 0.5) * 0.42 * clamp(p.y, 0.0, 1.0);
          float w = pow(max(0.0, 1.0 - p.y), 0.78) * 0.46 * sin(min(1.0, p.y * 2.3) * 1.5708);
          float d = abs(p.x) - w;
          float clipY = max(-p.y, p.y - 1.0);
          return max(d, clipY);
        }

        void main() {
          float d1 = flameSDF(vUv, 1.0, 0.0);
          float d2 = flameSDF(vec2(vUv.x, vUv.y - 0.04), 0.72, 1.7);
          float d3 = flameSDF(vec2(vUv.x, vUv.y - 0.08), 0.44, 3.1);

          float aa1 = max(0.008, fwidth(d1));
          float aa2 = max(0.008, fwidth(d2));
          float aa3 = max(0.008, fwidth(d3));

          float m1 = 1.0 - smoothstep(-aa1, aa1, d1);
          if (m1 < 0.02) discard;
          float m2 = 1.0 - smoothstep(-aa2, aa2, d2);
          float m3 = 1.0 - smoothstep(-aa3, aa3, d3);

          vec3 col = vec3(1.0, 0.302, 0.0);          // #ff4d00
          col = mix(col, vec3(1.0, 0.62, 0.102), m2); // #ff9e1a
          col = mix(col, vec3(1.0, 0.949, 0.82), m3); // #fff2d1

          gl_FragColor = vec4(col, m1);
        }
      `,
    });
    const flameMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.15), flameMat);
    flameMesh.position.set(0.11, 2.28, 0.0);
    bodyGroup.add(flameMesh);

    // Наушники за 30 дней: тор 0.66, толщина 0.05 + две чашки 0.2x0.14 с белой точкой (раздел 05)
    const phonesGroup = new THREE.Group();
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.05, 14, 40, Math.PI), inkMat);
    band.position.y = 0.86;
    phonesGroup.add(band);

    const cupGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.14, 24);
    const dotGeo = new THREE.SphereGeometry(0.04, 12, 12);
    [-1, 1].forEach((side) => {
      const cup = new THREE.Mesh(cupGeo, inkMat);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(side * 0.68, 0.84, 0.04);
      const dot = new THREE.Mesh(dotGeo, glintMat);
      dot.position.set(side * 0.76, 0.84, 0.04);
      phonesGroup.add(cup, dot);
    });
    phonesGroup.scale.setScalar(0.001);
    bodyGroup.add(phonesGroup);

    // Падающая капля краски для eat() (0.75s, y 3.1 -> 0.6 — раздел 05)
    const foodMesh = new THREE.Mesh(new THREE.SphereGeometry(0.16, 18, 18), paintMat);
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
    let curSad = 0;
    let curSleep = 0;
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

      // Демпфирование состояний k = 1 - exp(-dt * 7) (раздел 05 PDF)
      const k = 1 - Math.exp(-dt * 7);
      curSad += (st.sadLevel - curSad) * k;
      const targetSleep = st.animMode === "nap" ? 1 : 0;
      curSleep += (targetSleep - curSleep) * k;

      // Рост по стадиям: Капля (0-24) -> Клякса (25-49) -> Мазок (50-74) -> Смайл (75-100)
      const growthK = Math.min(1, Math.max(0, Number(st.xp) / 100));
      const baseScaleX = 0.88 + growthK * 0.24;
      const baseScaleY = 0.94 + growthK * 0.1;

      smileMesh.visible = curSad < 0.45;
      sadMesh.visible = curSad >= 0.45;

      // Наушники плавно вырастают из нуля
      const targetPhones = st.hasHeadphones ? 1 : 0.001;
      phonesScale += (targetPhones - phonesScale) * k;
      phonesGroup.scale.setScalar(phonesScale);
      phonesGroup.visible = phonesScale > 0.02;

      // Дыхание: sq += 0.018 * sin(t * 2.2) * (1 + cur.sleep)
      let sq = reducedMotion ? 0 : 0.018 * Math.sin(now * 2.2) * (1 + curSleep);
      let jumpY = 0;
      let spinY = 0;

      // Прыжок + оборот 0.62s + пружинный отскок 0.7s (раздел 05 PDF)
      const hopElapsed = now - st.hopStart;
      if (!reducedMotion && hopElapsed >= 0 && hopElapsed <= 1.32) {
        if (hopElapsed <= 0.62) {
          const p = hopElapsed / 0.62;
          jumpY = Math.sin(p * Math.PI) * 0.55;
          spinY = p * p * (3 - 2 * p) * Math.PI * 2;
          sq += p < 0.2 ? -0.1 : p > 0.8 ? 0.16 : -0.06;
        } else {
          const bp = (hopElapsed - 0.62) / 0.7;
          sq += 0.16 * Math.exp(-bp * 6) * Math.cos(16 * bp);
        }
      }

      // Дать краску eat(): падение 0.75s (y 3.1 -> 0.6) + жевание 1.2s
      const eatElapsed = now - st.eatStart;
      if (!reducedMotion && eatElapsed >= 0 && eatElapsed <= 1.95) {
        if (eatElapsed < 0.75) {
          const ep = eatElapsed / 0.75;
          foodMesh.visible = true;
          foodMesh.position.set(0, 3.1 - ep * ep * 2.5, 0.22);
          foodMesh.scale.set(1 - ep * 0.12, 1 + ep * 0.2, 1 - ep * 0.12);
        } else {
          foodMesh.visible = false;
          const cp = (eatElapsed - 0.75) / 1.2;
          sq += Math.abs(Math.sin(cp * Math.PI * 4)) * 0.055;
        }
      } else {
        foodMesh.visible = false;
      }

      // Моргание раз в 4.4s (0.16s, clamp от 0.08), при грусти до 0.6, во сне до 0.09
      let eyeScaleY = 1 - curSad * 0.38;
      if (!reducedMotion && curSleep < 0.5) {
        const cycle = now % 4.4;
        if (cycle > 4.24) {
          const bp = (cycle - 4.24) / 0.16;
          eyeScaleY *= Math.max(0.08, Math.abs(Math.cos(bp * Math.PI)));
        }
      }
      eyeScaleY = eyeScaleY * (1 - curSleep) + 0.09 * curSleep;
      leftEye.scale.y = eyeScaleY;
      rightEye.scale.y = eyeScaleY;

      // Поворот к курсору (демпфирование 1 - exp(-dt * 5))
      const lookK = 1 - Math.exp(-dt * 5);
      curLookX += (st.pointerX * (1 - curSleep) - curLookX) * lookK;
      curLookY += (st.pointerY * (1 - curSleep) - curLookY) * lookK;

      bodyGroup.scale.set(baseScaleX * (1 + sq), baseScaleY * (1 - sq), baseScaleX * (1 + sq));
      rig.position.y = jumpY;
      rig.rotation.y = curLookX * 0.4 + spinY;
      rig.rotation.x = -curLookY * 0.18 + curSleep * 0.12;
      rig.rotation.z = reducedMotion ? 0 : 0.03 * Math.sin(now * 1.3) - curSleep * 0.12;

      // Тень: opacity *= (1 - y * 0.8), scale *= (1 - y * 0.35)
      shadowMesh.scale.setScalar(Math.max(0.45, 1 - jumpY * 0.35));
      shadowMat.opacity = Math.max(0.12, 1 - jumpY * 0.8);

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
