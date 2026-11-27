"use client";

import type { MutableRefObject } from "react";
import { useEffect, useRef, useState } from "react";
import {
  getSpellieMotionProfile,
  mapStateToAnimationClip,
  stepMotionValue,
  type SpellieAnimationClipName,
  type SpellieExaminerState,
} from "./spellieExaminerState";
import styles from "./SpellieExaminer3D.module.css";

const DEFAULT_MODEL_URL = "/models/spellie/spellie-optimized.glb";

export const SPELLIE_POSE_FALLBACK_URLS = {
  brand: "/images/spellie/spellie_01_brand_alpha.png",
  welcome: "/images/spellie/spellie_02_welcome_alpha.png",
  teacher: "/images/spellie/spellie_03_teacher_alpha.png",
  examiner: "/images/spellie/spellie_04_examiner_alpha.png",
  feedback: "/images/spellie/spellie_05_feedback_alpha.png",
  celebration: "/images/spellie/spellie_06_celebration_alpha.png",
} as const;

export type SpellieExaminerPose = keyof typeof SPELLIE_POSE_FALLBACK_URLS;

export interface Spellie3DExaminerProps {
  className?: string;
  enabled?: boolean;
  fallbackUrl?: string;
  modelUrl?: string;
  mouthLevel?: number;
  mouthLevelRef?: MutableRefObject<number>;
  onError?: (error: Error) => void;
  onReady?: () => void;
  pose?: SpellieExaminerPose;
  showQuill?: boolean;
  state?: SpellieExaminerState;
}

