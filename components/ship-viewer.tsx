"use client";

import { useEffect, useMemo, useRef } from "react";
import { resolveShipVisual, type HullKind, type ShipVisual } from "@/lib/ship-visual";

export function ShipViewer({
  vehicle,
  manufacturer,
  role,
  vehicleType,
}: {
  vehicle: string | null;
  manufacturer?: string | null;
  role?: string | null;
  vehicleType?: string | null;
}) {
  const visual = useMemo(
    () => resolveShipVisual(vehicle, { manufacturer, role, vehicleType }),
    [vehicle, manufacturer, role, vehicleType],
  );
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    let frame = 0;
    let renderer: import("three").WebGLRenderer | null = null;
    let controls: { update: () => void; dispose: () => void } | null = null;
    let camera: import("three").PerspectiveCamera | null = null;

    const resize = () => {
      if (!renderer || !camera || !host) return;
      const width = Math.max(host.clientWidth, 160);
      const height = Math.max(host.clientHeight, 160);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    };

    void (async () => {
      const THREE = await import("three");
      const { OrbitControls } = await import("three/examples/jsm/controls/OrbitControls.js");
      if (disposed || !hostRef.current) return;
      const scene = new THREE.Scene();
      scene.background = new THREE.Color("#04090e");
      const nextCamera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
      nextCamera.position.set(4.2, 2.4, 5.4);
      camera = nextCamera;
      const nextRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
      nextRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      host.appendChild(nextRenderer.domElement);
      nextRenderer.domElement.style.width = "100%";
      nextRenderer.domElement.style.height = "100%";
      nextRenderer.domElement.style.display = "block";
      nextRenderer.domElement.style.touchAction = "none";
      renderer = nextRenderer;

      scene.add(new THREE.AmbientLight(0x7ec8dc, 0.55));
      const key = new THREE.DirectionalLight(0xb8f0ff, 1.15);
      key.position.set(4, 6, 3);
      scene.add(key);
      const fill = new THREE.DirectionalLight(0x1d4e63, 0.6);
      fill.position.set(-4, -2, -3);
      scene.add(fill);

      const grid = new THREE.GridHelper(8, 16, 0x1d6f86, 0x0d2a36);
      grid.position.y = -1.15;
      scene.add(grid);
      scene.add(buildStandIn(THREE, visual));

      const nextControls = new OrbitControls(nextCamera, nextRenderer.domElement);
      nextControls.enableDamping = true;
      nextControls.enablePan = false;
      nextControls.minDistance = 2.4;
      nextControls.maxDistance = 12;
      nextControls.target.set(0, 0, 0);
      controls = nextControls;
      resize();

      const tick = () => {
        if (disposed) return;
        nextControls.update();
        nextRenderer.render(scene, nextCamera);
        frame = window.requestAnimationFrame(tick);
      };
      tick();
    })();

    const observer = new ResizeObserver(resize);
    observer.observe(host);
    return () => {
      disposed = true;
      window.cancelAnimationFrame(frame);
      observer.disconnect();
      controls?.dispose();
      renderer?.dispose();
      host.replaceChildren();
    };
  }, [visual]);

  return (
    <div className="flex flex-col">
      <div
        ref={hostRef}
        className="relative h-[240px] w-full overflow-hidden rounded-sm border border-cyan-300/20 bg-[#04090e]"
        aria-label={`3D view of ${visual.name}`}
      />
      <p className="mt-2 text-[11px] leading-4 text-cyan-50/55">
        Drag to rotate. This is a Lodestar stand-in hull for {visual.name}
        {visual.role ? ` · ${visual.role}` : ""}. No redistributable ship mesh is available, so every ship uses this original 3D view.
      </p>
    </div>
  );
}

