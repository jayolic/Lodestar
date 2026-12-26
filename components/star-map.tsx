"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useLocale } from "@/components/locale-provider";
import { bodyImageSrc } from "@/lib/body-images";
import { focusPlanetUuid, moonsOf, placeMoonsAroundPlanet } from "@/lib/starmap-layout";
import type { GalaxySystem, MapBody, StarSystemId } from "@/lib/types";

export type StarMapRoute = {
  buyUuid: string | null;
  sellUuid: string | null;
  buyLabel: string;
  sellLabel: string;
  buySystem?: StarSystemId | null;
  sellSystem?: StarSystemId | null;
};

type StarMapProps = {
  mode: "galaxy" | StarSystemId;
  bodies: MapBody[];
  galaxy: GalaxySystem[];
  selectedUuid: string | null;
  highlightNames: string[];
  showOutposts: boolean;
  playerUuid?: string | null;
  playerLabel?: string | null;
  place?: string | null;
  route?: StarMapRoute | null;
  onSelectBody: (body: MapBody) => void;
  onSelectSystem: (system: StarSystemId) => void;
};

type Projected = {
  id: string;
  x: number;
  y: number;
  label: string;
  kind: string;
  radius: number;
  highlight: boolean;
  parentUuid: string | null;
  orbit: boolean;
  planetX?: number;
  planetY?: number;
};

