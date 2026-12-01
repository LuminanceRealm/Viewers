/**
 * NUBIX: encontrar la mesa del tomógrafo en un volumen de TC, sólo para
 * ocultarla del 3D. Funciones puras, probadas con jest (`tableDetection.test.js`).
 *
 * Regla de seguridad (acordada con Arturo): si hay duda, la mesa se queda.
 * Nunca debe desaparecer anatomía. Por eso:
 * - el cuerpo es la pieza conectada más grande por encima del umbral, y nada
 *   conectado a él se toca;
 * - de las demás piezas sólo se quita la que tiene forma de mesa: ancha
 *   (≥ 15 cm de lado a lado) y plana (al menos 3 veces más ancha que alta en
 *   la dirección anteroposterior). Un brazo o una mano sueltos no cumplen eso;
 * - si la mesa toca el cuerpo (sin colchón, o con uno denso), no se separa y
 *   no se quita nada: para eso está la tijera.
 */

/** HU por encima de las cuales algo cuenta como sólido (cuerpo, mesa). El colchón queda debajo. */
export const SOLID_HU = -400;
/** Ancho mínimo de lado a lado de una pieza para que sea mesa. */
export const TABLE_MIN_WIDTH_MM = 150;
/** Cuántas veces más ancha que alta (anteroposterior) debe ser. */
export const TABLE_MIN_FLATNESS = 3;
/** Lado máximo de la rejilla de trabajo en el plano; el eje de cortes no se reduce. */
export const GRID_MAX_IN_PLANE = 256;

export type VolumeGeometry = {
  dimensions: number[];
  spacing: number[];
  /** 9 números: dirección de i, de j y de k en LPS. */
  direction: number[];
};

export type TableDetection = {
  /** 1 en los vóxeles que se ocultan, a resolución completa. null si no hay mesa separable. */
  mask: Uint8Array | null;
  removedVoxels: number;
  /** Piezas con forma de mesa que se quitaron. */
  pieces: number;
  reason?: 'not-ct' | 'no-body' | 'not-found';
};

type Component = {
  size: number;
  min: [number, number, number];
  max: [number, number, number];
};

/**
 * Extensión en mm de una caja (en índices de rejilla) proyectada sobre un eje
 * del paciente (por ejemplo [1,0,0] para izquierda-derecha).
 */
function extentAlong(c: Component, axis: number[], cellMm: number[], direction: number[]): number {
  let total = 0;
  for (let d = 0; d < 3; d++) {
    const vec = direction.slice(d * 3, d * 3 + 3);
    const cos = Math.abs(vec[0] * axis[0] + vec[1] * axis[1] + vec[2] * axis[2]);
    total += cos * (c.max[d] - c.min[d] + 1) * cellMm[d];
  }
  return total;
}

export function isTableShaped(widthMm: number, depthMm: number): boolean {
  return widthMm >= TABLE_MIN_WIDTH_MM && widthMm >= TABLE_MIN_FLATNESS * depthMm;
}

/**
 * Detecta la mesa. `data` son los valores del volumen en HU, en orden
 * i + j·nx + k·nx·ny.
 */