function buildStandIn(THREE: typeof import("three"), visual: ShipVisual) {
  const group = new THREE.Group();
  const hull = new THREE.MeshStandardMaterial({
    color: 0x7fd4ea,
    metalness: 0.35,
    roughness: 0.38,
    emissive: 0x123844,
    emissiveIntensity: 0.35,
    transparent: true,
    opacity: 0.92,
  });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1b3d4c, metalness: 0.4, roughness: 0.45 });
  const glow = new THREE.MeshStandardMaterial({ color: 0x9ef0ff, emissive: 0x4ec4e0, emissiveIntensity: 0.8 });
  const glass = new THREE.MeshStandardMaterial({ color: 0xb8f4ff, metalness: 0.1, roughness: 0.15, transparent: true, opacity: 0.7 });
  const spec = standInSpec(visual.hull, visual.cargoScu);

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(spec.width * 0.38, spec.length * 0.72, 6, 12), hull);
  body.rotation.z = Math.PI / 2;
  group.add(body);

  const canopy = new THREE.Mesh(new THREE.SphereGeometry(spec.width * 0.28, 12, 10), glass);
  canopy.scale.set(1.3, 0.7, 0.9);
  canopy.position.set(spec.length * 0.22, spec.height * 0.28, 0);
  group.add(canopy);

  if (visual.hull !== "ground") {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(spec.length * 0.22, spec.height * 0.08, spec.width * spec.wing), dark);
    wing.position.set(-spec.length * 0.04, -spec.height * 0.05, 0);
    group.add(wing);
    const leftFin = new THREE.Mesh(new THREE.BoxGeometry(spec.length * 0.16, spec.height * 0.55, spec.width * 0.08), dark);
    leftFin.position.set(-spec.length * 0.38, spec.height * 0.28, spec.width * 0.42);
    group.add(leftFin);
    const rightFin = leftFin.clone();
    rightFin.position.z *= -1;
    group.add(rightFin);
  } else {
    for (const z of [-spec.width * 0.42, spec.width * 0.42]) {
      for (const x of [-spec.length * 0.28, spec.length * 0.28]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.16, 12), dark);
        wheel.rotation.x = Math.PI / 2;
        wheel.position.set(x, -spec.height * 0.55, z);
        group.add(wheel);
      }
    }
  }

  const engineCount = visual.hull === "capital" ? 4 : visual.hull === "cargo" || visual.hull === "gunship" ? 2 : 1;
  for (let index = 0; index < engineCount; index += 1) {
    const engine = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 0.4, 10), glow);
    engine.rotation.z = Math.PI / 2;
    const offset = engineCount === 1 ? 0 : (index - (engineCount - 1) / 2) * 0.38;
    engine.position.set(-spec.length * 0.52, 0, offset);
    group.add(engine);
  }

  if (visual.hull === "mining") {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(spec.length * 0.45, 0.08, 0.08), glow);
    arm.position.set(spec.length * 0.2, -spec.height * 0.45, spec.width * 0.35);
    group.add(arm);
  }

  if (visual.hull === "capital") {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.7, 0.35), dark);
    tower.position.set(-0.2, 0.7, 0);
    group.add(tower);
  }

  const wire = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.CapsuleGeometry(spec.width * 0.4, spec.length * 0.74, 4, 10)),
    new THREE.LineBasicMaterial({ color: 0x9be7f7 }),
  );
  wire.rotation.z = Math.PI / 2;
  group.add(wire);

  group.scale.setScalar(spec.scale);
  return group;
}

function standInSpec(hull: HullKind, cargo: number | null) {
  const size = Math.min(1.45, 0.85 + Math.log10((cargo ?? 8) + 1) * 0.18);
  if (hull === "fighter") return { length: 2.4, height: 0.38, width: 0.7, wing: 2.4, scale: size };
  if (hull === "starter") return { length: 2.1, height: 0.5, width: 0.85, wing: 1.8, scale: size };
  if (hull === "gunship") return { length: 2.8, height: 0.7, width: 1.05, wing: 1.7, scale: size };
  if (hull === "cargo") return { length: 3.1, height: 0.85, width: 1.2, wing: 1.3, scale: size };
  if (hull === "capital") return { length: 4.2, height: 1.05, width: 1.35, wing: 1.15, scale: Math.max(size, 1.15) };
  if (hull === "mining") return { length: 2.6, height: 0.8, width: 1.15, wing: 1.4, scale: size };
  if (hull === "ground") return { length: 2.2, height: 0.7, width: 1.2, wing: 1, scale: 1 };
  return { length: 2.7, height: 0.62, width: 0.95, wing: 1.6, scale: size };
}