function supportsWebGl() {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

/**
 * Reusable client-only Three.js examiner component rendering Spellie 3D with:
 * - Fixed non-orbit framing tailored to the Speaking Examiner card
 * - Crossfaded Idle / Talking clips (300ms) preserving clip-authored Blink tracks
 * - Post-mixer Mouth_Speak morph updates via ref or prop
 * - Multi-primitive Spellie_Quill group visibility toggling
 * - Automatic 2D Spellie fallback and strict WebGL disposal on unmount
 */
export function Spellie3DExaminer({
  className = "",
  enabled = process.env.NEXT_PUBLIC_SPELLIE_3D_ENABLED === "true",
  fallbackUrl,
  modelUrl = process.env.NEXT_PUBLIC_SPELLIE_3D_MODEL_URL || DEFAULT_MODEL_URL,
  mouthLevel = 0,
  mouthLevelRef,
  onError,
  onReady,
  pose = "examiner",
  showQuill = true,
  state = "idle",
}: Spellie3DExaminerProps) {
  const resolvedFallbackUrl = fallbackUrl || SPELLIE_POSE_FALLBACK_URLS[pose];
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [modelReady, setModelReady] = useState(false);
  const [failed, setFailed] = useState(false);

  // Store latest dynamic inputs in refs so the Three.js loop never tears down/reloads on state changes.
  const stateRef = useRef<SpellieExaminerState>(state);
  const mouthPropRef = useRef<number>(mouthLevel);
  const showQuillRef = useRef<boolean>(showQuill);
  const onReadyRef = useRef(onReady);
  const onErrorRef = useRef(onError);
  const switchClipRef = useRef<((clipName: SpellieAnimationClipName) => void) | null>(null);
  const applyQuillRef = useRef<((visible: boolean) => void) | null>(null);

  stateRef.current = state;
  mouthPropRef.current = Math.max(0, Math.min(1, mouthLevel));
  showQuillRef.current = showQuill;
  onReadyRef.current = onReady;
  onErrorRef.current = onError;

  useEffect(() => {
    setFailed(false);
    setModelReady(false);
  }, [modelUrl, enabled]);

  useEffect(() => {
    const targetClip = mapStateToAnimationClip(state);
    switchClipRef.current?.(targetClip);
  }, [state]);

  useEffect(() => {
    applyQuillRef.current?.(showQuill);
  }, [showQuill]);

  useEffect(() => {
    if (!enabled) return;
    if (!supportsWebGl()) {
      setFailed(true);
      onErrorRef.current?.(new Error("WebGL is unavailable on this device."));
      return;
    }

    const container = hostRef.current;
    if (!container) return;

    let disposed = false;
    let rafId = 0;
    let loadTimeoutId = 0;
    let resizeObserver: ResizeObserver | null = null;
    let reduceMotionMedia: MediaQueryList | null = null;
    let rendererInstance: import("three").WebGLRenderer | null = null;
    let sceneRoot: import("three").Object3D | null = null;
    let mixer: import("three").AnimationMixer | null = null;

    const cleanupFns: Array<() => void> = [];

    async function init() {
      try {
        const THREE = await import("three");
        const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
        if (disposed || !hostRef.current) return;

        const host = hostRef.current;
        const scene = new THREE.Scene();
        const width = Math.max(1, host.clientWidth || 200);
        const height = Math.max(1, host.clientHeight || 200);

        // Fixed slight 3/4 portrait camera keeping full hat tip, wings, and quill cleanly inside frame.
        const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 25);
        camera.position.set(0.24, 1.15, 3.22);
        camera.lookAt(0, 1.0, 0);

        const isCompact = width <= 640 || window.innerWidth <= 640;
        const renderer = new THREE.WebGLRenderer({
          alpha: true,
          antialias: true,
          powerPreference: "high-performance",
        });
        rendererInstance = renderer;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isCompact ? 1.5 : 2));
        renderer.setSize(width, height, false);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.04;
        renderer.domElement.className = `${styles.model} ${styles.canvasElement}`;
        renderer.domElement.setAttribute("aria-hidden", "true");

        const handleContextLost = (event: Event) => {
          event.preventDefault();
          if (!disposed) {
            setFailed(true);
            setModelReady(false);
            onErrorRef.current?.(new Error("WebGL context lost."));
          }
        };
        renderer.domElement.addEventListener("webglcontextlost", handleContextLost);
        cleanupFns.push(() => renderer.domElement.removeEventListener("webglcontextlost", handleContextLost));

        host.appendChild(renderer.domElement);

        // Soft pastel studio lighting tailored for both Light and Dark mode backgrounds.
        const hemiLight = new THREE.HemisphereLight(0xfff6fa, 0x453b4a, 1.25);
        const keyLight = new THREE.DirectionalLight(0xffffff, 1.75);
        keyLight.position.set(2.4, 3.8, 3.4);
        const fillLight = new THREE.DirectionalLight(0xffdee9, 0.9);
        fillLight.position.set(-2.8, 1.9, 2.5);
        const rimLight = new THREE.DirectionalLight(0xd2c2ff, 1.05);
        rimLight.position.set(0, 3.0, -3.2);
        scene.add(hemiLight, keyLight, fillLight, rimLight);

        const updateSize = () => {
          if (!hostRef.current || !rendererInstance) return;
          const w = Math.max(1, hostRef.current.clientWidth);
          const h = Math.max(1, hostRef.current.clientHeight);
          const compact = w <= 640 || window.innerWidth <= 640;
          rendererInstance.setPixelRatio(Math.min(window.devicePixelRatio || 1, compact ? 1.5 : 2));
          rendererInstance.setSize(w, h, false);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
        };
        resizeObserver = new ResizeObserver(updateSize);
        resizeObserver.observe(host);

        reduceMotionMedia = window.matchMedia("(prefers-reduced-motion: reduce)");
        let reduceMotion = reduceMotionMedia.matches;
        const onMotionChange = () => {
          reduceMotion = reduceMotionMedia?.matches ?? false;
        };
        reduceMotionMedia.addEventListener("change", onMotionChange);
        cleanupFns.push(() => reduceMotionMedia?.removeEventListener("change", onMotionChange));

        let aiMesh: import("three").Mesh | null = null;
        let mouthIndex = -1;
        const quillNodes: import("three").Object3D[] = [];
        const clipActions: Partial<Record<SpellieAnimationClipName, import("three").AnimationAction>> = {};
        let currentClip: SpellieAnimationClipName = "Idle";

        const applyQuill = (visible: boolean) => {
          for (const node of quillNodes) node.visible = visible;
        };
        applyQuillRef.current = applyQuill;

        const switchClip = (nextClip: SpellieAnimationClipName) => {
          if (nextClip === currentClip) return;
          const fromAction = clipActions[currentClip];
          const toAction = clipActions[nextClip];
          if (!toAction) return;
          toAction.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
          if (fromAction) {
            fromAction.crossFadeTo(toAction, 0.3, false);
          }
          currentClip = nextClip;
        };
        switchClipRef.current = switchClip;

        loadTimeoutId = window.setTimeout(() => {
          if (!disposed) {
            setFailed(true);
            onErrorRef.current?.(new Error("Timed out loading Spellie 3D model."));
          }
        }, 15_000);

        const loader = new GLTFLoader();
        loader.load(
          modelUrl,
          (gltf) => {
            window.clearTimeout(loadTimeoutId);
            if (disposed) return;

            const loadedRoot = gltf.scene;
            sceneRoot = loadedRoot;
            scene.add(loadedRoot);

            loadedRoot.traverse((obj) => {
              // Toggle both parent Group and all 3 primitive child meshes of Spellie_Quill cleanly.
              if (obj.name.includes("Spellie_Quill")) {
                quillNodes.push(obj);
              }
              if ((obj as import("three").Mesh).isMesh) {
                const mesh = obj as import("three").Mesh;
                if (mesh.name.includes("Spellie_AI_Mesh") && mesh.morphTargetDictionary) {
                  aiMesh = mesh;
                  mouthIndex = mesh.morphTargetDictionary["Mouth_Speak"] ?? 0;
                }
              }
            });

            applyQuill(showQuillRef.current);

            const basePosY = loadedRoot.position.y;
            const baseRotX = loadedRoot.rotation.x;
            const baseRotY = loadedRoot.rotation.y;
            const baseRotZ = loadedRoot.rotation.z;
            let offsetRotX = 0;
            let offsetRotY = 0;
            let offsetRotZ = 0;
            let elapsedMotion = 0;
            let smoothMouth = 0;

            const localMixer = new THREE.AnimationMixer(loadedRoot);
            mixer = localMixer;
            for (const clip of gltf.animations) {
              if (clip.name === "Idle" || clip.name === "Talking") {
                clipActions[clip.name] = localMixer.clipAction(clip);
              }
            }

            const initialClip = mapStateToAnimationClip(stateRef.current);
            currentClip = clipActions[initialClip] ? initialClip : "Idle";
            clipActions[currentClip]?.reset().play();

            // Trigger an immediate frame so canvas is populated cleanly when revealed.
            localMixer.update(0);
            renderer.render(scene, camera);

            setModelReady(true);
            onReadyRef.current?.();

            const clock = new THREE.Clock();
            let running = !document.hidden;

            const renderFrame = () => {
              if (disposed || !running) return;
              rafId = window.requestAnimationFrame(renderFrame);

              const dt = Math.min(clock.getDelta(), 0.05);
              const profile = getSpellieMotionProfile(stateRef.current);
              const activeAction = clipActions[currentClip];
              if (activeAction) {
                activeAction.setEffectiveTimeScale(
                  stepMotionValue(activeAction.getEffectiveTimeScale(), profile.timeScale, dt, 4.5),
                );
              }

              if (!reduceMotion) {
                localMixer.update(dt);
                elapsedMotion += dt;
                offsetRotX = stepMotionValue(offsetRotX, profile.rotX, dt, 4.8);
                offsetRotY = stepMotionValue(offsetRotY, profile.rotY, dt, 4.8);
                offsetRotZ = stepMotionValue(offsetRotZ, profile.rotZ, dt, 4.8);
                const bob = Math.sin(elapsedMotion * profile.bobFrequency) * profile.bobAmplitude;
                const nod = Math.sin(elapsedMotion * profile.nodFrequency) * profile.nodAmplitude;
                loadedRoot.position.y = basePosY + bob;
                loadedRoot.rotation.set(baseRotX + offsetRotX + nod, baseRotY + offsetRotY, baseRotZ + offsetRotZ);
              } else {
                loadedRoot.position.y = basePosY;
                loadedRoot.rotation.set(baseRotX, baseRotY, baseRotZ);
              }

              // Update Mouth_Speak strictly AFTER mixer.update(dt) so Talking never overrides TTS audio.
              if (aiMesh && mouthIndex >= 0 && aiMesh.morphTargetInfluences) {
                const rawRefVal = mouthLevelRef ? mouthLevelRef.current : mouthPropRef.current;
                const targetMouth = stateRef.current === "talking"
                  ? Math.max(0, Math.min(1, rawRefVal))
                  : Math.max(0, Math.min(1, mouthPropRef.current));
                smoothMouth = stateRef.current === "talking"
                  ? targetMouth
                  : stepMotionValue(smoothMouth, targetMouth, dt, 14);
                aiMesh.morphTargetInfluences[mouthIndex] = smoothMouth;
              }

              renderer.render(scene, camera);
            };

            const onVisibilityChange = () => {
              if (disposed) return;
              if (document.hidden) {
                running = false;
                if (rafId) window.cancelAnimationFrame(rafId);
                rafId = 0;
              } else if (!running) {
                running = true;
                clock.getDelta();
                renderFrame();
              }
            };
            document.addEventListener("visibilitychange", onVisibilityChange);
            cleanupFns.push(() => document.removeEventListener("visibilitychange", onVisibilityChange));

            if (running) renderFrame();
          },
          undefined,
          (err) => {
            window.clearTimeout(loadTimeoutId);
            if (!disposed) {
              setFailed(true);
              onErrorRef.current?.(err instanceof Error ? err : new Error(String(err)));
            }
          },
        );
      } catch (err) {
        if (!disposed) {
          setFailed(true);
          onErrorRef.current?.(err instanceof Error ? err : new Error(String(err)));
        }
      }
    }

    void init();

    return () => {
      disposed = true;
      window.clearTimeout(loadTimeoutId);
      if (rafId) window.cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      switchClipRef.current = null;
      applyQuillRef.current = null;
      for (const fn of cleanupFns) fn();

      if (mixer) {
        mixer.stopAllAction();
        mixer.uncacheRoot(mixer.getRoot());
      }
      if (sceneRoot) {
        sceneRoot.traverse((obj) => {
          const mesh = obj as import("three").Mesh;
          if (!mesh.isMesh) return;
          mesh.geometry?.dispose();
          const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const mat of materials) {
            if (!mat) continue;
            for (const value of Object.values(mat)) {
              if (value && typeof value === "object" && "isTexture" in value) {
                (value as import("three").Texture).dispose();
              }
            }
            mat.dispose();
          }
        });
      }
      if (rendererInstance) {
        rendererInstance.dispose();
        rendererInstance.domElement.remove();
      }
    };
  }, [enabled, modelUrl, mouthLevelRef]);

  const showModel = enabled && !failed;
  const speaking = state === "talking";

  return (
    <div
      ref={hostRef}
      className={`${styles.stage} ${speaking ? styles.speaking : ""} ${className}`}
      data-examiner-state={state}
      data-model-state={showModel ? (modelReady ? "ready" : "loading") : "fallback"}
    >
      {!modelReady || !showModel ? (
        <img
          alt="Spellie, giám khảo Speaking ảo"
          className={styles.fallback}
          decoding="async"
          src={resolvedFallbackUrl}
        />
      ) : null}

      <span className={styles.status} aria-live="polite">
        {modelReady && showModel ? "Spellie 3D đã sẵn sàng" : "Đang dùng hình Spellie tối ưu"}
      </span>
    </div>
  );
}