export function StarMap({
  mode,
  bodies,
  galaxy,
  selectedUuid,
  highlightNames,
  showOutposts,
  playerUuid = null,
  playerLabel = null,
  place = null,
  route = null,
  onSelectBody,
  onSelectSystem,
}: StarMapProps) {
  const { t } = useLocale();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const view = useRef({ scale: 1, ox: 0, oy: 0 });
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const [size, setSize] = useState({ w: 640, h: 480 });
  const [hover, setHover] = useState<string | null>(null);
  const [imagesReady, setImagesReady] = useState(0);
  const imagesRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const projectedRef = useRef<Projected[]>([]);

  const focusedPlanet = useMemo(
    () => focusPlanetUuid(bodies, selectedUuid, playerUuid, [route?.buyUuid, route?.sellUuid]),
    [bodies, selectedUuid, playerUuid, route?.buyUuid, route?.sellUuid],
  );

  const visibleBodies = useMemo(() => {
    return bodies.filter((body) => {
      if (playerUuid && body.uuid === playerUuid) return true;
      if (route?.buyUuid === body.uuid || route?.sellUuid === body.uuid) return true;
      if (body.type === "Moon") return focusedPlanet != null && body.parentUuid === focusedPlanet;
      if (body.type === "Outpost" || body.type === "Asteroid" || body.type === "Asteroid_ValidQT") {
        return showOutposts;
      }
      return true;
    });
  }, [bodies, showOutposts, playerUuid, focusedPlanet, route?.buyUuid, route?.sellUuid]);

  const highlights = useMemo(
    () => new Set(highlightNames.map((name) => name.toLowerCase())),
    [highlightNames],
  );

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const observer = new ResizeObserver(() => {
      setSize({ w: wrap.clientWidth, h: wrap.clientHeight });
    });
    observer.observe(wrap);
    setSize({ w: wrap.clientWidth, h: wrap.clientHeight });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    view.current = { scale: 1, ox: 0, oy: 0 };
  }, [mode]);

  useEffect(() => {
    let cancelled = false;
    const names = new Set(
      visibleBodies.filter((body) => body.type === "Planet" || body.type === "Moon").map((body) => body.name),
    );
    for (const name of names) {
      if (imagesRef.current.has(name)) continue;
      const src = bodyImageSrc(name);
      if (!src) continue;
      const image = new Image();
      image.onload = () => {
        if (!cancelled) setImagesReady((count) => count + 1);
      };
      image.src = src;
      imagesRef.current.set(name, image);
    }
    return () => {
      cancelled = true;
    };
  }, [visibleBodies]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const factor = event.deltaY > 0 ? 0.9 : 1.1;
      view.current.scale = Math.min(8, Math.max(0.6, view.current.scale * factor));
      setSize((current) => ({ ...current }));
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.floor(size.w * dpr));
    canvas.height = Math.max(1, Math.floor(size.h * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const draw = () => {
      ctx.clearRect(0, 0, size.w, size.h);
      paintStars(ctx, size.w, size.h);

      const points =
        mode === "galaxy"
          ? projectGalaxy(galaxy, size.w, size.h, view.current)
          : projectBodies(visibleBodies, bodies, size.w, size.h, view.current, selectedUuid, highlights, focusedPlanet);

      projectedRef.current = points;

      if (mode === "galaxy") {
        drawGalaxyLinks(ctx, galaxy, points);
      }

      const planet = focusedPlanet ? points.find((point) => point.id === focusedPlanet) : null;
      const orbitRadius = points.find((point) => point.orbit)?.planetX != null && planet
        ? Math.hypot((points.find((point) => point.orbit)?.x ?? 0) - planet.x, (points.find((point) => point.orbit)?.y ?? 0) - planet.y)
        : 0;
      if (planet && orbitRadius > 0) {
        ctx.beginPath();
        ctx.strokeStyle = "rgba(186, 220, 232, 0.28)";
        ctx.lineWidth = 1;
        ctx.arc(planet.x, planet.y, orbitRadius, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (mode !== "galaxy") drawRoute(ctx, points, route);
      else drawGalaxyRoute(ctx, points, route);

      const labeled: { x: number; y: number; w: number }[] = [];
      const labelPriority = (point: Projected) =>
        point.id === selectedUuid || point.id === hover || point.highlight || point.id === route?.buyUuid || point.id === route?.sellUuid
          ? 0
          : point.kind === "Star"
            ? 1
            : point.kind === "Planet"
              ? 2
              : 3;
      const ordered = [...points].sort((a, b) => labelPriority(a) - labelPriority(b));

      for (const point of ordered) {
        const selected = point.id === selectedUuid;
        const onRoute = point.id === route?.buyUuid || point.id === route?.sellUuid;
        const active = selected || point.id === hover || point.highlight || onRoute;
        const image = imagesRef.current.get(point.label);
        const pictured = Boolean(image && image.complete && image.naturalWidth > 0 && (point.kind === "Planet" || point.kind === "Moon"));
        if (pictured && image) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(point.x, point.y, point.radius, 0, Math.PI * 2);
          ctx.clip();
          ctx.drawImage(image, point.x - point.radius, point.y - point.radius, point.radius * 2, point.radius * 2);
          ctx.restore();
        } else {
          ctx.beginPath();
          ctx.fillStyle = colorFor(point.kind, active);
          ctx.arc(point.x, point.y, point.radius + (active ? 1.5 : 0), 0, Math.PI * 2);
          ctx.fill();
        }
        if (active || pictured) {
          ctx.beginPath();
          ctx.strokeStyle = onRoute ? "rgba(244, 211, 138, 0.95)" : active ? "rgba(232, 244, 255, 0.9)" : "rgba(186, 220, 232, 0.55)";
          ctx.lineWidth = active ? 1.5 : 1;
          ctx.arc(point.x, point.y, point.radius + (active ? 4 : 1.5), 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      for (const point of ordered) {
        const selected = point.id === selectedUuid;
        const onRoute = point.id === route?.buyUuid || point.id === route?.sellUuid;
        const active = selected || point.id === hover || point.highlight || onRoute;
        const wantsLabel =
          point.id === playerUuid ||
          point.radius >= 4 ||
          active ||
          point.kind === "Star" ||
          point.kind === "Planet" ||
          point.kind === "Moon" ||
          mode === "galaxy";
        if (!wantsLabel) continue;
        ctx.font = `${point.kind === "Star" || mode === "galaxy" ? 12 : 11}px ui-sans-serif, sans-serif`;
        const width = ctx.measureText(point.label).width;
        let labelX: number;
        let labelY: number;
        if (point.orbit && point.planetX != null && point.planetY != null) {
          const dx = point.x - point.planetX;
          const dy = point.y - point.planetY;
          const length = Math.hypot(dx, dy) || 1;
          const ox = dx / length;
          const oy = dy / length;
          const reach = point.radius + 10;
          labelX = point.x + ox * reach - (ox < 0 ? width : 0);
          labelY = point.y + oy * (reach + 4) + (oy < 0 ? -2 : 10);
          labelX = Math.min(Math.max(4, labelX), size.w - width - 4);
          labelY = Math.min(Math.max(12, labelY), size.h - 6);
        } else {
          labelX = Math.min(Math.max(4, point.x + point.radius + 6), size.w - width - 4);
          labelY = point.y + 3;
          const hits = (y: number) =>
            labeled.some((other) => Math.abs(other.y - y) < 12 && labelX < other.x + other.w + 6 && labelX + width + 6 > other.x);
          while (hits(labelY) && labelY < size.h - 8) labelY += 12;
          if (hits(labelY) && !active) continue;
        }
        labeled.push({ x: labelX, y: labelY, w: width });
        ctx.fillStyle = active ? "#f4fbff" : "rgba(214, 230, 240, 0.82)";
        ctx.fillText(point.label, labelX, labelY);
      }

      if (route) drawRouteLabels(ctx, points, route, mode === "galaxy");

      const you = playerUuid ? points.find((point) => point.id === playerUuid) : null;
      if (you) {
        ctx.beginPath();
        ctx.strokeStyle = "#f4d38a";
        ctx.lineWidth = 2;
        ctx.arc(you.x, you.y, you.radius + 8, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.fillStyle = "#f4d38a";
        ctx.arc(you.x, you.y, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = "12px ui-sans-serif, sans-serif";
        ctx.fillStyle = "#f4d38a";
        ctx.fillText(playerLabel ? `You · ${playerLabel}` : "You", you.x + 10, you.y - 10);
      }
    };

    draw();
  }, [size, mode, visibleBodies, bodies, galaxy, selectedUuid, hover, highlights, playerUuid, playerLabel, imagesReady, focusedPlanet, route]);

  function hitTest(clientX: number, clientY: number): Projected | null {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    let best: Projected | null = null;
    let bestDist = Number.POSITIVE_INFINITY;
    const pictured = projectedRef.current.filter((point) => point.kind === "Planet" || point.kind === "Moon");
    for (const point of pictured) {
      const dist = Math.hypot(point.x - x, point.y - y);
      if (dist <= point.radius + 4 && dist < bestDist) {
        best = point;
        bestDist = dist;
      }
    }
    if (best) return best;
    for (const point of projectedRef.current) {
      const dist = Math.hypot(point.x - x, point.y - y);
      const reach = point.kind === "Planet" || point.kind === "Moon" ? point.radius + 8 : 10;
      if (dist < reach && dist < bestDist) {
        best = point;
        bestDist = dist;
      }
    }
    return best;
  }

  return (
    <div ref={wrapRef} className="relative h-full min-h-[280px] w-full overflow-hidden">
      <canvas
        ref={canvasRef}
        className="h-full w-full cursor-grab touch-none active:cursor-grabbing"
        style={{ width: size.w, height: size.h }}
        onPointerDown={(event) => {
          drag.current = {
            x: event.clientX,
            y: event.clientY,
            ox: view.current.ox,
            oy: view.current.oy,
          };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (drag.current) {
            const dx = event.clientX - drag.current.x;
            const dy = event.clientY - drag.current.y;
            if (Math.hypot(dx, dy) > 3) {
              view.current.ox = drag.current.ox + dx;
              view.current.oy = drag.current.oy + dy;
              setHover(null);
              setSize((current) => ({ ...current }));
            }
            return;
          }
          const hit = hitTest(event.clientX, event.clientY);
          setHover(hit?.id ?? null);
        }}
        onPointerUp={(event) => {
          const start = drag.current;
          drag.current = null;
          if (!start) return;
          const moved = Math.hypot(event.clientX - start.x, event.clientY - start.y);
          if (moved > 4) return;
          const hit = hitTest(event.clientX, event.clientY);
          if (!hit) return;
          if (mode === "galaxy") {
            onSelectSystem(hit.id as StarSystemId);
            return;
          }
          const body = bodies.find((item) => item.uuid === hit.id);
          if (body) onSelectBody(body);
        }}
      />
      <div className="pointer-events-none absolute bottom-3 left-3 max-w-[46%] font-mono text-[10px] tracking-[0.18em] text-cyan-100/60 uppercase">
        {mode === "galaxy" ? t("mapHintGalaxy") : t(mode)} · {t("mapHint")}
      </div>
      <div className="pointer-events-none absolute right-3 bottom-3 max-w-[42%] truncate rounded-sm border border-cyan-200/20 bg-[#070b10]/82 px-1.5 py-0.5 text-[10px] leading-4 text-cyan-50">
        {t("whereYouAre")} · {place ?? playerLabel ?? t("noPlaceReported")}
      </div>
    </div>
  );
}

function projectBodies(
  visible: MapBody[],
  allBodies: MapBody[],
  width: number,
  height: number,
  view: { scale: number; ox: number; oy: number },
  selectedUuid: string | null,
  highlights: Set<string>,
  focusedPlanet: string | null,
): Projected[] {
  const layoutBodies = allBodies.filter((body) => body.type !== "Moon");
  if (layoutBodies.length === 0) return [];
  const xs = layoutBodies.map((body) => body.x);
  const ys = layoutBodies.map((body) => body.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const spanX = Math.max(1, maxX - minX);
  const spanY = Math.max(1, maxY - minY);
  const pad = 72;
  const fit = Math.min((width - pad * 2) / spanX, (height - pad * 2) / spanY);

  const projected = visible.map((body) => {
    const nx = (body.x - minX) / spanX - 0.5;
    const ny = (body.y - minY) / spanY - 0.5;
    return {
      id: body.uuid,
      x: width / 2 + nx * spanX * fit * view.scale + view.ox,
      y: height / 2 + ny * spanY * fit * view.scale + view.oy,
      label: body.name,
      kind: body.jump ? "Jump" : body.type,
      radius: radiusFor(body),
      highlight: highlights.has(body.name.toLowerCase()) || body.uuid === selectedUuid,
      parentUuid: body.parentUuid,
      orbit: false,
    } satisfies Projected;
  });

  if (!focusedPlanet) return projected;
  const planet = projected.find((point) => point.id === focusedPlanet);
  if (!planet) return projected;
  const moonBodies = moonsOf(visible, focusedPlanet);
  const placed = placeMoonsAroundPlanet(
    { id: planet.id, x: planet.x, y: planet.y, radius: planet.radius },
    moonBodies.map((moon) => {
      const current = projected.find((point) => point.id === moon.uuid);
      return {
        id: moon.uuid,
        x: current?.x ?? planet.x,
        y: current?.y ?? planet.y,
        radius: current?.radius ?? 11,
      };
    }),
  );
  const byId = new Map(placed.moons.map((moon) => [moon.id, moon]));
  return projected.map((point) => {
    const moon = byId.get(point.id);
    if (!moon) return point;
    return {
      ...point,
      x: moon.x,
      y: moon.y,
      orbit: true,
      planetX: planet.x,
      planetY: planet.y,
    };
  });
}

function projectGalaxy(
  systems: GalaxySystem[],
  width: number,
  height: number,
  view: { scale: number; ox: number; oy: number },
): Projected[] {
  if (systems.length === 0) return [];
  const xs = systems.map((system) => system.x);
  const ys = systems.map((system) => system.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const spanX = Math.max(1, maxX - minX);
  const spanY = Math.max(1, maxY - minY);
  const fit = Math.min((width - 120) / spanX, (height - 120) / spanY);

  return systems.map((system) => ({
    id: system.id,
    x: width / 2 + ((system.x - minX) / spanX - 0.5) * spanX * fit * view.scale + view.ox,
    y: height / 2 - ((system.y - minY) / spanY - 0.5) * spanY * fit * view.scale + view.oy,
    label: system.name,
    kind: "Star",
    radius: 7,
    highlight: false,
    parentUuid: null,
    orbit: false,
  }));
}

function drawRoute(ctx: CanvasRenderingContext2D, points: Projected[], route: StarMapRoute | null) {
  if (!route?.buyUuid || !route.sellUuid) return;
  const from = points.find((point) => point.id === route.buyUuid);
  const to = points.find((point) => point.id === route.sellUuid);
  if (!from || !to) return;
  strokeRoute(ctx, from, to);
}

function drawGalaxyRoute(ctx: CanvasRenderingContext2D, points: Projected[], route: StarMapRoute | null) {
  if (!route?.buySystem || !route.sellSystem) return;
  const from = points.find((point) => point.id === route.buySystem);
  const to = points.find((point) => point.id === route.sellSystem);
  if (!from || !to) return;
  strokeRoute(ctx, from, to);
}

function strokeRoute(ctx: CanvasRenderingContext2D, from: Projected, to: Projected) {
  ctx.save();
  ctx.strokeStyle = "rgba(244, 211, 138, 0.95)";
  ctx.lineWidth = 2;
  ctx.setLineDash([7, 5]);
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

function drawRouteLabels(
  ctx: CanvasRenderingContext2D,
  points: Projected[],
  route: StarMapRoute,
  galaxy: boolean,
) {
  const from = galaxy
    ? points.find((point) => point.id === route.buySystem)
    : points.find((point) => point.id === route.buyUuid);
  const to = galaxy
    ? points.find((point) => point.id === route.sellSystem)
    : points.find((point) => point.id === route.sellUuid);
  if (!from || !to) return;
  markRouteEnd(ctx, from, `Buy · ${route.buyLabel}`, -1);
  markRouteEnd(ctx, to, `Sell · ${route.sellLabel}`, 1);
}

function markRouteEnd(ctx: CanvasRenderingContext2D, point: Projected, label: string, side: number) {
  ctx.beginPath();
  ctx.fillStyle = "#f4d38a";
  ctx.arc(point.x, point.y, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = "11px ui-sans-serif, sans-serif";
  ctx.fillStyle = "#f4d38a";
  const width = ctx.measureText(label).width;
  const labelX = side < 0 ? point.x - point.radius - 8 - width : point.x + point.radius + 8;
  ctx.fillText(label, labelX, point.y - point.radius - 8);
}

function drawGalaxyLinks(
  ctx: CanvasRenderingContext2D,
  systems: GalaxySystem[],
  points: Projected[],
) {
  const byId = new Map(points.map((point) => [point.id, point]));
  ctx.strokeStyle = "rgba(125, 211, 232, 0.35)";
  ctx.lineWidth = 1;
  for (const system of systems) {
    const from = byId.get(system.id);
    if (!from) continue;
    for (const link of system.links) {
      if (link <= system.id) continue;
      const to = byId.get(link);
      if (!to) continue;
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
    }
  }
}

function radiusFor(body: MapBody): number {
  if (body.type === "Star") return 8;
  if (body.type === "Planet") return 22;
  if (body.type === "Moon") return 11;
  if (body.jump || body.type === "LandingZone" || body.type === "Manmade") return 3.5;
  return 2;
}

function colorFor(kind: string, active: boolean): string {
  if (active) return "#f4d38a";
  if (kind === "Star") return "#f6e7b2";
  if (kind === "Planet") return "#7dd3e8";
  if (kind === "Moon") return "#9fb4c8";
  if (kind === "Jump") return "#e7b6ff";
  if (kind === "LandingZone" || kind === "Manmade") return "#8ee0c5";
  return "#6f8799";
}

function paintStars(ctx: CanvasRenderingContext2D, width: number, height: number) {
  ctx.fillStyle = "#070b10";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "rgba(190, 220, 235, 0.35)";
  for (let i = 0; i < 80; i += 1) {
    const x = (i * 97) % width;
    const y = (i * 53) % height;
    ctx.fillRect(x, y, 1, 1);
  }
}
