"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";

interface TrackModel3DProps {
  glbUrl: string | null;
  resetSignal?: number;
}

const EDGE_VERTEX_SHADER = `
  attribute float aProgress;
  attribute float aIsTop;
  varying float vProgress;
  varying float vIsTop;
  void main() {
    vProgress = aProgress;
    vIsTop = aIsTop;
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const EDGE_FRAGMENT_SHADER = `
  uniform float uTime;
  varying float vProgress;
  varying float vIsTop;

  void main() {
    // 3 equal-spaced light pulses moving strictly clockwise (0 -> 1 -> 0)
    float speed = uTime * 0.24;
    float h1 = fract(speed);
    float h2 = fract(speed + 0.3333333);
    float h3 = fract(speed + 0.6666667);

    float d1 = min(abs(vProgress - h1), 1.0 - abs(vProgress - h1));
    float d2 = min(abs(vProgress - h2), 1.0 - abs(vProgress - h2));
    float d3 = min(abs(vProgress - h3), 1.0 - abs(vProgress - h3));

    float p1 = pow(smoothstep(0.10, 0.0, d1), 1.3);
    float p2 = pow(smoothstep(0.10, 0.0, d2), 1.3);
    float p3 = pow(smoothstep(0.10, 0.0, d3), 1.3);
    float pulse = clamp(max(p1, max(p2, p3)), 0.0, 1.0);

    float topMask = smoothstep(0.35, 0.85, vIsTop);
    float topGlow = pulse * topMask;

    // White bottom/side edges, Red (#E11D0E) top-layer edges, and bright red lightning pulses
    vec3 whiteEdge = vec3(0.92, 0.92, 0.95);
    vec3 redTopEdge = vec3(0.95, 0.12, 0.06);
    vec3 hotRedLightning = vec3(3.6, 0.32, 0.20);

    vec3 baseCol = mix(whiteEdge, redTopEdge, topMask);
    vec3 col = mix(baseCol, hotRedLightning, topGlow);

    float alpha = mix(0.75, 1.0, max(topMask * 0.2, topGlow));
    gl_FragColor = vec4(col, alpha);
  }
