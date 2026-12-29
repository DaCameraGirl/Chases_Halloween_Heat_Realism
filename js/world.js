import * as THREE from "three";
import { instance, rigVehicle } from "./cityAssets.js?v=1.1.1";

// Helper to create procedural canvas textures
function createCanvasTexture(width, height, painter) {
  const element = document.createElement("canvas");
  element.width = width;
  element.height = height;
  const ctx = element.getContext("2d");
  painter(ctx, width, height);
  const texture = new THREE.CanvasTexture(element);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createLabelTexture(text, options = {}) {
  const {
    width = 512,
    height = 168,
    background = "#0b0f1b",
    accent = "#ff8f3d",
    foreground = "#f6ede6",
    secondary = "#aeb6d0"
  } = options;
  return createCanvasTexture(width, height, (ctx, w, h) => {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.fillStyle = accent;
    ctx.fillRect(18, 18, w - 36, 28);
    ctx.fillStyle = background;
    ctx.font = "700 26px sans-serif";
    ctx.fillText("LOS PUMPKINTOS", 32, 40);
    ctx.fillStyle = foreground;
    ctx.font = "700 52px sans-serif";
    ctx.fillText(text, 30, 102);
    ctx.fillStyle = secondary;
    ctx.font = "500 24px sans-serif";
    ctx.fillText("Open late. Haunted always.", 30, 138);
  });
}

function createBadgeTexture(text, options = {}) {
  const {
    width = 160,
    height = 160,
    background = "#1a1f2e",
    accent = "#ffcf5a",
    foreground = "#f7f2e8"
  } = options;
  return createCanvasTexture(width, height, (ctx, w, h) => {
    ctx.fillStyle = background;
    ctx.beginPath();
    ctx.roundRect(10, 10, w - 20, h - 20, 24);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 10;
    ctx.stroke();
    ctx.fillStyle = foreground;
    ctx.font = "700 72px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, w / 2, h / 2 + 4);
  });
}

// Procedural textures for 4 different carved Jack-o'-lantern face designs
function createJackOLanternTexture(designIndex) {
  return createCanvasTexture(256, 128, (ctx, w, h) => {
    // Orange skin background
    ctx.fillStyle = "#d76618";
    ctx.fillRect(0, 0, w, h);
    
    // Glowing paint
    ctx.fillStyle = "#ffe045";
    ctx.shadowBlur = 8;
    ctx.shadowColor = "#ff7700";
    
    if (designIndex === 0) {
      // 1. Classic Spooky Face
      // Left eye
      ctx.beginPath();
      ctx.moveTo(w * 0.28, h * 0.36);
      ctx.lineTo(w * 0.40, h * 0.36);
      ctx.lineTo(w * 0.34, h * 0.22);
      ctx.closePath();
      ctx.fill();
      
      // Right eye
      ctx.beginPath();
      ctx.moveTo(w * 0.60, h * 0.36);
      ctx.lineTo(w * 0.72, h * 0.36);
      ctx.lineTo(w * 0.66, h * 0.22);
      ctx.closePath();
      ctx.fill();
      
      // Nose
      ctx.beginPath();
      ctx.moveTo(w * 0.46, h * 0.52);
      ctx.lineTo(w * 0.54, h * 0.52);
      ctx.lineTo(w * 0.50, h * 0.44);
      ctx.closePath();
      ctx.fill();
      
      // Jagged mouth
      ctx.beginPath();
      ctx.moveTo(w * 0.22, h * 0.65);
      ctx.lineTo(w * 0.32, h * 0.78);
      ctx.lineTo(w * 0.40, h * 0.70);
      ctx.lineTo(w * 0.50, h * 0.82);
      ctx.lineTo(w * 0.60, h * 0.70);
      ctx.lineTo(w * 0.68, h * 0.78);
      ctx.lineTo(w * 0.78, h * 0.65);
      ctx.lineTo(w * 0.70, h * 0.69);
      ctx.lineTo(w * 0.60, h * 0.60);
      ctx.lineTo(w * 0.50, h * 0.71);
      ctx.lineTo(w * 0.40, h * 0.60);
      ctx.lineTo(w * 0.30, h * 0.69);
      ctx.closePath();
      ctx.fill();
    } else if (designIndex === 1) {
      // 2. Cute / Happy Smile
      // Left eye (circle)
      ctx.beginPath();
      ctx.arc(w * 0.35, h * 0.30, 9, 0, Math.PI * 2);
      ctx.fill();
      
      // Right eye (circle)
      ctx.beginPath();
      ctx.arc(w * 0.65, h * 0.30, 9, 0, Math.PI * 2);
      ctx.fill();
      
      // Nose (tiny circle)
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.48, 5, 0, Math.PI * 2);
      ctx.fill();
      
      // Smile with teeth
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.58, 20, 0, Math.PI);
      ctx.fill();
    } else if (designIndex === 2) {
      // 3. Angry / Scary Face
      // Left eye (slant)
      ctx.beginPath();
      ctx.moveTo(w * 0.24, h * 0.22);
      ctx.lineTo(w * 0.40, h * 0.34);
      ctx.lineTo(w * 0.28, h * 0.37);
      ctx.closePath();
      ctx.fill();
      
      // Right eye (slant)
      ctx.beginPath();
      ctx.moveTo(w * 0.76, h * 0.22);
      ctx.lineTo(w * 0.60, h * 0.34);
      ctx.lineTo(w * 0.72, h * 0.37);
      ctx.closePath();
      ctx.fill();
      
      // Nose
      ctx.beginPath();
      ctx.moveTo(w * 0.46, h * 0.46);
      ctx.lineTo(w * 0.54, h * 0.46);
      ctx.lineTo(w * 0.50, h * 0.56);
      ctx.closePath();
      ctx.fill();
      
      // Scary mouth with fangs
      ctx.beginPath();
      ctx.moveTo(w * 0.20, h * 0.64);
      ctx.lineTo(w * 0.32, h * 0.70);
      ctx.lineTo(w * 0.35, h * 0.77); // fang L
      ctx.lineTo(w * 0.38, h * 0.70);
      ctx.lineTo(w * 0.50, h * 0.74);
      ctx.lineTo(w * 0.62, h * 0.70);
      ctx.lineTo(w * 0.65, h * 0.77); // fang R
      ctx.lineTo(w * 0.68, h * 0.70);
      ctx.lineTo(w * 0.80, h * 0.64);
      ctx.lineTo(w * 0.68, h * 0.83);
      ctx.lineTo(w * 0.50, h * 0.86);
      ctx.lineTo(w * 0.32, h * 0.83);
      ctx.closePath();
      ctx.fill();
    } else {
      // 4. Shocked / Ghost Face
      // Left eye (oval)
      ctx.beginPath();
      ctx.ellipse(w * 0.33, h * 0.30, 8, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      
      // Right eye (oval)
      ctx.beginPath();
      ctx.ellipse(w * 0.67, h * 0.30, 8, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      
      // Shocked mouth (big oval)
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.69, 14, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

export function createWorld(scene, assets = null) {
  const A = assets;
  const P = name => (A && A.props[name] ? instance(A.props[name]) : null);
  const repeatTex = (t, rx, ry) => { const c = t.clone(); c.repeat.set(rx, ry); c.needsUpdate = true; return c; };
  const world = {
    roads: [],
    lamps: [],
    houses: [],
    solids: [],
    trees: [],
    pumpkins: [],
    cars: [],
    graves: [],
    kids: [],
    ghosts: [],
    candies: [],
    zones: [],
    updateCarSolid(car) {
      const a = car.angle ?? car.rotation ?? 0;
      const hl = A ? 2.3 : 1.5, hw = A ? 0.95 : 0.85; // half length, half width
      const ex = Math.abs(Math.sin(a)) * hl + Math.abs(Math.cos(a)) * hw;
      const ez = Math.abs(Math.cos(a)) * hl + Math.abs(Math.sin(a)) * hw;
      const p = car.group.position;
      Object.assign(car.solid, { minX: p.x - ex, maxX: p.x + ex, minZ: p.z - ez, maxZ: p.z + ez });
    },
    signs: [],
    leaves: []
  };

  const worldBounds = 48;

  // Generate 4 distinct textures for variety
  const jackOLanternTextures = [
    createJackOLanternTexture(0),
    createJackOLanternTexture(1),
    createJackOLanternTexture(2),
    createJackOLanternTexture(3)
  ];

  // Ground Textures (Grainy & Cracked Asphalt)
  const asphaltTexture = createCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = "#3b3e48";
    ctx.fillRect(0, 0, w, h);

    // Fine grain road noise
    for (let i = 0; i < 4000; i++) {
      const alpha = 0.04 + Math.random() * 0.06;
      ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
      const size = 1 + Math.random() * 1.5;
      ctx.fillRect(Math.random() * w, Math.random() * h, size, size);
    }

    // Branching road cracks
    ctx.strokeStyle = "rgba(0, 0, 0, 0.76)";
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 20; i++) {
      ctx.beginPath();
      let startX = Math.random() * w;
      let startY = Math.random() * h;
      ctx.moveTo(startX, startY);
      for (let j = 0; j < 5; j++) {
        startX += (Math.random() - 0.5) * 48;
        startY += (Math.random() - 0.5) * 48;
        ctx.lineTo(startX, startY);
      }
      ctx.stroke();
    }
  });
  asphaltTexture.wrapS = THREE.RepeatWrapping;
  asphaltTexture.wrapT = THREE.RepeatWrapping;
  asphaltTexture.repeat.set(6, 6);

  const grassTexture = createCanvasTexture(512, 512, (ctx, w, h) => {
    const gradient = ctx.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, "#2c4a2f");
    gradient.addColorStop(1, "#203a24");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      const alpha = 0.05 + Math.random() * 0.08;
      const size = 1 + Math.random() * 2;
      ctx.fillStyle = `rgba(101, 164, 103, ${alpha})`;
      ctx.fillRect(Math.random() * w, Math.random() * h, size, size);
    }
  });
  grassTexture.wrapS = THREE.RepeatWrapping;
  grassTexture.wrapT = THREE.RepeatWrapping;
  grassTexture.repeat.set(20, 20);

  // Spooky Moon & glow sky
  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(3.4, 24, 24),
    new THREE.MeshBasicMaterial({ color: 0xc6e6ff })
  );
  moon.position.set(-60, 40, -80);
  scene.add(moon);

  const skyGlow = new THREE.Mesh(
    new THREE.SphereGeometry(18, 24, 24),
    new THREE.MeshBasicMaterial({ color: 0x7e93ff, transparent: true, opacity: 0.06 })
  );
  skyGlow.position.copy(moon.position);
  scene.add(skyGlow);

  // Ground plane
  const grass = new THREE.Mesh(
    new THREE.PlaneGeometry(180, 180),
    A ? new THREE.MeshStandardMaterial({ map: repeatTex(A.textures.grass, 45, 45), normalMap: repeatTex(A.textures.grass_n, 45, 45), normalScale: new THREE.Vector2(0.6, 0.6), color: 0x8a9478, roughness: 0.95 })
      : new THREE.MeshStandardMaterial({ map: grassTexture, color: 0xd1ffd1, roughness: 1, metalness: 0 })
  );
  grass.rotation.x = -Math.PI / 2;
  grass.receiveShadow = true;
  scene.add(grass);

  const asphaltMaterial = new THREE.MeshStandardMaterial({
    map: asphaltTexture,
    color: 0xdfe5ff,
    roughness: 0.38, // Wet sheen without turning the road black
    metalness: 0.08
  });

  // ROADS WITH CONCRETE SIDEWALKS, DOUBLE YELLOW STRIPES, AND WOODEN GUARDRAILS
  const ROAD_LAYOUT = [
    // North-south avenue ends at the Hex Market forecourt instead of running through it.
    [0, 8, 16, 74, 0],
    [0, 0, 90, 16, 0],
    [-26, 14, 38, 12, Math.PI * 0.14],
    // South-east connector re-routed so it links both avenues and clears the Hearse Garage.
    [24, -11, 34, 12, -Math.PI * 0.12]
  ];
  // World <-> road-local transforms (matches Object3D rotation.y).
  const toWorld = (x, z, r, lx, lz) => [x + lx * Math.cos(r) + lz * Math.sin(r), z - lx * Math.sin(r) + lz * Math.cos(r)];
  const toLocal = (x, z, r, wx, wz) => { const dx = wx - x, dz = wz - z; return [dx * Math.cos(r) - dz * Math.sin(r), dx * Math.sin(r) + dz * Math.cos(r)]; };
  function nearOtherRoad(self, wx, wz, margin = 3.5) {
    return ROAD_LAYOUT.some(rd => {
      if (rd === self) return false;
      const [lx, lz] = toLocal(rd[0], rd[1], rd[4], wx, wz);
      return Math.abs(lx) < rd[2] / 2 + margin && Math.abs(lz) < rd[3] / 2 + margin;
    });
  }

  function addRoad(x, z, width, depth, rotation = 0, layoutEntry = null) {
    const roadMat = A ? new THREE.MeshStandardMaterial({ map: repeatTex(A.textures.asphalt, width / 4, depth / 4), normalMap: repeatTex(A.textures.asphalt_n, width / 4, depth / 4), color: 0xb8bcc8, roughness: 0.42, metalness: 0.05 }) : asphaltMaterial;
    const road = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), roadMat);
    road.rotation.x = -Math.PI / 2;
    road.rotation.z = rotation;
    road.position.set(x, 0.02, z);
    if (A && rotation !== 0) {
      // Connector streets: asphalt over the avenue with a dashed centre line that stops short of
      // the junctions, so no sidewalks or edge paint get drawn across the intersections.
      roadMat.polygonOffset = true; roadMat.polygonOffsetFactor = -1;
      road.position.y = 0.022; road.receiveShadow = true; scene.add(road); world.roads.push(road);
      const dashMat = new THREE.MeshStandardMaterial({ color: 0x9a7a1c, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -3 });
      const g = new THREE.Group();
      for (let s = -width / 2 + 11; s < width / 2 - 11; s += 4) {
        const d = new THREE.Mesh(new THREE.PlaneGeometry(2, 0.14), dashMat); d.rotation.x = -Math.PI / 2; d.position.set(s + 1, 0.03, 0); g.add(d);
      }
      g.position.set(x, 0, z); g.rotation.y = rotation; scene.add(g);
      return;
    }
    road.receiveShadow = true;
    scene.add(road);
    world.roads.push(road);

    // Double Solid Yellow Center lines (exactly like screenshot!)
    const yellowMat = new THREE.MeshBasicMaterial({ color: 0xffcc00 });
    const doubleLineGroup = new THREE.Group();

    const lineL = new THREE.Mesh(new THREE.PlaneGeometry(0.08, depth), yellowMat);
    lineL.position.set(-0.11, 0.025, 0);
    doubleLineGroup.add(lineL);

    const lineR = new THREE.Mesh(new THREE.PlaneGeometry(0.08, depth), yellowMat);
    lineR.position.set(0.11, 0.025, 0);
    doubleLineGroup.add(lineR);

    // White dashed border markings
    const whiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    if (A) {
      const paint = new THREE.MeshStandardMaterial({ color: 0x9c9a92, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 });
      for (const s of [-1, 1]) {
        const edge = new THREE.Mesh(new THREE.PlaneGeometry(0.15, depth - 1), paint);
        edge.rotation.x = -Math.PI / 2; edge.position.set(s * (width / 2 - 0.45), 0.026, 0);
        doubleLineGroup.add(edge);
      }
      lineL.rotation.x = lineR.rotation.x = -Math.PI / 2;
    }
    const dashCount = A ? 0 : Math.max(3, Math.floor(depth / 6));
    for (let i = 0; i < dashCount; i++) {
      const offset = -depth / 2 + 3 + i * ((depth - 6) / Math.max(1, dashCount - 1));
      
      const dashL = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 1.2), whiteMat);
      dashL.position.set(-width / 2.25, 0.025, offset);
      doubleLineGroup.add(dashL);

      const dashR = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 1.2), whiteMat);
      dashR.position.set(width / 2.25, 0.025, offset);
      doubleLineGroup.add(dashR);
    }

    doubleLineGroup.position.set(x, 0, z);
    doubleLineGroup.rotation.y = rotation;
    scene.add(doubleLineGroup);

    // Raised concrete sidewalks on both sides
    const concreteMat = A ? new THREE.MeshStandardMaterial({ map: repeatTex(A.textures.sidewalk, 2.2 / 3, depth / 3), normalMap: repeatTex(A.textures.sidewalk_n, 2.2 / 3, depth / 3), color: 0x84837f, roughness: 0.9 })
      : new THREE.MeshStandardMaterial({ color: 0x56575d, roughness: 0.9 });
    const sidewalkGroup = new THREE.Group();

    const walkL = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.2, depth), concreteMat);
    walkL.position.set(-width / 2 - 1.1, 0.1, 0);
    walkL.receiveShadow = true;
    walkL.castShadow = true;

    const walkR = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.2, depth), concreteMat);
    walkR.position.set(width / 2 + 1.1, 0.1, 0);
    walkR.receiveShadow = true;
    walkR.castShadow = true;

    sidewalkGroup.add(walkL, walkR);
    if (A) {
      const curbMat = new THREE.MeshStandardMaterial({ map: repeatTex(A.textures.curb, 1, depth / 2), color: 0x8f8e89, roughness: 0.85 });
      for (const s of [-1, 1]) {
        const curb = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, depth), curbMat);
        curb.position.set(s * (width / 2 + 0.11), 0.12, 0); curb.receiveShadow = true;
        sidewalkGroup.add(curb);
      }
    }
    sidewalkGroup.position.set(x, 0, z);
    sidewalkGroup.rotation.y = rotation;
    scene.add(sidewalkGroup);

    // Wooden Protective Guardrails (exactly like screenshot!)
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6e4e3b, roughness: 0.95 });
    const guardGroup = new THREE.Group();

    // Segmented guardrail: 10 m runs with 4 m pedestrian gaps, skipped at
    // intersections so streets, sidewalks and lots stay connected.
    const segLen = 10, gap = 4, railX = -width / 2 - 0.1;
    for (let s = -depth / 2 + 1; !A && s + segLen <= depth / 2 - 1; s += segLen + gap) {
      const mid = s + segLen / 2;
      const [cx, cz] = toWorld(x, z, rotation, railX, mid);
      const [ax, az] = toWorld(x, z, rotation, railX, s);
      const [bx, bz] = toWorld(x, z, rotation, railX, s + segLen);
      if (nearOtherRoad(layoutEntry, cx, cz) || nearOtherRoad(layoutEntry, ax, az) || nearOtherRoad(layoutEntry, bx, bz)) continue;
      if (Math.abs(cx) > 46 || Math.abs(cz) > 46) continue;
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, segLen), woodMat);
      rail.position.set(railX, 0.72, mid);
      rail.castShadow = true;
      guardGroup.add(rail);
      for (const p of [s, mid, s + segLen]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.8, 8), woodMat);
        post.position.set(railX, 0.4, p);
        post.castShadow = true;
        guardGroup.add(post);
      }
      // Collision follows the rotated segment (sampled as small boxes along it).
      const steps = Math.ceil(segLen / 1.5);
      for (let k = 0; k <= steps; k++) {
        const [px, pz] = toWorld(x, z, rotation, railX, s + (segLen * k) / steps);
        world.solids.push({ minX: px - 0.3, maxX: px + 0.3, minZ: pz - 0.3, maxZ: pz + 0.3, maxY: 1.0 });
      }
    }

    guardGroup.position.set(x, 0, z);
    guardGroup.rotation.y = rotation;
    scene.add(guardGroup);
  }

  for (const rd of ROAD_LAYOUT) addRoad(rd[0], rd[1], rd[2], rd[3], rd[4], rd);

  if (A) {
    // Zebra crossings and stop bars on all four approaches of the central intersection.
    const paint = new THREE.MeshStandardMaterial({ color: 0x9c9a92, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -3 });
    const stripe = new THREE.PlaneGeometry(0.55, 3.2);
    for (let q = 0; q < 4; q++) {
      const g = new THREE.Group(); g.rotation.y = q * Math.PI / 2;
      for (let k = -6; k <= 6; k++) {
        const m = new THREE.Mesh(stripe, paint); m.rotation.x = -Math.PI / 2; m.position.set(k * 1.15, 0.027, 10.2); g.add(m);
      }
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 0.45), paint); bar.rotation.x = -Math.PI / 2; bar.position.set(q % 2 ? 3.9 : -3.9, 0.027, 12.4);
      g.add(bar); scene.add(g);
    }
  }

  // LAMPS
  function createLamp(x, z) {
    const group = new THREE.Group();

    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.18, 5, 8),
      new THREE.MeshStandardMaterial({ color: 0x2d3443, roughness: 0.95 })
    );
    pole.position.y = 2.5;
    if (A) group.add(P("lamp")); else group.add(pole);

    const arm = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.16, 1.2),
      new THREE.MeshStandardMaterial({ color: 0x2d3443, roughness: 0.95 })
    );
    arm.position.set(0.45, 4.65, 0);
    if (!A) group.add(arm);

    const lantern = new THREE.Mesh(
      new THREE.BoxGeometry(0.44, 0.54, 0.44),
      new THREE.MeshStandardMaterial({ color: 0xffbc7d, emissive: 0xff8c39, emissiveIntensity: 1.5, roughness: 0.35 })
    );
    lantern.position.set(0.9, 4.35, 0);
    if (!A) group.add(lantern);

    const light = new THREE.PointLight(0xff9e57, 1.5, 14, 2);
    light.position.set(0.9, 4.3, 0);
    light.castShadow = true;
    light.shadow.mapSize.width = 512;
    light.shadow.mapSize.height = 512;
    light.shadow.bias = -0.002;
    group.add(light);

    // Dynamic volumetric light cone to simulate atmospheric fog/mist!
    const coneGeom = new THREE.CylinderGeometry(0.15, 2.8, 4.3, 16, 1, true);
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0xff9e57,
      transparent: true,
      opacity: A ? 0.07 : 0.14,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });
    const glowCone = new THREE.Mesh(coneGeom, coneMat);
    glowCone.position.set(0.9, 2.15, 0);
    group.add(glowCone);

    group.position.set(x, 0, z);
    scene.add(group);
    world.lamps.push({ group, light, x, z, phase: Math.random() * Math.PI * 2 });

    // Collisions for lamp bases
    world.solids.push({
      minX: x - 0.3,
      maxX: x + 0.3,
      minZ: z - 0.3,
      maxZ: z + 0.3
    });
  }

  [
    [-16, -10], [-12, 15], [-10.5, -22], [16, 11], [20, -19.5], [-25, 26], [28, 25], [-31, -24]
  ].forEach(([x, z]) => createLamp(x, z));

  // GLOWING PUMPKIN HOUSE (COSTUME BLENDER HOUSE - Hollow inside!)
  function createPumpkinHouse(x, z, config) {
    const group = new THREE.Group();
    const segmentCount = 10;
    const orangeMat = new THREE.MeshStandardMaterial({
      color: 0xd76618,
      roughness: 0.72,
      metalness: 0.05,
      emissive: 0x3d1100,
      emissiveIntensity: 0.3
    });

    // Ribbed segments
    for (let i = 0; i < segmentCount; i++) {
      const seg = new THREE.Mesh(
        new THREE.SphereGeometry(3.6, 16, 16),
        orangeMat
      );
      seg.scale.set(1.08, 0.85, 0.78);
      seg.rotation.y = (i / segmentCount) * Math.PI;
      group.add(seg);
    }

    // Stem
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.3, 0.7, 1.8, 8),
      new THREE.MeshStandardMaterial({ color: 0x224411, roughness: 1 })
    );
    stem.position.y = 2.9;
    stem.rotation.z = -0.15;
    group.add(stem);

    // Carved eye windows
    const faceColor = 0xffdf58;
    const glowMat = new THREE.MeshBasicMaterial({ color: faceColor });
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.8, 3), glowMat);
      eye.rotation.x = Math.PI / 2;
      eye.position.set(side * 1.3, 1.8, 2.85);
      group.add(eye);
    }

    // Hollow interior floor
    const interiorFloor = new THREE.Mesh(
      new THREE.BoxGeometry(4.8, 0.14, 4.8),
      new THREE.MeshStandardMaterial({ color: 0x24112e, emissive: 0x0f0516, emissiveIntensity: 0.45 })
    );
    interiorFloor.position.set(0, 0.07, 0);
    group.add(interiorFloor);

    // Costume Crypt clothing hangers inside!
    const rackBase = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 0.24, 0.8),
      new THREE.MeshStandardMaterial({ color: 0x2c1f30 })
    );
    rackBase.position.set(0, 0.12, -1.2);
    group.add(rackBase);

    for (const side of [-1, 1]) {
      const hanger = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.04, 1.2, 8),
        new THREE.MeshStandardMaterial({ color: 0xcccccc, metalness: 0.5 })
      );
      hanger.position.set(side * 0.7, 1.0, -1.2);
      group.add(hanger);

      const costumeProp = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.2, 0.5, 4, 8),
        new THREE.MeshStandardMaterial({ color: side < 0 ? 0xff5555 : 0x9955ff, roughness: 0.6 })
      );
      costumeProp.position.set(side * 0.7, 1.1, -1.2);
      group.add(costumeProp);
    }

    // Dynamic Shop light
    const shopLight = new THREE.PointLight(0xff7700, 2.0, 16, 1.5);
    shopLight.position.set(0, 1.5, 0.5);
    group.add(shopLight);

    if (config.sign) {
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(5.4, 1.5),
        new THREE.MeshBasicMaterial({
          map: createLabelTexture(config.sign, {
            background: "#120913",
            accent: config.signAccent,
            foreground: "#f6ede6",
            secondary: "#aeb6d0"
          }),
          transparent: true
        })
      );
      sign.position.set(0, 4.4, 1.8);
      group.add(sign);
      world.signs.push(sign);
    }

    group.position.set(x, 0, z);
    scene.add(group);

    world.houses.push({
      group,
      x,
      z,
      w: 7.2,
      d: 7.2,
      enterable: true
    });

    // U-shaped wall collisions: lets Chase enter the front door (Z > 0)!
    const r = 3.6;
    const wallThick = 0.45;
    world.solids.push(
      // Back wall
      { minX: x - r, maxX: x + r, minZ: z - r, maxZ: z - r + wallThick },
      // Open front: vehicles only are blocked
      { minX: x - r, maxX: x + r, minZ: z + r - 0.3, maxZ: z + r + 0.4, carOnly: true, maxY: 1.1 },
      // Left wall
      { minX: x - r, maxX: x - r + wallThick, minZ: z - r, maxZ: z + r },
      // Right wall
      { minX: x + r - wallThick, maxX: x + r, minZ: z - r, maxZ: z + r }
    );
  }

  // STANDARD HOUSES & ENTERABLE SHOPS
  const SIGN_TO_MODEL = { "Safehouse": "safehouse", "Candy Forge": "candy_forge", "Hearse Garage": "hearse_garage", "Hex Market": "hex_market", "Candy Mutation": "candy_mutation" };
  function createHouse(config) {
    const group = new THREE.Group();
    const modelId = config.model || SIGN_TO_MODEL[config.sign];
    const model = A && modelId ? A.buildings["Building_" + modelId] : null;
    const wallMaterial = new THREE.MeshStandardMaterial({ color: config.color, roughness: 0.94 });
    const wallDepth = 0.32;

    if (config.enterable) {
      // Draw hollow walls: back, left, right (leaving front open!)
      const backWall = new THREE.Mesh(
        new THREE.BoxGeometry(config.w, config.h, wallDepth),
        wallMaterial
      );
      backWall.position.set(0, config.h / 2, -config.d / 2 + wallDepth / 2);
      if (!model) group.add(backWall);

      const leftWall = new THREE.Mesh(
        new THREE.BoxGeometry(wallDepth, config.h, config.d),
        wallMaterial
      );
      leftWall.position.set(-config.w / 2 + wallDepth / 2, config.h / 2, 0);
      if (!model) group.add(leftWall);

      const rightWall = leftWall.clone();
      rightWall.position.x = config.w / 2 - wallDepth / 2;
      if (!model) group.add(rightWall);

      const fascia = new THREE.Mesh(
        new THREE.BoxGeometry(config.w, config.h * 0.26, wallDepth),
        wallMaterial
      );
      fascia.position.set(0, config.h * 0.88, config.d / 2 - wallDepth / 2);
      if (!model) group.add(fascia);

      // Interior floor
      const interiorFloor = new THREE.Mesh(
        new THREE.BoxGeometry(config.w * 0.88, 0.14, config.d * 0.78),
        new THREE.MeshStandardMaterial({ color: 0x2c2334, emissive: 0x130d18, emissiveIntensity: 0.45, roughness: 0.95 })
      );
      interiorFloor.position.set(0, 0.07, -0.1);
      if (!model) group.add(interiorFloor);

      const rackBase = new THREE.Mesh(
        new THREE.BoxGeometry(config.w * 0.42, 0.24, 0.9),
        new THREE.MeshStandardMaterial({ color: 0x352432, roughness: 0.9 })
      );
      rackBase.position.set(0, 0.12, -config.d * 0.1);
      group.add(rackBase);

      // Customize Interior Props depending on the shop sign!
      if (config.sign === "Candy Forge") {
        // Weapons/Bombs Rack: draw glowing candy bombs on the counter
        for (let i = -1; i <= 1; i++) {
          const bombProp = new THREE.Mesh(
            new THREE.SphereGeometry(0.15, 8, 8),
            new THREE.MeshStandardMaterial({ color: i === 0 ? 0xff8b2b : 0xb86bff, emissive: i === 0 ? 0xff5500 : 0x501577, emissiveIntensity: 2 })
          );
          bombProp.position.set(i * 0.35, 0.35, -config.d * 0.1);
          group.add(bombProp);
        }
      } else if (config.sign === "Candy Mutation") {
        // Hansel & Gretel Gingerbread gumdrop studs on the front wall
        for (let i = -2; i <= 2; i++) {
          const colors = [0xff3b30, 0xffcc00, 0x007aff, 0xff2d55, 0x34c759];
          const gumdrop = new THREE.Mesh(
            new THREE.SphereGeometry(0.18, 8, 8),
            new THREE.MeshStandardMaterial({ color: colors[(i + 2) % 5], roughness: 0.3 })
          );
          gumdrop.position.set(i * 1.2, config.h * 0.88, config.d / 2 + 0.05);
          group.add(gumdrop);
        }

        // White icing piping lines on the facade sides
        const icingL = new THREE.Mesh(
          new THREE.BoxGeometry(0.15, config.h * 0.7, 0.06),
          new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 })
        );
        icingL.position.set(-config.w / 2 + 0.2, config.h * 0.35, config.d / 2 + 0.02);
        group.add(icingL);

        const icingR = icingL.clone();
        icingR.position.x = config.w / 2 - 0.2;
        group.add(icingR);

        // BIG Witches Cauldron Pot!
        const cauldron = new THREE.Mesh(
          new THREE.CylinderGeometry(1.0, 1.25, 1.1, 16),
          new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.8 })
        );
        cauldron.position.set(0, 0.55, -config.d * 0.15);
        group.add(cauldron);

        // Angled cauldron warlock legs
        for (let i = 0; i < 3; i++) {
          const leg = new THREE.Mesh(
            new THREE.CylinderGeometry(0.08, 0.08, 0.5, 8),
            new THREE.MeshStandardMaterial({ color: 0x080808, roughness: 0.9 })
          );
          const angle = (i / 3) * Math.PI * 2;
          leg.position.set(Math.cos(angle) * 1.1, 0.2, -config.d * 0.15 + Math.sin(angle) * 1.1);
          leg.rotation.z = Math.cos(angle) * 0.3;
          leg.rotation.x = Math.sin(angle) * 0.3;
          group.add(leg);
        }

        // Cauldron Rim
        const rim = new THREE.Mesh(
          new THREE.TorusGeometry(1.0, 0.1, 8, 24),
          new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.8 })
        );
        rim.rotation.x = Math.PI / 2;
        rim.position.set(0, 1.1, -config.d * 0.15);
        group.add(rim);

        // Bubbling Cauldron liquid (larger radius)
        const liquid = new THREE.Mesh(
          new THREE.CircleGeometry(0.96, 16),
          new THREE.MeshStandardMaterial({ color: 0x1f3c0f, roughness: 0.2, metalness: 0.1 })
        );
        liquid.rotation.x = -Math.PI / 2;
        liquid.position.set(0, 1.05, -config.d * 0.15);
        group.add(liquid);

        const potionGlow = new THREE.PointLight(0x3a5f1b, 1.25, 10, 1.5);
        potionGlow.position.set(0, 1.3, -config.d * 0.15);
        group.add(potionGlow);

        world.cauldronPos = new THREE.Vector3(config.x, 1.05, config.z - config.d * 0.15);
      } else if (config.sign === "Hex Market") {
        // Ward shop: draw a glowing green ward sigil
        const sigil = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.16, 0),
          new THREE.MeshStandardMaterial({ color: 0x87ffb4, emissive: 0x3dfa7e, emissiveIntensity: 2.2 })
        );
        sigil.position.set(0, 0.38, -config.d * 0.1);
        group.add(sigil);
      } else if (config.sign === "Hearse Garage") {
        // Car shop: draw spare tyres stacked up
        for (let i = -1; i <= 1; i += 2) {
          const tire = new THREE.Mesh(
            new THREE.CylinderGeometry(0.24, 0.24, 0.15, 8),
            new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 1 })
          );
          tire.rotation.z = Math.PI / 2;
          tire.position.set(i * 0.9, 0.2, -config.d * 0.2);
          group.add(tire);
        }
      } else if (config.sign === "Safehouse") {
        // Healing box
        const medBox = new THREE.Mesh(
          new THREE.BoxGeometry(0.4, 0.3, 0.3),
          new THREE.MeshStandardMaterial({ color: 0xff4444 })
        );
        medBox.position.set(0, 0.35, -config.d * 0.1);
        group.add(medBox);
        
        const cross = new THREE.Mesh(
          new THREE.BoxGeometry(0.25, 0.08, 0.32),
          new THREE.MeshBasicMaterial({ color: 0xffffff })
        );
        cross.position.set(0, 0.505, -config.d * 0.1);
        group.add(cross);
      } else {
        // General hangers for houses
        for (const side of [-1, 1]) {
          const hanger = new THREE.Mesh(
            new THREE.CylinderGeometry(0.05, 0.05, 1.3, 8),
            new THREE.MeshStandardMaterial({ color: 0xd9cad8, metalness: 0.4, roughness: 0.35 })
          );
          hanger.position.set(side * 0.8, 1.08, -config.d * 0.1);
          group.add(hanger);

          const costume = new THREE.Mesh(
            new THREE.CapsuleGeometry(0.24, 0.58, 5, 10),
            new THREE.MeshStandardMaterial({
              color: side < 0 ? 0xff6b54 : 0x8b6cff,
              emissive: side < 0 ? 0x5a1e14 : 0x281254,
              emissiveIntensity: 0.2,
              roughness: 0.7
            })
          );
          costume.position.set(side * 0.8, 1.18, -config.d * 0.1);
          group.add(costume);
        }
      }

      // Lights
      const ceilingGlow = new THREE.PointLight(0xffddb0, 1.85, 16, 2);
      ceilingGlow.position.set(0, 3.15, -0.25);
      group.add(ceilingGlow);

      const fittingGlow = new THREE.PointLight(0xff74c7, 1.8, 14, 2);
      fittingGlow.position.set(0, 2.55, -0.55);
      group.add(fittingGlow);

      const doorwayGlow = new THREE.PointLight(0xffb45d, 1.35, 12, 2);
      doorwayGlow.position.set(0, 2.1, config.d * 0.34);
      group.add(doorwayGlow);

      const ceilingOrb = new THREE.Mesh(
        new THREE.SphereGeometry(0.12, 12, 12),
        new THREE.MeshBasicMaterial({ color: 0xffe0b8 })
      );
      ceilingOrb.position.set(0, 3.05, -0.2);
      group.add(ceilingOrb);
    } else {
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(config.w, config.h, config.d),
        wallMaterial
      );
      body.position.y = config.h / 2;
      if (!model) group.add(body);
    }

    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(Math.max(config.w, config.d) * 0.64, config.h * 0.82, 4),
      new THREE.MeshStandardMaterial({ color: config.roof, roughness: 0.9 })
    );
    roof.rotation.y = Math.PI * 0.25;
    roof.position.y = config.h + config.h * 0.33;
    if (!model) group.add(roof);

    const porch = new THREE.Mesh(
      new THREE.BoxGeometry(config.w * 0.32, 0.18, config.d * 0.18),
      new THREE.MeshStandardMaterial({ color: 0x44362f, roughness: 1 })
    );
    porch.position.set(0, 0.09, config.d * 0.36);
    if (!model) group.add(porch);

    if (!config.enterable) {
      const door = new THREE.Mesh(
        new THREE.PlaneGeometry(config.w * 0.16, config.h * 0.46),
        new THREE.MeshBasicMaterial({ color: 0x261818 })
      );
      door.position.set(0, config.h * 0.26, config.d / 2 + 0.01);
      if (!model) group.add(door);
    } else {
      const welcomeMat = new THREE.Mesh(
        new THREE.PlaneGeometry(config.w * 0.3, 0.7),
        new THREE.MeshBasicMaterial({ color: 0x1a1017 })
      );
      welcomeMat.rotation.x = -Math.PI / 2;
      welcomeMat.position.set(0, 0.02, config.d * 0.38);
      group.add(welcomeMat);
    }

    for (const side of [-1, 1]) {
      const windowMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(config.w * 0.16, config.h * 0.18),
        new THREE.MeshBasicMaterial({ color: config.window, transparent: true, opacity: 0.95 })
      );
      windowMesh.position.set(side * config.w * 0.22, config.h * 0.55, config.d / 2 + 0.02);
      if (!model) group.add(windowMesh);
    }

    if (config.sign) {
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(config.w * 0.7, config.h * 0.2),
        new THREE.MeshBasicMaterial({
          map: createLabelTexture(config.sign, {
            background: "#120913",
            accent: config.signAccent,
            foreground: "#f6ede6",
            secondary: "#aeb6d0"
          }),
          transparent: true
        })
      );
      sign.position.set(0, config.h + 1.8, config.enterable ? config.d * 0.18 : 0);
      if (model) { sign.position.set(0, config.h * 0.87, config.d / 2 + 0.27); sign.scale.set(0.95, 0.95, 1); }
      group.add(sign);
      world.signs.push(sign);
    }

    if (model) {
      // Lighten the palette colour so tinted siding still reads as painted wood at night.
      const tint = new THREE.Color(config.color).lerp(new THREE.Color(0xffffff), 0.28);
      const bldg = instance(model, { tint });
      // Raise Hearse Garage doorway awning vertically so Chase (targetHeight 3.1) clears it cleanly without altering XZ collision.
      if (modelId === "hearse_garage") bldg.scale.y = 1.24;
      group.add(bldg);
    }
    group.position.set(config.x, 0, config.z);
    group.rotation.y = config.rotation || 0;
    scene.add(group);
    world.houses.push({
      group,
      x: config.x,
      z: config.z,
      w: config.w,
      d: config.d,
      enterable: !!config.enterable
    });

    if (config.enterable) {
      const halfW = config.w / 2;
      const halfD = config.d / 2;
      world.solids.push(
        { minX: config.x - halfW, maxX: config.x - halfW + wallDepth, minZ: config.z - halfD, maxZ: config.z + halfD },
        { minX: config.x + halfW - wallDepth, maxX: config.x + halfW, minZ: config.z - halfD, maxZ: config.z + halfD },
        { minX: config.x - halfW, maxX: config.x + halfW, minZ: config.z - halfD, maxZ: config.z - halfD + wallDepth }
      );
      // Vehicles cannot drive in through the storefront; Chase walks through.
      world.solids.push({ minX: config.x - halfW, maxX: config.x + halfW, minZ: config.z + halfD - 0.3, maxZ: config.z + halfD + 0.4, carOnly: true, maxY: 1.1 });
      if (model) {
        // Display windows either side of the 3.2 m entrance are solid.
        for (const s of [-1, 1]) {
          const x0 = config.x + s * 1.6, x1 = config.x + s * halfW;
          world.solids.push({ minX: Math.min(x0, x1), maxX: Math.max(x0, x1), minZ: config.z + halfD - wallDepth, maxZ: config.z + halfD });
        }
      }
    } else {
      const turned = Math.abs(Math.sin(config.rotation || 0)) > 0.5;
      const hx = (turned ? config.d : config.w) / 2, hz = (turned ? config.w : config.d) / 2;
      world.solids.push({ minX: config.x - hx, maxX: config.x + hx, minZ: config.z - hz, maxZ: config.z + hz });
    }
  }

  // ALL 5 CORE BUILDINGS SET TO ENTERABLE
  createHouse({ x: -18, z: 33, w: 8, h: 4.2, d: 7, color: 0x3b4359, roof: 0x2a0f12, window: 0xffcf7b, sign: "Safehouse", signAccent: "#7cf4da", enterable: true });
  createHouse({ x: 22, z: 31, w: 8, h: 4.4, d: 7, color: 0x5b2f35, roof: 0x250d13, window: 0xffd69d, sign: "Candy Forge", signAccent: "#ff8f3d", enterable: true });
  
  // Costume Crypt replaced with Glowing Pumpkin House (carved & hollow interior)!
  createPumpkinHouse(-33, -17, { sign: "Costume Crypt", signAccent: "#ff4f8a" });
  
  createHouse({ x: 33, z: -18, w: 8.4, h: 4.2, d: 6.4, color: 0x26344f, roof: 0x11161f, window: 0x8be8ff, sign: "Hearse Garage", signAccent: "#8be8ff", enterable: true });
  createHouse({ x: -2, z: -34, w: 7.6, h: 4.3, d: 6.8, color: 0x40352b, roof: 0x1e1010, window: 0xb8ffcf, sign: "Hex Market", signAccent: "#87ffb4", enterable: true });
  
  // Extra decorative houses
  createHouse({ x: 11, z: -32, w: 7.2, h: 4, d: 6.1, color: 0x6b5a78, roof: 0x16090b, window: 0xffcf7b, model: "house_a" });
  createHouse({ x: -32, z: 11, w: 6.8, h: 3.8, d: 6, color: 0x4f6a86, roof: 0x14070a, window: 0xffdf8a, model: "house_b" });
  createHouse({ x: 31, z: 12, w: 8.2, h: 4.5, d: 7.2, color: 0x784421, roof: 0x301508, window: 0xff44aa, sign: "Candy Mutation", signAccent: "#76ff03", enterable: true });

  if (A) {
    // Residential infill: houses on the free lots, each with a front path, mailbox, fence and planting.
    const lots = [
      { x: 15.5, z: 17, rot: -Math.PI / 2, model: "house_d", color: 0x7d6b52 },
      { x: 15.5, z: 40, rot: -Math.PI / 2, model: "house_c", color: 0x8a5a4a },
      { x: -15.5, z: 44.5, rot: Math.PI / 2, model: "house_b", color: 0x5d7a6a },
      { x: -40, z: -38, rot: 0, model: "house_a", color: 0x6e6a8a },
      { x: 40, z: 30, rot: 0, model: "house_d", color: 0x8a7a5a },
      { x: 40, z: -37, rot: 0, model: "house_b", color: 0x6a5a7a },
      { x: 15, z: -42, rot: 0, model: "house_c", color: 0x7a6a5a }
    ];
    const dims = { house_a: [7.2, 6.1, 4], house_b: [6.8, 6.0, 3.8], house_c: [7.0, 6.4, 4], house_d: [6.4, 5.8, 3.6] };
    const pathMat = new THREE.MeshStandardMaterial({ map: repeatTex(A.textures.sidewalk, 0.5, 2), color: 0x7c7b77, roughness: 0.9 });
    const addProp = (name, x, z, rot = 0, r = 0.3) => {
      const o = P(name); if (!o) return; o.position.set(x, 0, z); o.rotation.y = rot; scene.add(o);
      if (r > 0) world.solids.push({ minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r, maxY: 1.2 });
    };
    for (const L of lots) {
      const [w0, d0, h0] = dims[L.model];
      createHouse({ x: L.x, z: L.z, w: w0, h: h0, d: d0, color: L.color, roof: 0x16090b, window: 0xffcf7b, model: L.model, rotation: L.rot });
      // Local "front" direction of the house (glTF +Z rotated by rot).
      const fx = Math.sin(L.rot), fz = Math.cos(L.rot), sx = Math.cos(L.rot), sz = -Math.sin(L.rot);
      const front = d0 / 2 + 2.2;
      const path = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 4.2), pathMat);
      path.rotation.x = -Math.PI / 2; path.rotation.z = L.rot; path.position.set(L.x + fx * (front + 1.1), 0.015, L.z + fz * (front + 1.1)); path.receiveShadow = true; scene.add(path);
      addProp("mailbox", L.x + fx * (front + 3.0) + sx * 1.4, L.z + fz * (front + 3.0) + sz * 1.4, L.rot, 0.2);
      for (const side of [-1, 1]) {
        for (let k = 0; k < 2; k++) {
          const off = 1.8 + k * 2.05;
          addProp("fence", L.x + fx * (front + 3.0) + sx * side * off, L.z + fz * (front + 3.0) + sz * side * off, L.rot, 0);
        }
        addProp("hedge", L.x + fx * (d0 / 2 + 0.9) + sx * side * (w0 / 2 - 1.2), L.z + fz * (d0 / 2 + 0.9) + sz * side * (w0 / 2 - 1.2), L.rot, 0.5);
      }
      addProp("trashcan", L.x + sx * (w0 / 2 + 0.7) + fx * 1.0, L.z + sz * (w0 / 2 + 0.7) + fz * 1.0, 0, 0.3);
      createTree(L.x - fx * (d0 / 2 + 3) + sx * 2.5, L.z - fz * (d0 / 2 + 3) + sz * 2.5, 1.0);
    }
    // Street furniture at the central intersection and outside the shops.
    for (const [x, z, r] of [[9.2, 9.2, 0], [-9.2, 9.2, Math.PI / 2], [9.2, -9.2, -Math.PI / 2], [-9.2, -9.2, Math.PI]]) addProp("stop_sign", x, z, r, 0.15);
    for (const [x, z] of [[9.6, 12.5], [-9.6, -12.5], [-9.6, 22], [9.6, -24]]) addProp("hydrant", x, z, 0, 0.25);
    for (const [x, z, r] of [[-12.5, 29, 0], [26.5, 36.5, Math.PI], [4.5, -29.5, 0], [-6.5, -29.5, 0]]) addProp("bench", x, z, r, 0.5);
    for (const [x, z] of [[-23.5, 37], [27, 35.5], [-6.8, -36.5], [36.5, -14.5]]) addProp("trashcan", x, z, 0, 0.3);
    // Driveways/footpaths from the avenue to each shop entrance.
    for (const [x0, z0, x1, z1] of [[-10.2, 38, -18, 38], [10.2, 36, 22, 36], [10.2, -16, 33, -14.6]]) {
      const len = Math.hypot(x1 - x0, z1 - z0);
      const p = new THREE.Mesh(new THREE.PlaneGeometry(2.4, len), pathMat);
      p.rotation.x = -Math.PI / 2; p.rotation.z = Math.atan2(x1 - x0, z1 - z0); p.position.set((x0 + x1) / 2, 0.016, (z0 + z1) / 2); p.receiveShadow = true; scene.add(p);
    }
  }

  // Hansel & Gretel Spooky Woods surrounding the cottage
  createTree(25, 14, 1.1);
  createTree(37, 14, 1.25);
  createTree(24, 7, 0.95);
  createTree(38, 7, 1.05);
  createTree(34, 17, 1.2);
  createTree(28, 17, 1.15);

  // TREES
  function createTree(x, z, scale = 1, kind = null) {
    const group = new THREE.Group();
    if (A) {
      const kinds = ["tree_oak", "tree_oak", "tree_bare", "tree_pine"];
      const k = kind || kinds[Math.abs(Math.round(x * 7 + z * 13)) % kinds.length];
      const t = P(k); t.scale.setScalar(scale * (k === "tree_pine" ? 1.0 : 1.05)); t.rotation.y = (x * 3.1 + z) % (Math.PI * 2);
      group.add(t);
      group.position.set(x, 0, z); scene.add(group); world.trees.push(group);
      const tr = 0.35 * scale;
      world.solids.push({ minX: x - tr, maxX: x + tr, minZ: z - tr, maxZ: z + tr });
      return;
    }
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16 * scale, 0.26 * scale, 2.4 * scale, 8),
      new THREE.MeshStandardMaterial({ color: 0x2e1a0c, roughness: 1 })
    );
    trunk.position.y = 1.2 * scale;
    group.add(trunk);

    const pineColors = [0x0c1a0e, 0x0f2212, 0x122915, 0x16311a];
    for (let i = 0; i < 4; i++) {
      const radius = (1.5 - i * 0.28) * scale;
      const height = (1.6 - i * 0.15) * scale;
      const leavesMesh = new THREE.Mesh(
        new THREE.ConeGeometry(radius, height, 7),
        new THREE.MeshStandardMaterial({ color: pineColors[i], roughness: 0.95 })
      );
      leavesMesh.position.y = (1.8 + i * 0.92) * scale;
      group.add(leavesMesh);
    }

    group.position.set(x, 0, z);
    scene.add(group);
    world.trees.push(group);

    // Collision for trees
    const tr = 0.3 * scale;
    world.solids.push({
      minX: x - tr,
      maxX: x + tr,
      minZ: z - tr,
      maxZ: z + tr
    });
  }

  [
    [-22, 24, 1.2], [-12, 27, 1], [14, 23, 1.15], [24, 26, 1.05], [-36, -9, 1.05],
    [-29, -25, 1.2], [31, -26, 1.1], [18, -28, 0.95], [-8, -37, 1.2], [2, 38, 1.1]
  ].forEach(([x, z, scale]) => createTree(x, z, scale));

  // JACK-O'-LANTERNS (Carved Glowing Street Pumpkins with 4 Face Variations!)
  function createJackOLantern(x, z, index, scale = 1) {
    const group = new THREE.Group();
    const designIndex = index % 4; // Cycles through 4 different designs
    const targetTex = jackOLanternTextures[designIndex];

    const body = new THREE.Mesh(
      new THREE.SphereGeometry(0.56 * scale, 16, 16),
      new THREE.MeshStandardMaterial({
        map: targetTex,
        roughness: 0.82,
        emissive: 0xff8b07,
        emissiveMap: targetTex,
        emissiveIntensity: 1.3
      })
    );
    body.scale.y = 0.82;
    body.position.y = 0.46 * scale;
    // Orient the carved face towards the street center
    body.rotation.y = Math.atan2(-x, -z) + (Math.random() - 0.5) * 0.5;
    group.add(body);

    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06 * scale, 0.08 * scale, 0.22 * scale, 6),
      new THREE.MeshStandardMaterial({ color: 0x315117, roughness: 1 })
    );
    stem.position.y = 0.88 * scale;
    group.add(stem);

    group.position.set(x, 0, z);
    scene.add(group);
    world.pumpkins.push(group);

    const radius = 0.52 * scale;
    world.solids.push({
      minX: x - radius,
      maxX: x + radius,
      minZ: z - radius,
      maxZ: z + radius
    });
  }

  for (let i = 0; i < 28; i++) {
    const angle = (i / 28) * Math.PI * 2;
    const radius = 12 + (i % 7) * 4.6;
    createJackOLantern(Math.cos(angle) * radius, Math.sin(angle * 1.7) * 18, i, 0.85 + (i % 3) * 0.15);
  }

  // CARS WITH GLOWING HEADLIGHT BEAMS
  function createCar(x, z, rotation, color) {
    const group = new THREE.Group();
    let rig = null;
    if (A) {
      const kind = color === 0xdfb43b ? "taxi" : (color === 0x2a5c7c || color === 0x463f7b) ? "suv" : "sedan";
      const model = instance(A.vehicles[kind], { tint: kind === "taxi" ? 0xf2c230 : color });
      rig = rigVehicle(model);
      group.add(model);
      const lightColor = 0xffe6b8;
      for (const side of [-1, 1]) {
        const headLight = new THREE.SpotLight(lightColor, 2.5, 14, Math.PI / 6, 0.55, 1);
        headLight.position.set(side * 0.62, 0.66, 2.3);
        headLight.target.position.set(side * 0.7, 0, 9);
        group.add(headLight); group.add(headLight.target);
      }
    } else {
      const base = new THREE.Mesh(
        new THREE.BoxGeometry(2.8, 0.9, 1.6),
        new THREE.MeshStandardMaterial({ color, roughness: 0.52, metalness: 0.2 })
      );
      base.position.y = 0.65;
      group.add(base);

      const roof = new THREE.Mesh(
        new THREE.BoxGeometry(1.6, 0.7, 1.35),
        new THREE.MeshStandardMaterial({ color: 0x10151f, roughness: 0.35, metalness: 0.25 })
      );
      roof.position.set(0.1, 1.1, 0);
      group.add(roof);

      for (const side of [-1, 1]) {
        for (const front of [-1, 1]) {
          const wheel = new THREE.Mesh(
            new THREE.CylinderGeometry(0.34, 0.34, 0.28, 12),
            new THREE.MeshStandardMaterial({ color: 0x0c0e10, roughness: 1 })
          );
          wheel.rotation.z = Math.PI / 2;
          wheel.position.set(side * 1.02, 0.35, front * 0.72);
          group.add(wheel);
        }
      }

      // Glowing headlights
      const lightColor = 0xffebb3;
      for (const side of [-1, 1]) {
        const bulb = new THREE.Mesh(
          new THREE.SphereGeometry(0.12, 8, 8),
          new THREE.MeshBasicMaterial({ color: lightColor })
        );
        bulb.position.set(1.41, 0.6, side * 0.5);
        group.add(bulb);
        
        const headLight = new THREE.SpotLight(lightColor, 2.5, 9, Math.PI / 6, 0.5, 1);
        headLight.position.set(1.42, 0.6, side * 0.5);
        headLight.target.position.set(6, 0, side * 0.5);
        group.add(headLight);
        group.add(headLight.target);
      }

    }
    group.position.set(x, 0, z);
    group.rotation.y = rotation;
    scene.add(group);

    // Dynamic underglow neon light (defaults to disabled/black)
    const underglowLight = new THREE.PointLight(0x000000, 0, 4, 1.2);
    underglowLight.position.set(0, 0.1, 0);
    group.add(underglowLight);

    const carData = {
      group,
      x,
      z,
      rotation: rotation,
      color,
      speed: 0,
      angle: rotation,
      underglow: underglowLight,
      rig,
      type: "parked"
    };
    world.cars.push(carData);

    // Collision box sized to the car's heading; kept on the car so the
    // driven car can ignore itself and the box can follow it.
    carData.solid = { minX: 0, maxX: 0, minZ: 0, maxZ: 0, maxY: 1.8, car: carData };
    world.updateCarSolid(carData);
    world.solids.push(carData.solid);
  }

  createCar(-11.5, 11, 0, 0x7c1e31);
  createCar(14, -5, Math.PI, 0x2a5c7c);
  createCar(21, 5, Math.PI / 2, 0x5d5d5d);
  createCar(-24, -2, -Math.PI / 2, 0x463f7b);
  createCar(0, -25, 0, 0xdfb43b); // Yellow cab traffic car!
  world.cars[world.cars.length - 1].type = "traffic";

  // GRAVES (Cemetery section with Cross Detailing)
  function createGrave(x, z, height = 1.25) {
    const group = new THREE.Group();
    if (A) {
      const g = P(Math.round(x * 5 + z * 3) % 3 === 0 ? "headstone_cross" : "headstone_round");
      g.scale.setScalar(height / 1.15); g.rotation.y = Math.sin(x * 9 + z) * 0.12; g.rotation.z = Math.sin(x * 4 - z) * 0.04;
      group.add(g); group.position.set(x, 0, z); scene.add(group); world.graves.push(group);
      world.solids.push({ minX: x - 0.48, maxX: x + 0.48, minZ: z - 0.22, maxZ: z + 0.22 });
      return;
    }
    
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.2, 0.4),
      new THREE.MeshStandardMaterial({ color: 0x3d414d, roughness: 1 })
    );
    base.position.y = 0.1;
    group.add(base);

    const head = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.38, 0.22, 12, 1, false, 0, Math.PI),
      new THREE.MeshStandardMaterial({ color: 0x5a5f6e, roughness: 1 })
    );
    head.rotation.z = Math.PI / 2;
    head.position.set(0, height - 0.2, 0);
    group.add(head);

    const bodyObj = new THREE.Mesh(
      new THREE.BoxGeometry(0.76, height - 0.2, 0.22),
      new THREE.MeshStandardMaterial({ color: 0x5a5f6e, roughness: 1 })
    );
    bodyObj.position.set(0, (height - 0.2) / 2, 0);
    group.add(bodyObj);

    const crossVert = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.42, 0.05),
      new THREE.MeshStandardMaterial({ color: 0x222222 })
    );
    crossVert.position.set(0, height * 0.55, 0.125);
    group.add(crossVert);

    const crossHoriz = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.1, 0.05),
      new THREE.MeshStandardMaterial({ color: 0x222222 })
    );
    crossHoriz.position.set(0, height * 0.65, 0.125);
    group.add(crossHoriz);

    group.position.set(x, 0, z);
    scene.add(group);
    world.graves.push(group);
    
    world.solids.push({
      minX: x - 0.48,
      maxX: x + 0.48,
      minZ: z - 0.22,
      maxZ: z + 0.22
    });
  }

  for (let i = 0; i < 9; i++) {
    createGrave(-37 + (i % 3) * 1.6, -33 + Math.floor(i / 3) * 2.2, 1.15 + (i % 2) * 0.2);
  }

  // POWER LINE UTILITY POLES
  const poles = [
    { x: -10.6, z: -35 }, { x: -10.6, z: -15 }, { x: -10.6, z: 17 }, { x: -10.6, z: 35 },
    { x: 42, z: 10.6 }, { x: 13, z: 10.6 }, { x: -15, z: -10.6 }, { x: -35, z: -10.6 }
  ];

  const poleGroup = new THREE.Group();
  poles.forEach(p => {
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.18, 6.2, 8),
      new THREE.MeshStandardMaterial({ color: 0x3d2719, roughness: 1 })
    );
    pole.position.set(p.x, 3.1, p.z);
    if (A) { const u = P("utility_pole"); u.scale.setScalar(0.74); u.position.set(p.x, 0, p.z); u.rotation.y = Math.abs(p.x) === 10.6 ? Math.PI / 2 : 0; poleGroup.add(u); }
    else poleGroup.add(pole);

    const crossbar = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 0.12, 0.12),
      new THREE.MeshStandardMaterial({ color: 0x3d2719, roughness: 1 })
    );
    crossbar.position.set(p.x, 5.8, p.z);
    crossbar.rotation.y = p.x === -10.6 ? 0 : Math.PI / 2;
    if (!A) poleGroup.add(crossbar);

    world.solids.push({
      minX: p.x - 0.25,
      maxX: p.x + 0.25,
      minZ: p.z - 0.25,
      maxZ: p.z + 0.25
    });
  });
  scene.add(poleGroup);

  // Draw catenary hanging wires
  function drawHangingWire(x1, y1, z1, x2, y2, z2) {
    const points = [];
    const midX = (x1 + x2) / 2;
    const midZ = (z1 + z2) / 2;
    const midY = (y1 + y2) / 2 - 1.2;
    
    points.push(new THREE.Vector3(x1, y1, z1));
    points.push(new THREE.Vector3(midX, midY, midZ));
    points.push(new THREE.Vector3(x2, y2, z2));
    
    const curve = new THREE.CatmullRomCurve3(points);
    const wireGeom = new THREE.TubeGeometry(curve, 20, 0.018, 5, false);
    const wireMat = new THREE.MeshBasicMaterial({ color: 0x080808 });
    const wireMesh = new THREE.Mesh(wireGeom, wireMat);
    scene.add(wireMesh);
  }

  for (let i = 0; i < 3; i++) {
    const p1 = poles[i];
    const p2 = poles[i+1];
    drawHangingWire(p1.x, A ? 5.95 : 5.8, p1.z, p2.x, A ? 5.95 : 5.8, p2.z);
  }
  for (let i = 4; i < 7; i++) {
    const p1 = poles[i];
    const p2 = poles[i+1];
    drawHangingWire(p1.x, A ? 5.95 : 5.8, p1.z, p2.x, A ? 5.95 : 5.8, p2.z);
  }

  // RAINWATER STREET PUDDLES
  const puddleGeom = new THREE.CircleGeometry(1.6, 12);
  const puddleMat = new THREE.MeshStandardMaterial({
    color: 0x06060c,
    roughness: 0.05,
    metalness: 0.92,
    transparent: true,
    opacity: 0.75
  });

  const puddleCoords = [
    [-4, 4], [8, -12], [-14, -8], [12, 14], [-22, 22], [28, -20]
  ];

  puddleCoords.forEach(([px, pz]) => {
    const puddle = new THREE.Mesh(puddleGeom, puddleMat);
    puddle.rotation.x = -Math.PI / 2;
    puddle.position.set(px, 0.03, pz);
    puddle.scale.set(1.0 + Math.random() * 0.4, 0.6 + Math.random() * 0.3, 1.0);
    scene.add(puddle);
  });

  // GHOST GHOULS WITH REACHING ARMS & HOLLOW FACE
  function createGhost(x, z, phase) {
    const group = new THREE.Group();
    const ghostMat = new THREE.MeshStandardMaterial({
      color: 0xd6d8e2, // Spooky bone grey sheet
      emissive: 0x1a1c22,
      emissiveIntensity: 0.12,
      transparent: true,
      opacity: 0.62,
      roughness: 0.95
    });

    // Head
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.48, 12, 12), ghostMat);
    head.position.y = 0.8;
    group.add(head);

    // Shroud torso
    const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.65, 1.1, 12, 1, true), ghostMat);
    shroud.position.y = 0.15;
    group.add(shroud);

    // Shroud folds (ragged bottom edges)
    for (let i = 0; i < 5; i++) {
      const fold = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.65, 5), ghostMat);
      const angle = (i / 5) * Math.PI * 2;
      fold.position.set(Math.cos(angle) * 0.42, -0.45, Math.sin(angle) * 0.42);
      fold.rotation.x = Math.sin(angle) * 0.18;
      fold.rotation.z = Math.cos(angle) * -0.18;
      group.add(fold);
    }

    // Reaching skeletal arms
    const armL = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.6, 4, 8), ghostMat);
    armL.position.set(-0.55, 0.4, 0.3);
    armL.rotation.set(Math.PI / 3, 0, -Math.PI / 10);
    group.add(armL);

    const armR = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.6, 4, 8), ghostMat);
    armR.position.set(0.55, 0.4, 0.3);
    armR.rotation.set(Math.PI / 3, 0, Math.PI / 10);
    group.add(armR);

    // Hollow screaming eyes and mouth
    const faceMat = new THREE.MeshBasicMaterial({ color: 0x080808 });
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), faceMat);
    eyeL.scale.set(1.0, 1.4, 0.5);
    eyeL.position.set(-0.15, 0.82, 0.42);
    group.add(eyeL);

    const eyeR = eyeL.clone();
    eyeR.position.x = 0.16;
    group.add(eyeR);

    const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), faceMat);
    mouth.scale.set(0.72, 1.8, 0.5);
    mouth.position.set(0, 0.64, 0.42);
    group.add(mouth);

    group.position.set(x, 2.5, z);
    scene.add(group);
    world.ghosts.push({ group, armL, armR, baseX: x, baseZ: z, phase });
  }

  createGhost(-35, 6, 0);
  createGhost(-24, -28, 1.1);
  createGhost(18, 29, 2.5);
  createGhost(34, -16, 3.6);

  // KIDS
  function createKid(x, z, hue, phase) {
    const group = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.35, 0.8, 6, 10),
      new THREE.MeshStandardMaterial({ color: hue, roughness: 0.86 })
    );
    body.position.y = 1;
    group.add(body);

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.3, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0xf1d0b6, roughness: 0.85 })
    );
    head.position.y = 1.75;
    group.add(head);

    const bucket = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.22, 0.28, 10),
      new THREE.MeshStandardMaterial({ color: 0x242424, roughness: 0.92 })
    );
    bucket.position.set(0.34, 0.66, 0);
    group.add(bucket);

    group.position.set(x, 0, z);
    scene.add(group);
    world.kids.push({ group, baseX: x, baseZ: z, phase });
  }

  createKid(-11, 18, 0xd9684d, 0.3);
  createKid(10, 20, 0x6d60f2, 1.5);
  createKid(30, 8, 0x50c77d, 2.1);
  createKid(-28, -8, 0xd24db4, 2.9);

  // BLACK CAT ENTITIES
  function createBlackCat(x, y, z, rotationY) {
    const cat = new THREE.Group();
    const blackMat = new THREE.MeshStandardMaterial({ color: 0x111113, roughness: 0.85 });
    
    // Body (sitting capsule)
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.38, 4, 8), blackMat);
    body.position.y = 0.28;
    cat.add(body);
    
    // Head
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), blackMat);
    head.position.set(0, 0.52, 0.08);
    cat.add(head);
    
    // Ears
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.12, 3), blackMat);
      ear.position.set(side * 0.08, 0.66, 0.08);
      ear.rotation.z = side * -0.2;
      cat.add(ear);
    }
    
    // Tail (curved tube/capsule)
    const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.42, 4, 8), blackMat);
    tail.position.set(0, 0.2, -0.22);
    tail.rotation.x = -0.55;
    cat.add(tail);
    
    // Glowing green eyes
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x9eff42 });
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 6), eyeMat);
      eye.position.set(side * 0.06, 0.54, 0.22);
      cat.add(eye);
    }
    
    cat.position.set(x, y, z);
    cat.rotation.y = rotationY;
    scene.add(cat);
  }

  // Scattered sitting black cats
  createBlackCat(-8, 1.1, 11, 0.5); // On top of the red car
  createBlackCat(-14, 0.02, 32, -1.2); // Near Safehouse
  createBlackCat(-5, 0.02, -30, 2.5); // Near Hex Market porch
  createBlackCat(-33, 0.02, -32, 0.8); // Inside Cemetery
  createBlackCat(23, 0.02, 2, -0.4); // Near Ritual Beacon center

  // ZONES (toruses and light beams - placed DIRECTLY INSIDE the hollow shop buildings!)
  function createZone(config) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(config.radius, 0.12, 12, 48),
      new THREE.MeshBasicMaterial({ color: config.color, transparent: true, opacity: 0.35 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(config.x, 0.08, config.z);
    scene.add(ring);

    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.7, 8, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: config.color, transparent: true, opacity: 0.05, side: THREE.DoubleSide })
    );
    beam.position.set(config.x, 4, config.z);
    scene.add(beam);

    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(5.4, 1.5),
      new THREE.MeshBasicMaterial({
        map: createLabelTexture(config.label, {
          background: "#0c1222",
          accent: config.cssColor,
          foreground: "#f6ede6",
          secondary: "#aeb6d0"
        }),
        transparent: true
      })
    );
    sign.position.set(config.x, 6.3, config.z);
    scene.add(sign);

    const zone = { ...config, ring, beam, sign };
    world.zones.push(zone);
    return zone;
  }

  // Muted gothic, atmospheric colors (no bright neon columns!)
  const safehouseZone = createZone({ type: "safehouse", label: "Safehouse", x: -18, z: 32.5, radius: 2.4, color: 0xc48043, cssColor: "#c48043" });
  const candyForgeZone = createZone({ type: "candyForge", label: "Candy Forge", x: 22, z: 30.5, radius: 2.2, color: 0x8c3f1d, cssColor: "#8c3f1d" });
  const costumeZone = createZone({ type: "costume", label: "Costume Crypt", x: -33, z: -17.5, radius: 1.75, color: 0x4f265c, cssColor: "#4f265c" });
  const garageZone = createZone({ type: "garage", label: "Hearse Garage", x: 33, z: -18.5, radius: 2.2, color: 0x2e4256, cssColor: "#2e4256" });
  const wardZone = createZone({ type: "ward", label: "Hex Market", x: -2, z: -34.5, radius: 2.2, color: 0x1d4745, cssColor: "#1d4745" });
  const beaconZone = createZone({ type: "beacon", label: "Ritual Beacon", x: 26, z: 0, radius: 2.6, color: 0x946b2b, cssColor: "#946b2b" });
  const mutationZone = createZone({ type: "mutation", label: "Mutation Pot", x: 31, z: 11.3, radius: 2.2, color: 0x2e4a1a, cssColor: "#2e4a1a" });

  // PUMPKIN LOOT BUCKETS (REPLACES BOXES FOR CANDIES)
  function createPumpkinBucket(group) {
    const orangeMat = new THREE.MeshStandardMaterial({
      color: 0xff6200,
      roughness: 0.8,
      emissive: 0x3d0b00,
      emissiveIntensity: 0.3
    });
    
    // Pumpkin outer shell
    const bucketShell = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 12), orangeMat);
    bucketShell.position.y = 0.34;
    bucketShell.scale.y = 0.95;
    group.add(bucketShell);
    
    // Rim top cover simulating bucket depth
    const rim = new THREE.Mesh(
      new THREE.CircleGeometry(0.24, 12),
      new THREE.MeshBasicMaterial({ color: 0x180d0d })
    );
    rim.rotation.x = -Math.PI / 2;
    rim.position.y = 0.71;
    group.add(rim);
    
    // Black bucket handle
    const handle = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.03, 6, 18, Math.PI),
      new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 1 })
    );
    handle.position.set(0, 0.65, 0);
    handle.rotation.z = Math.PI;
    group.add(handle);
    
    // Tiny carved face meshes (two triangles for eyes, mouth)
    const faceMat = new THREE.MeshBasicMaterial({ color: 0x180d0d });
    const eyeL = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.1, 3), faceMat);
    eyeL.rotation.x = Math.PI / 2;
    eyeL.position.set(-0.11, 0.44, 0.33);
    group.add(eyeL);
    
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.11;
    group.add(eyeR);
    
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.05), faceMat);
    mouth.position.set(0, 0.34, 0.36);
    group.add(mouth);
  }

  const candyTypes = ["candyCorn", "chocolateSkull", "gummyWorm", "sourPumpkin"];

  function createCandy(x, z, typeIndex) {
    const type = candyTypes[typeIndex];
    const group = new THREE.Group();
    const glowRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.56, 0.06, 10, 24),
      new THREE.MeshBasicMaterial({ color: 0xffd86f, transparent: true, opacity: 0.72 })
    );
    glowRing.rotation.x = Math.PI / 2;
    glowRing.position.y = 0.06;
    group.add(glowRing);

    if (type === "candyCorn") {
      // 1. Candy Corn Bucket
      const cone = new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 0.35, 0.7, 10),
        new THREE.MeshStandardMaterial({ color: 0xffa500, roughness: 0.5 }) // Orange middle
      );
      cone.position.y = 0.35;
      group.add(cone);

      const topPart = new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 0.16, 0.22, 10),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }) // White top
      );
      topPart.position.y = 0.59;
      group.add(topPart);

      const bottomPart = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.35, 0.24, 10),
        new THREE.MeshStandardMaterial({ color: 0xffeb3b, roughness: 0.5 }) // Yellow bottom
      );
      bottomPart.position.y = 0.2;
      group.add(bottomPart);

      const handle = new THREE.Mesh(
        new THREE.TorusGeometry(0.26, 0.03, 6, 18, Math.PI),
        new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 1 })
      );
      handle.position.set(0, 0.6, 0);
      handle.rotation.z = Math.PI;
      group.add(handle);

      glowRing.material.color.setHex(0xffea00);
    } else if (type === "chocolateSkull") {
      // 2. Chocolate Skull Bucket
      const skull = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 12, 12),
        new THREE.MeshStandardMaterial({ color: 0x4e2714, roughness: 0.8 })
      );
      skull.position.y = 0.38;
      group.add(skull);

      const jaw = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.18, 0.22),
        new THREE.MeshStandardMaterial({ color: 0x4e2714, roughness: 0.8 })
      );
      jaw.position.set(0, 0.16, 0.1);
      group.add(jaw);

      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), new THREE.MeshBasicMaterial({ color: 0x111111 }));
      eyeL.position.set(-0.09, 0.4, 0.25);
      group.add(eyeL);

      const eyeR = eyeL.clone();
      eyeR.position.x = 0.09;
      group.add(eyeR);

      const handle = new THREE.Mesh(
        new THREE.TorusGeometry(0.24, 0.03, 6, 18, Math.PI),
        new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 1 })
      );
      handle.position.set(0, 0.65, 0);
      handle.rotation.z = Math.PI;
      group.add(handle);

      glowRing.material.color.setHex(0xffaa66);
    } else if (type === "gummyWorm") {
      // 3. Gummy Worm Bucket
      const worm = new THREE.Mesh(
        new THREE.TorusGeometry(0.3, 0.09, 8, 24, Math.PI * 1.5),
        new THREE.MeshStandardMaterial({ color: 0xe91e63, emissive: 0x5a0322, roughness: 0.2 })
      );
      worm.position.set(0, 0.35, 0);
      worm.rotation.x = Math.PI / 3;
      group.add(worm);

      const worm2 = new THREE.Mesh(
        new THREE.TorusGeometry(0.3, 0.09, 8, 24, Math.PI * 1.5),
        new THREE.MeshStandardMaterial({ color: 0x00ffcc, emissive: 0x005533, roughness: 0.2 })
      );
      worm2.position.set(0.18, 0.35, 0.1);
      worm2.rotation.y = Math.PI / 2;
      group.add(worm2);

      const handle = new THREE.Mesh(
        new THREE.TorusGeometry(0.25, 0.03, 6, 18, Math.PI),
        new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 1 })
      );
      handle.position.set(0, 0.65, 0);
      handle.rotation.z = Math.PI;
      group.add(handle);

      glowRing.material.color.setHex(0x33ffcc);
    } else {
      // 4. Sour Pumpkin (standard pumpkin bucket)
      createPumpkinBucket(group);
      glowRing.material.color.setHex(0xff7700);
    }

    const sparkle = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.08, 0),
      new THREE.MeshBasicMaterial({ color: 0xfff2b0 })
    );
    sparkle.position.set(0.04, 0.74, 0);
    group.add(sparkle);

    group.position.set(x, 0, z);
    scene.add(group);
    world.candies.push({ type, group, x, z, phase: Math.random() * Math.PI * 2, collected: false, sparkle });
  }

  [
    [-7, 3], [-12, 8], [8, 8], [16, 17], [24, -6], [-26, -10], [-17, -26], [3, -18], [18, -24], [-29, 22]
  ].forEach(([x, z], index) => createCandy(x, z, index % 4));

  // ATMOSPHERIC WIND LEAVES
  const leafGeom = new THREE.BoxGeometry(0.18, 0.02, 0.12);
  const leafMat1 = new THREE.MeshStandardMaterial({ color: 0xaa5511, roughness: 1 });
  const leafMat2 = new THREE.MeshStandardMaterial({ color: 0xcc7722, roughness: 1 });
  
  for (let i = 0; i < 24; i++) {
    const leaf = new THREE.Mesh(leafGeom, Math.random() > 0.5 ? leafMat1 : leafMat2);
    leaf.position.set((Math.random() - 0.5) * 90, 0.05 + Math.random() * 4, (Math.random() - 0.5) * 90);
    leaf.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
    scene.add(leaf);
    world.leaves.push({
      mesh: leaf,
      speedX: -2.5 - Math.random() * 2,
      speedY: -0.5 - Math.random() * 0.5,
      spinSpeed: 2 + Math.random() * 3
    });
  }

  world.roadLayout = ROAD_LAYOUT;
  return world;
}
