/**
 * NUBIX: geometría de la tijera 3D. Funciones puras, probadas con jest
 * (`scissorGeometry.test.js`).
 *
 * La tijera quita todo lo que, visto desde la cámara, cae dentro del trazo, a
 * lo largo de toda la profundidad. Para cada corte k del volumen, el paso de
 * (i, j) a la pantalla es una homografía (la cámara del 3D puede ser en
 * perspectiva); se calcula con las cuatro esquinas del corte proyectadas por
 * el propio viewport, así que coincide con lo que se ve.
 */

export type Point2 = [number, number] | number[];

/** Rellena un polígono (par-impar) en un mapa de bits de ancho × alto. */
export function rasterizePolygon(points: Point2[], width: number, height: number): Uint8Array {
  const out = new Uint8Array(width * height);
  if (points.length < 3) {
    return out;
  }
  const xs: number[] = [];
  for (let y = 0; y < height; y++) {
    const cy = y + 0.5;
    xs.length = 0;
    for (let n = 0; n < points.length; n++) {
      const a = points[n];
      const b = points[(n + 1) % points.length];
      if (a[1] <= cy !== b[1] <= cy) {
        xs.push(a[0] + ((cy - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
      }
    }
    xs.sort((p, q) => p - q);
    for (let n = 0; n + 1 < xs.length; n += 2) {
      const from = Math.max(0, Math.ceil(xs[n] - 0.5));
      const to = Math.min(width - 1, Math.floor(xs[n + 1] - 0.5));
      for (let x = from; x <= to; x++) {
        out[x + y * width] = 1;
      }
    }
  }
  return out;
}

/**
 * Homografía que lleva las cuatro esquinas `src` a `dst` (DLT con h33 = 1).
 * Devuelve 9 números por filas, o null si los puntos son degenerados.
 */
export function homographyFrom4(src: Point2[], dst: Point2[]): number[] | null {
  const A: number[][] = [];
  const b: number[] = [];
  for (let n = 0; n < 4; n++) {
    const [x, y] = src[n];
    const [u, v] = dst[n];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }
  // Eliminación gaussiana con pivote parcial.
  const n = 8;
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(A[r][col]) > Math.abs(A[pivot][col])) {
        pivot = r;
      }
    }
    if (Math.abs(A[pivot][col]) < 1e-12) {
      return null;
    }
    [A[col], A[pivot]] = [A[pivot], A[col]];
    [b[col], b[pivot]] = [b[pivot], b[col]];
    for (let r = 0; r < n; r++) {
      if (r === col) {
        continue;
      }
      const f = A[r][col] / A[col][col];
      if (!f) {
        continue;
      }
      for (let c = col; c < n; c++) {
        A[r][c] -= f * A[col][c];
      }
      b[r] -= f * b[col];
    }
  }
  const h = b.map((value, r) => value / A[r][r]);
  return [...h, 1];
}

export function applyHomography(h: number[], x: number, y: number): [number, number] {
  const w = h[6] * x + h[7] * y + h[8];
  return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w];
}

/** Los dos ejes del plano y su tamaño, para cortes perpendiculares a `axis`. */
export function planeAxes(axis: number): [number, number] {
  return axis === 0 ? [1, 2] : axis === 1 ? [0, 2] : [0, 1];
}

/**
 * Marca en `mask` (con el valor `value`, sin pisar lo ya marcado) los vóxeles
 * que caen dentro del trazo.
 *
 * Se recorre el volumen en planos perpendiculares a `axis`, que debe ser el
 * eje del volumen más alineado con la dirección de la vista: un plano visto
 * de canto proyecta sus esquinas sobre una línea y no tiene homografía. Para
 * el plano s, `planeCorners(s)` devuelve en píxeles de pantalla las esquinas
 * (0,0), (nu−1,0), (nu−1,nv−1), (0,nv−1), donde (u, v) son los otros dos ejes
 * en orden (`planeAxes`). `skip(v)` permite no marcar vóxeles (por ejemplo,
 * los que ya son aire). Devuelve cuántos vóxeles marcó.
 */
export function markInsideStroke(
  dimensions: number[],
  axis: number,
  planeCorners: (s: number) => Point2[],
  raster: Uint8Array,
  width: number,
  height: number,
  mask: Uint8Array,
  value: number,
  skip?: (v: number) => boolean
): number {
  const stride = [1, dimensions[0], dimensions[0] * dimensions[1]];
  const [ua, va] = planeAxes(axis);
  const nu = dimensions[ua];
  const nv = dimensions[va];
  const src: Point2[] = [
    [0, 0],
    [nu - 1, 0],
    [nu - 1, nv - 1],
    [0, nv - 1],
  ];
  let marked = 0;
  for (let s = 0; s < dimensions[axis]; s++) {
    const h = homographyFrom4(src, planeCorners(s));
    if (!h) {
      continue;
    }
    const base = s * stride[axis];
    for (let b = 0; b < nv; b++) {
      // Numeradores y denominador son lineales en a: se avanzan sumando.
      let X = h[1] * b + h[2];
      let Y = h[4] * b + h[5];
      let W = h[7] * b + h[8];
      const row = base + b * stride[va];
      for (let a = 0; a < nu; a++, X += h[0], Y += h[3], W += h[6]) {
        const u = Math.floor(X / W);
        const v = Math.floor(Y / W);
        if (u < 0 || v < 0 || u >= width || v >= height || !raster[u + v * width]) {
          continue;
        }
        const idx = row + a * stride[ua];
        if (mask[idx] || (skip && skip(idx))) {
          continue;
        }
        mask[idx] = value;
        marked++;
      }
    }
  }
  return marked;
}
