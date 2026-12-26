import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  Mesh,
  MeshLambertMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShadowMaterial,
  SRGBColorSpace,
  WebGLRenderer,
} from 'three';

export type PaperView = 'all' | Layer;
type Layer = 'source' | 'declared' | 'findings';

export interface PaperContent {
  lines: { number: number; text: string }[];
  declared: ReadonlySet<number>;
  findings: ReadonlyMap<number, string>;
}

export interface PaperScene {
  show: (view: PaperView) => void;
  /** Pointer position over the canvas, from -0.5 to 0.5 on each axis. */
  point: (x: number, y: number) => void;
  dispose: () => void;
}

const WIDTH = 3.3;
const HEIGHT = 4.1;
const ROWS = 72;
const PIXELS = { width: 1056, height: 1312 };
/** How far each third leans: folded shut, and opened with the crease left in. */
const SHUT = 1.42;
const OPEN = 0.13;

const layers: { id: Layer; title: string; paper: string; ink: string }[] = [
  { id: 'source', title: 'Source', paper: '#fbfcff', ink: '#1c3fdc' },
  { id: 'declared', title: 'Declared', paper: '#ffdc2e', ink: '#141a4a' },
  { id: 'findings', title: 'Findings', paper: '#ffa3b8', ink: '#141a4a' },
];

/** Prints a sheet: the same lines on each, with only its own evidence inked. */
function print(layer: (typeof layers)[number], content: PaperContent): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  Object.assign(canvas, PIXELS);
  const pen = canvas.getContext('2d');
  if (!pen) throw new Error('This browser cannot draw on a canvas.');
  const { width, height } = PIXELS;
  pen.fillStyle = layer.paper;
  pen.fillRect(0, 0, width, height);
  pen.fillStyle = layer.ink;
  pen.textBaseline = 'middle';
  pen.fontStretch = 'expanded';
  pen.font = '780 92px "Mona Sans Variable", sans-serif';
  pen.fillText(layer.title, 112, 122);
  pen.fontStretch = 'normal';
  pen.fillRect(112, 204, width - 176, 6);

  const step = 86;
  content.lines.forEach(({ number, text }, index) => {
    const y = 272 + index * step;
    const isInked =
      layer.id === 'source' || (layer.id === 'declared' && content.declared.has(number));
    const finding = layer.id === 'findings' ? content.findings.get(number) : undefined;
    pen.fillStyle = layer.ink;
    if (layer.id === 'declared' && isInked) pen.fillRect(80, y - step / 2, 12, step);
    pen.globalAlpha = isInked ? 1 : 0.34;
    pen.font = `${isInked ? 560 : 420} 29px "Geist Mono Variable", monospace`;
    pen.fillText(String(number), 112, y);
    pen.fillText(text, 176, y);
    pen.globalAlpha = 1;
    if (finding) {
      pen.font = '640 34px "Mona Sans Variable", sans-serif';
      const long = pen.measureText(finding).width + 48;
      pen.fillRect(width - 64 - long, y - 34, long, 68);
      pen.fillStyle = layer.paper;
      pen.fillText(finding, width - 40 - long, y + 2);
    }
  });

  // Feed holes. They are cut through the sheet, so light passes them too.
  pen.globalCompositeOperation = 'destination-out';
  for (let y = 41; y < height; y += 82) {
    pen.beginPath();
    pen.arc(40, y, 14, 0, Math.PI * 2);
    pen.fill();
  }
  return canvas;
}