`;

interface EdgeRecord {
  edgesGeo: THREE.EdgesGeometry;
  matrixWorld: THREE.Matrix4;
}

/**
 * Computes per-vertex local top-layer membership (aIsTop) using local XZ columns
 * (so elevation changes/hills never break top-edge detection) and builds a unified
 * clockwise loop across all meshes so all 3 red lights travel 100% of the track.
 */
function buildUnifiedTrackAttributes(records: EdgeRecord[]) {
  // 1. Gather all vertices in root space and build local XZ column [minY, maxY]
  const colGrid = new Map<string, { minY: number; maxY: number }>();
  const allWorldVerts: THREE.Vector3[][] = [];
  const tmp = new THREE.Vector3();

  // Compute overall XZ span to size spatial grid cells (~1.5% of track width)
  const overallBox = new THREE.Box3();
  for (const rec of records) {
    const pos = rec.edgesGeo.getAttribute("position") as THREE.BufferAttribute;
    const verts: THREE.Vector3[] = [];
    for (let i = 0; i < pos.count; i++) {
      tmp.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(rec.matrixWorld);
      const v = tmp.clone();
      verts.push(v);
      overallBox.expandByPoint(v);
    }
    allWorldVerts.push(verts);
  }

  const size = overallBox.getSize(new THREE.Vector3());
  const cellSize = Math.max(size.x, size.z, 1) * 0.025;
  const cellKey = (x: number, z: number) =>
    `${Math.round(x / cellSize)}_${Math.round(z / cellSize)}`;

  for (const verts of allWorldVerts) {
    for (const v of verts) {
      const k = cellKey(v.x, v.z);
      const entry = colGrid.get(k);
      if (!entry) {
        colGrid.set(k, { minY: v.y, maxY: v.y });
      } else {
        if (v.y < entry.minY) entry.minY = v.y;
        if (v.y > entry.maxY) entry.maxY = v.y;
      }
    }
  }

  // 2. Determine aIsTop for every vertex and collect top-layer points for the loop
  const sampleRadiusSq = (cellSize * 1.4) ** 2;
  const loopSamples: Array<[number, number]> = [];
  const isTopArrays: Float32Array[] = [];

  for (let rIdx = 0; rIdx < records.length; rIdx++) {
    const verts = allWorldVerts[rIdx];
    const isTop = new Float32Array(verts.length);

    for (let i = 0; i < verts.length; i++) {
      const v = verts[i];
      const entry = colGrid.get(cellKey(v.x, v.z));
      let topVal = 1.0;
      if (entry && entry.maxY - entry.minY > 1e-4) {
        const norm = (v.y - entry.minY) / (entry.maxY - entry.minY);
        topVal = norm >= 0.72 ? 1.0 : 0.0;
      }
      isTop[i] = topVal;

      if (topVal > 0.5) {
        // Deduplicate sample points so the clockwise tour is smooth and fast
        let tooClose = false;
        for (let j = loopSamples.length - 1; j >= 0; j--) {
          const dx = v.x - loopSamples[j][0];
          const dz = v.z - loopSamples[j][1];
          if (dx * dx + dz * dz < sampleRadiusSq) {
            tooClose = true;
            break;
          }
        }
        if (!tooClose) {
          loopSamples.push([v.x, v.z]);
        }
      }
    }
    isTopArrays.push(isTop);
  }

  // 3. Order all top-layer samples into a single closed nearest-neighbor tour
  let orderedPts: Array<[number, number]> = loopSamples;
  if (loopSamples.length >= 3) {
    const used = new Uint8Array(loopSamples.length);
    const tour: Array<[number, number]> = [loopSamples[0]];
    used[0] = 1;

    for (let step = 1; step < loopSamples.length; step++) {
      const [cx, cz] = tour[tour.length - 1];
      let bestIdx = -1;
      let bestDistSq = Infinity;
      for (let j = 0; j < loopSamples.length; j++) {
        if (used[j]) continue;
        const dx = loopSamples[j][0] - cx;
        const dz = loopSamples[j][1] - cz;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = j;
        }
      }
      if (bestIdx === -1) break;
      used[bestIdx] = 1;
      tour.push(loopSamples[bestIdx]);
    }
    orderedPts = tour;
  }

  // Ensure strictly clockwise order in XZ plane (signedArea > 0 when viewed from +Y)
  if (orderedPts.length >= 3) {
    let signedArea = 0;
    for (let i = 0; i < orderedPts.length; i++) {
      const [x0, z0] = orderedPts[i];
      const [x1, z1] = orderedPts[(i + 1) % orderedPts.length];
      signedArea += x0 * z1 - x1 * z0;
    }
    if (signedArea < 0) {
      orderedPts.reverse();
    }
  }

  // Cumulative normalized arc length [0, 1)
  const cumDist = new Float32Array(orderedPts.length);
  let total = 0;
  for (let i = 1; i < orderedPts.length; i++) {
    total += Math.hypot(
      orderedPts[i][0] - orderedPts[i - 1][0],
      orderedPts[i][1] - orderedPts[i - 1][1]
    );
    cumDist[i] = total;
  }
  if (orderedPts.length >= 2) {
    total += Math.hypot(
      orderedPts[0][0] - orderedPts[orderedPts.length - 1][0],
      orderedPts[0][1] - orderedPts[orderedPts.length - 1][1]
    );
  }
  if (total > 0) {
    for (let i = 0; i < orderedPts.length; i++) {
      cumDist[i] /= total;
    }
  }

  // 4. Assign aIsTop and aProgress to every vertex of every EdgesGeometry
  for (let rIdx = 0; rIdx < records.length; rIdx++) {
    const { edgesGeo } = records[rIdx];
    const verts = allWorldVerts[rIdx];
    const progressArr = new Float32Array(verts.length);

    for (let i = 0; i < verts.length; i++) {
      if (orderedPts.length < 3) {
        progressArr[i] =
          (Math.atan2(verts[i].z, verts[i].x) + Math.PI) / (Math.PI * 2);
      } else {
        let bestIdx = 0;
        let bestDistSq = Infinity;
        for (let j = 0; j < orderedPts.length; j++) {
          const dx = verts[i].x - orderedPts[j][0];
          const dz = verts[i].z - orderedPts[j][1];
          const dSq = dx * dx + dz * dz;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestIdx = j;
          }
        }
        progressArr[i] = cumDist[bestIdx];
      }
    }

    edgesGeo.setAttribute(
      "aIsTop",
      new THREE.BufferAttribute(isTopArrays[rIdx], 1)
    );
    edgesGeo.setAttribute(
      "aProgress",
      new THREE.BufferAttribute(progressArr, 1)
    );
  }
}

export default function TrackModel3D({
  glbUrl,
  resetSignal = 0,
}: TrackModel3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    glbUrl ? "loading" : "error"
  );

  useEffect(() => {
    if (controlsRef.current && resetSignal > 0) {
      controlsRef.current.reset();
    }
  }, [resetSignal]);

  useEffect(() => {
    if (!glbUrl) return;

    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;

    const width = container.clientWidth || 1000;
    const height = container.clientHeight || 600;

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 1000);
    camera.position.set(0, 5.8, 12.6);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    renderer.setClearColor(0x000000, 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const composer = new EffectComposer(renderer);
    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);

    // Medium red bloom emitting from the 3 moving top-edge lights
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      0.92,
      0.52,
      0.58
    );
    composer.addPass(bloomPass);

    const outputPass = new OutputPass();
    composer.addPass(outputPass);

    // Horizontal (left-right) rotation ONLY
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.25, 0);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.minPolarAngle = Math.PI / 2.85;
    controls.maxPolarAngle = Math.PI / 2.85;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 0.65;
    controls.saveState();
    controlsRef.current = controls;

    // Subtle studio & left-side lighting for white transparent plastic surface sheen
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.22);
    scene.add(ambientLight);

    const topKeyLight = new THREE.DirectionalLight(0xffffff, 1.05);
    topKeyLight.position.set(4, 12, 6);
    scene.add(topKeyLight);

    const leftSideLight = new THREE.PointLight(0xffffff, 28, 18, 1.5);
    leftSideLight.position.set(-6.8, 0.5, 2.0);
    scene.add(leftSideLight);

    const timeUniform = { value: 0 };

    // Completely transparent glossy white plastic walls
    const transparentPlasticMaterial = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xffffff),
      emissive: new THREE.Color(0x000000),
      emissiveIntensity: 0,
      metalness: 0.02,
      roughness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.1,
      reflectivity: 0.9,
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const edgeMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTime: timeUniform,
      },
      vertexShader: EDGE_VERTEX_SHADER,
      fragmentShader: EDGE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
    });

    const disposables: Array<{ dispose: () => void }> = [
      transparentPlasticMaterial,
      edgeMaterial,
    ];

    const loader = new GLTFLoader();

    loader.load(
      glbUrl,
      (gltf) => {
        if (cancelled) return;
        const root = gltf.scene;
        root.updateMatrixWorld(true);

        const edgeRecords: EdgeRecord[] = [];
        const edgeOverlays: Array<{
          line: THREE.LineSegments;
          parent: THREE.Object3D;
        }> = [];

        root.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            const mesh = child as THREE.Mesh;
            mesh.material = transparentPlasticMaterial;

            const edgesGeo = new THREE.EdgesGeometry(mesh.geometry, 8);
            disposables.push(edgesGeo);
            edgeRecords.push({
              edgesGeo,
              matrixWorld: mesh.matrixWorld.clone(),
            });

            const line = new THREE.LineSegments(edgesGeo, edgeMaterial);
            edgeOverlays.push({ line, parent: mesh });
          }
        });

        buildUnifiedTrackAttributes(edgeRecords);

        for (const { line, parent } of edgeOverlays) {
          parent.add(line);
        }

        const box = new THREE.Box3().setFromObject(root);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());

        root.position.sub(center);
        const maxDim = Math.max(size.x, size.y, size.z) || 1;
        const targetSize = 9.4;
        root.scale.setScalar(targetSize / maxDim);

        scene.add(root);
        setStatus("ready");
      },
      undefined,
      () => {
        if (!cancelled) {
          setStatus("error");
        }
      }
    );

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 1000;
      const h = container.clientHeight || 600;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      composer.setSize(w, h);
      bloomPass.resolution.set(w, h);
    };
    window.addEventListener("resize", handleResize);

    let rafId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      timeUniform.value = clock.getElapsedTime();
      controls.update();
      composer.render();
    };
    animate();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", handleResize);
      controls.dispose();
      for (const d of disposables) d.dispose();
      composer.dispose();
      renderer.dispose();
      controlsRef.current = null;
      if (container) {
        container.innerHTML = "";
      }
    };
  }, [glbUrl]);

  if (!glbUrl || status === "error") {
    return (
      <div className="flex h-full w-full items-center justify-center">
        <p className="font-sans text-sm tracking-[0.08em] text-[#E11D0E]/85 uppercase">
          {glbUrl
            ? "3D Model can't be fetched at the moment"
            : "3D Model not available"}
        </p>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full">
      {status === "loading" && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="font-sans text-xs tracking-[0.2em] text-[#E11D0E]/65 uppercase">
            Loading 3D Circuit...
          </span>
        </div>
      )}
      <div
        ref={containerRef}
        className="absolute inset-0 cursor-grab mix-blend-screen active:cursor-grabbing"
        aria-label="Interactive 3D Circuit Model (drag left or right to rotate)"
      />
    </div>
  );
}
