// Loads the Blender-built city kit (tools/blender/*) and hands out cheap instances.
// Geometry and materials are shared between instances; only tinted materials
// (car Paint, building Siding/Brick) are cloned per instance.
import * as THREE from "three";
import { GLTFLoader } from "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js";

const BASE = "assets/models/city/";
const TEX = "assets/textures/city/";

// Only large silhouettes cast shadows (buildings, car bodies, trunks, poles, lamps);
// leaf cards, wheels and small street furniture only receive them.
const SHADOW_CASTERS = /^(Building_|Body|tree_|utility_pole|lamp)/;
function prepare(root, { leaves = true } = {}) {
  const casts = SHADOW_CASTERS.test(root.name);
  root.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = casts;
    o.receiveShadow = true;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (leaves && /^Leaves/.test(m.name)) {
        // Leaf and needle cards: alpha-tested, double-sided, no sorting cost.
        m.transparent = false; m.alphaTest = 0.45; m.side = THREE.DoubleSide; m.depthWrite = true;
        o.castShadow = false;
      }
      if (/^(Window|Display|Headlight|Taillight|Lantern|PorchLamp|TaxiSign|Indicator)/.test(m.name)) {
        o.castShadow = false;
        m.toneMapped = true;
      }
      if (/^(Glass)$/.test(m.name)) {
        m.envMapIntensity = 1.1;
        m.transparent = true;
        m.opacity = 0.34;
        m.depthWrite = false;
        m.side = THREE.DoubleSide;
      }
      // Painted whites sit below the bloom threshold so they read as paint, not light.
      if (/^(Trim|PicketPaint|Gutter)$/.test(m.name) && !m.userData.dimmed) { m.color.multiplyScalar(0.72); m.userData.dimmed = true; }
    }
  });
  return root;
}

export async function loadCityAssets(onProgress = () => {}) {
  const loader = new GLTFLoader();
  const files = ["car_sedan", "car_suv", "car_taxi", "buildings", "nature_props"];
  let done = 0;
  const gltfs = await Promise.all(files.map(f => loader.loadAsync(BASE + f + ".glb").then(g => { onProgress(++done / (files.length + 1)); return g; })));
  const [sedan, suv, taxi, buildings, props] = gltfs;

  const byName = gltf => { const map = {}; gltf.scene.children.forEach(c => { map[c.name] = prepare(c); }); return map; };

  const texLoader = new THREE.TextureLoader();
  const tex = async (name, repeat, srgb = true) => {
    const t = await texLoader.loadAsync(TEX + name + ".webp");
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    if (repeat) t.repeat.set(repeat, repeat);
    return t;
  };
  const names = ["asphalt", "asphalt_n", "sidewalk", "sidewalk_n", "curb", "grass", "grass_n", "leaf_litter"];
  const loaded = await Promise.all(names.map(n => tex(n, 0, !/_n$/.test(n))));
  onProgress(1);
  const textures = Object.fromEntries(names.map((n, i) => [n, loaded[i]]));

  return {
    vehicles: Object.fromEntries([["sedan", sedan], ["suv", suv], ["taxi", taxi]].map(([k, g]) => { const r = g.scene.children[0]; r.children.forEach(ch => prepare(ch)); return [k, r]; })),
    buildings: byName(buildings),
    props: byName(props),
    textures
  };
}

/** Clone a template; materials whose names match `tint` are cloned and coloured. */
export function instance(template, { tint = null, tintMaterials = /^(Paint|Siding)$/ } = {}) {
  const obj = template.clone(true);
  if (tint != null) {
    const cache = new Map();
    obj.traverse(o => {
      if (!o.isMesh) return;
      const swap = m => {
        if (!tintMaterials.test(m.name)) return m;
        if (!cache.has(m)) { const c = m.clone(); c.color = new THREE.Color(tint); cache.set(m, c); }
        return cache.get(m);
      };
      o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
    });
  }
  return obj;
}

/** Wrap a car's wheel nodes in steer/spin pivots so the game can animate them. */
export function rigVehicle(obj) {
  const wheels = [];
  for (const name of ["wheel_fl", "wheel_fr", "wheel_rl", "wheel_rr"]) {
    const w = obj.getObjectByName(name);
    if (!w) continue;
    const steer = new THREE.Group(); steer.position.copy(w.position);
    const spin = new THREE.Group();
    w.parent.add(steer); steer.add(spin); spin.add(w);
    w.position.set(0, 0, 0);
    wheels.push({ steer, spin, front: name.includes("f") && name[name.length - 2] === "f" });
  }
  const body = obj.getObjectByName("Body");
  // Add cabin steering wheel aligned to Chase V6.1b WHEEL_CENTER (0, 0.89, 0.44), r=0.175 m, tilt=22 deg.
  let steeringWheel = null;
  if (body) {
    const wheelPivot = new THREE.Group();
    wheelPivot.name = "SteeringWheelPivot";
    wheelPivot.position.set(0.36, 0.91, 0.52);
    wheelPivot.rotation.x = THREE.MathUtils.degToRad(22);
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.175, 0.02, 8, 20),
      new THREE.MeshStandardMaterial({ color: 0x181a20, roughness: 0.72, metalness: 0.1 })
    );
    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 0.035, 10),
      new THREE.MeshStandardMaterial({ color: 0x262932, roughness: 0.55, metalness: 0.2 })
    );
    hub.rotation.x = Math.PI / 2;
    const spoke = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.025, 0.02),
      new THREE.MeshStandardMaterial({ color: 0x262932, roughness: 0.55, metalness: 0.2 })
    );
    const column = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.028, 0.24, 8),
      new THREE.MeshStandardMaterial({ color: 0x14161b, roughness: 0.8 })
    );
    column.rotation.x = Math.PI / 2;
    column.position.z = 0.12;
    wheelPivot.add(rim, hub, spoke, column);
    body.add(wheelPivot);
    steeringWheel = wheelPivot;
  }
  return { wheels, body, steeringWheel };
}