function sheetGeometry(): BufferGeometry {
  const geometry = new BufferGeometry();
  const uv: number[] = [];
  const index: number[] = [];
  for (let row = 0; row <= ROWS; row += 1) {
    uv.push(0, 1 - row / ROWS, 1, 1 - row / ROWS);
    if (row < ROWS) {
      const top = row * 2;
      index.push(top, top + 2, top + 1, top + 1, top + 2, top + 3);
    }
  }
  geometry.setAttribute('position', new BufferAttribute(new Float32Array((ROWS + 1) * 6), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  geometry.setIndex(index);
  return geometry;
}

const smooth = (value: number) => {
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
};

/** Bends a sheet along two creases, by walking down it one strip at a time. */
function fold(geometry: BufferGeometry, lean: number): void {
  const position = geometry.getAttribute('position') as BufferAttribute;
  const strip = HEIGHT / ROWS;
  const path: [number, number][] = [[0, 0]];
  let y = 0;
  let z = 0;
  for (let row = 0; row < ROWS; row += 1) {
    const at = (row + 0.5) / ROWS;
    const crease = (where: number) => smooth((at - where) / 0.04 + 0.5);
    const angle = lean * (1 - 2 * crease(1 / 3) + 2 * crease(2 / 3));
    y -= Math.cos(angle) * strip;
    z += Math.sin(angle) * strip;
    path.push([y, z]);
  }
  const middleZ = path.reduce((sum, [, depth]) => sum + depth, 0) / path.length;
  path.forEach(([down, depth], row) => {
    position.setXYZ(row * 2, -WIDTH / 2, down - y / 2, depth - middleZ);
    position.setXYZ(row * 2 + 1, WIDTH / 2, down - y / 2, depth - middleZ);
  });
  position.needsUpdate = true;
  geometry.computeVertexNormals();
}

/** x, y, z, turn about z, and lean of the folds. */
type Pose = [number, number, number, number, number];

function poseOf(layer: number, view: PaperView): Pose {
  if (view === 'all') {
    const place = layer - 1;
    return [place * 0.86, place * -0.62, place * 0.62, place * -0.035, OPEN + layer * 0.03];
  }
  const chosen = layers.findIndex(({ id }) => id === view);
  if (layer === chosen) return [0, 0, 1, 0, 0.05];
  // The others wait behind it, one on each side.
  const side = (layer - chosen + 3) % 3 === 1 ? 1 : -1;
  return [side * 0.52, side * 0.12, -0.35 - (side + 1) * 0.2, side * -0.11, OPEN];
}

export async function createPaperScene(
  canvas: HTMLCanvasElement,
  content: PaperContent,
  isStill: boolean,
): Promise<PaperScene> {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  // A canvas does not wait for fonts by itself.
  await Promise.all([
    document.fonts.load('780 92px "Mona Sans Variable"'),
    document.fonts.load('500 29px "Geist Mono Variable"'),
  ]);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;

  const scene = new Scene();
  const camera = new PerspectiveCamera(26, 1, 1, 60);
  const sun = new DirectionalLight('#ffffff', 2.1);
  sun.position.set(-4, 6, 9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 5;
  sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 24 });
  const wall = new Mesh(
    new PlaneGeometry(30, 30),
    new ShadowMaterial({ color: '#0a1466', opacity: 0.38 }),
  );
  wall.position.z = -1.7;
  wall.receiveShadow = true;
  scene.add(new HemisphereLight('#ffffff', '#ccd4ff', 1.8), sun, wall);

  const stack = new Group();
  scene.add(stack);
  const sheets = layers.map((layer, index) => {
    const map = new CanvasTexture(print(layer, content));
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const material = new MeshLambertMaterial({ map, alphaTest: 0.5, side: DoubleSide });
    const mesh = new Mesh(sheetGeometry(), material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    stack.add(mesh);
    const end = poseOf(index, 'all');
    // They arrive folded shut, one above the other, and open in turn.
    const start: Pose = [end[0] * 0.3, end[1] * 0.3 - 0.2, end[2], end[3] * 4, SHUT];
    return { mesh, map, material, pose: isStill ? end : start, wait: index * 0.16 };
  });

  let view: PaperView = 'all';
  const pointer = { x: 0, y: 0 };
  const turn = { x: 0, y: 0 };
  let frame = 0;
  let last = 0;
  let age = 0;
  let isVisible = true;

  const ease = (from: number, to: number, speed: number, seconds: number) =>
    isStill ? to : to + (from - to) * Math.exp(-speed * seconds);

  /** Moves everything one step, and says whether anything is still moving. */
  function step(seconds: number): boolean {
    age += seconds;
    let distance = 0;
    const together = view === 'all' ? 1 : 0;
    const goal = {
      x: together * -0.2 + pointer.y * 0.22,
      y: together * 0.34 + pointer.x * 0.34,
    };
    for (const axis of ['x', 'y'] as const) {
      turn[axis] = ease(turn[axis], goal[axis], 5, seconds);
      distance += Math.abs(turn[axis] - goal[axis]);
    }
    stack.rotation.set(turn.x, turn.y, together * 0.03);
    sheets.forEach((sheet, index) => {
      const target = poseOf(index, view);
      if (!isStill && age < sheet.wait) {
        distance += 1;
      } else {
        sheet.pose = sheet.pose.map((from, part) => {
          const to = target[part] ?? 0;
          distance += Math.abs(from - to);
          return ease(from, to, part === 4 ? 3.4 : 5, seconds);
        }) as Pose;
      }
      const [x, y, z, lean, bend] = sheet.pose;
      sheet.mesh.position.set(x, y, z);
      sheet.mesh.rotation.z = lean;
      fold(sheet.mesh.geometry, bend);
    });
    return distance > 0.002;
  }

  function draw(now: number) {
    frame = 0;
    const seconds = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
    last = now;
    const isMoving = step(seconds);
    renderer.render(scene, camera);
    if (isMoving && !isStill) wake();
    else last = 0;
  }
  /** Nothing is drawn while the papers rest or are out of sight. */
  function wake() {
    if (!frame && isVisible) frame = requestAnimationFrame(draw);
  }

  function resize() {
    const { clientWidth, clientHeight } = canvas;
    if (!clientWidth || !clientHeight) return;
    renderer.setSize(clientWidth, clientHeight, false);
    camera.aspect = clientWidth / clientHeight;
    // Keep the whole fan in view, whichever side is the tighter one.
    const reach = Math.max(6.4, 6.2 / camera.aspect);
    camera.position.z = reach / (2 * Math.tan((camera.fov * Math.PI) / 360)) + 0.6;
    camera.updateProjectionMatrix();
    wake();
  }
  const sizes = new ResizeObserver(resize);
  sizes.observe(canvas);
  const sight = new IntersectionObserver(([entry]) => {
    isVisible = entry?.isIntersecting ?? true;
    wake();
  });
  sight.observe(canvas);
  resize();

  return {
    show(next) {
      view = next;
      wake();
    },
    point(x, y) {
      if (isStill) return;
      Object.assign(pointer, { x, y });
      wake();
    },
    dispose() {
      cancelAnimationFrame(frame);
      isVisible = false;
      sizes.disconnect();
      sight.disconnect();
      for (const { mesh, map, material } of sheets) {
        mesh.geometry.dispose();
        map.dispose();
        material.dispose();
      }
      wall.geometry.dispose();
      wall.material.dispose();
      renderer.dispose();
    },
  };
}