export function detectTable(data: ArrayLike<number>, geometry: VolumeGeometry): TableDetection {
  const [nx, ny, nz] = geometry.dimensions;
  const { spacing, direction } = geometry;

  // Sin aire de TC no es una TC en HU: no se adivina.
  let min = Infinity;
  for (let i = 0; i < data.length; i += 97) {
    if (data[i] < min) {
      min = data[i];
    }
  }
  if (!(min < -500)) {
    return { mask: null, removedVoxels: 0, pieces: 0, reason: 'not-ct' };
  }

  // Rejilla reducida en el plano, muestreando el centro de cada celda: con el
  // máximo, un colchón delgado se rellenaría y uniría la mesa al cuerpo.
  const step = Math.max(1, Math.ceil(Math.max(nx, ny) / GRID_MAX_IN_PLANE));
  const gx = Math.ceil(nx / step);
  const gy = Math.ceil(ny / step);
  const gz = nz;
  const half = Math.floor(step / 2);
  const solid = new Uint8Array(gx * gy * gz);
  for (let k = 0; k < gz; k++) {
    for (let y = 0; y < gy; y++) {
      const j = Math.min(ny - 1, y * step + half);
      for (let x = 0; x < gx; x++) {
        const i = Math.min(nx - 1, x * step + half);
        if (data[i + j * nx + k * nx * ny] > SOLID_HU) {
          solid[x + y * gx + k * gx * gy] = 1;
        }
      }
    }
  }

  // Componentes conectadas (6 vecinos) con una cola explícita.
  const labels = new Int32Array(gx * gy * gz);
  const components: Component[] = [];
  const queue = new Int32Array(gx * gy * gz);
  const plane = gx * gy;
  for (let start = 0; start < solid.length; start++) {
    if (!solid[start] || labels[start]) {
      continue;
    }
    const label = components.length + 1;
    const comp: Component = {
      size: 0,
      min: [Infinity, Infinity, Infinity],
      max: [-Infinity, -Infinity, -Infinity],
    };
    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    labels[start] = label;
    while (head < tail) {
      const idx = queue[head++];
      const z = Math.floor(idx / plane);
      const rem = idx - z * plane;
      const y = Math.floor(rem / gx);
      const x = rem - y * gx;
      comp.size++;
      if (x < comp.min[0]) {
        comp.min[0] = x;
      }
      if (y < comp.min[1]) {
        comp.min[1] = y;
      }
      if (z < comp.min[2]) {
        comp.min[2] = z;
      }
      if (x > comp.max[0]) {
        comp.max[0] = x;
      }
      if (y > comp.max[1]) {
        comp.max[1] = y;
      }
      if (z > comp.max[2]) {
        comp.max[2] = z;
      }
      // Sin cierre sobre `tail` (no-loop-func): se devuelve el nuevo final.
      const push = (n: number, end: number): number => {
        if (solid[n] && !labels[n]) {
          labels[n] = label;
          queue[end] = n;
          return end + 1;
        }
        return end;
      };
      if (x > 0) {
        tail = push(idx - 1, tail);
      }
      if (x < gx - 1) {
        tail = push(idx + 1, tail);
      }
      if (y > 0) {
        tail = push(idx - gx, tail);
      }
      if (y < gy - 1) {
        tail = push(idx + gx, tail);
      }
      if (z > 0) {
        tail = push(idx - plane, tail);
      }
      if (z < gz - 1) {
        tail = push(idx + plane, tail);
      }
    }
    components.push(comp);
  }

  if (!components.length) {
    return { mask: null, removedVoxels: 0, pieces: 0, reason: 'no-body' };
  }

  let body = 0;
  components.forEach((c, n) => {
    if (c.size > components[body].size) {
      body = n;
    }
  });

  const cellMm = [spacing[0] * step, spacing[1] * step, spacing[2]];
  const remove = new Uint8Array(components.length + 1);
  let pieces = 0;
  components.forEach((c, n) => {
    if (n === body) {
      return;
    }
    const width = extentAlong(c, [1, 0, 0], cellMm, direction);
    const depth = extentAlong(c, [0, 1, 0], cellMm, direction);
    if (isTableShaped(width, depth)) {
      remove[n + 1] = 1;
      pieces++;
    }
  });

  if (!pieces) {
    return { mask: null, removedVoxels: 0, pieces: 0, reason: 'not-found' };
  }

  // Celdas a quitar: las de la mesa y, para no dejar el borde de la mesa con
  // volumen parcial, las celdas vacías que la tocan. Nunca una celda del
  // cuerpo ni de otra pieza que se conserva.
  const cellRemove = new Uint8Array(gx * gy * gz);
  for (let idx = 0; idx < labels.length; idx++) {
    if (remove[labels[idx]]) {
      cellRemove[idx] = 1;
    }
  }
  for (let idx = 0; idx < labels.length; idx++) {
    if (labels[idx] || cellRemove[idx]) {
      continue;
    }
    const z = Math.floor(idx / plane);
    const rem = idx - z * plane;
    const y = Math.floor(rem / gx);
    const x = rem - y * gx;
    const touches =
      (x > 0 && remove[labels[idx - 1]]) ||
      (x < gx - 1 && remove[labels[idx + 1]]) ||
      (y > 0 && remove[labels[idx - gx]]) ||
      (y < gy - 1 && remove[labels[idx + gx]]) ||
      (z > 0 && remove[labels[idx - plane]]) ||
      (z < gz - 1 && remove[labels[idx + plane]]);
    if (touches) {
      cellRemove[idx] = 2;
    }
  }

  // Guarda: ninguna celda a un paso (26 vecinos) de una pieza que se conserva
  // se toca. Una celda de la mesa en diagonal con el cuerpo no los conecta
  // (6 vecinos), pero a resolución completa puede contener piel; así la mesa
  // pegada al cuerpo se queda un poco, y el cuerpo nunca pierde nada.
  for (let idx = 0; idx < labels.length; idx++) {
    if (!cellRemove[idx]) {
      continue;
    }
    const z = Math.floor(idx / plane);
    const rem = idx - z * plane;
    const y = Math.floor(rem / gx);
    const x = rem - y * gx;
    let guarded = false;
    for (let dz = -1; dz <= 1 && !guarded; dz++) {
      const zz = z + dz;
      if (zz < 0 || zz >= gz) {
        continue;
      }
      for (let dy = -1; dy <= 1 && !guarded; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= gy) {
          continue;
        }
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= gx) {
            continue;
          }
          const l = labels[xx + yy * gx + zz * plane];
          if (l && !remove[l]) {
            guarded = true;
            break;
          }
        }
      }
    }
    if (guarded) {
      cellRemove[idx] = 0;
    }
  }

  // A resolución completa. Sólo se quita lo sólido: el aire no cambia nada.
  const mask = new Uint8Array(nx * ny * nz);
  let removedVoxels = 0;
  for (let k = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++) {
      const rowCell = Math.floor(j / step) * gx + k * plane;
      for (let i = 0; i < nx; i++) {
        if (!cellRemove[Math.floor(i / step) + rowCell]) {
          continue;
        }
        const v = i + j * nx + k * nx * ny;
        if (data[v] > SOLID_HU) {
          mask[v] = 1;
          removedVoxels++;
        }
      }
    }
  }

  return { mask, removedVoxels, pieces };
}
