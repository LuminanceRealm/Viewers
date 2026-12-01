/**
 * NUBIX: geometría del plano oblicuo. Funciones puras, probadas con jest
 * (`geometry.test.js`); lo que toca cornerstone vive en `index.ts`.
 *
 * Vectores como arreglos de 3 números en coordenadas de paciente (LPS).
 */

export type Vec3 = [number, number, number] | number[];

/** Por debajo de esto el plano se considera de adquisición (ruido de redondeo). */
export const OBLIQUE_TOLERANCE_DEG = 0.5;

/** Grados de giro por píxel de arrastre: 100 px ≈ 20°. */
export const DEGREES_PER_PIXEL = 0.2;

export function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function cross(a: Vec3, b: Vec3): number[] {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

export function normalize(a: Vec3): number[] {
  const n = Math.hypot(a[0], a[1], a[2]);
  return n ? [a[0] / n, a[1] / n, a[2] / n] : [0, 0, 0];
}

/** Rodrigues: gira `v` un ángulo (radianes) alrededor del eje unitario `axis`. */
export function rotateAround(v: Vec3, axis: Vec3, angle: number): number[] {
  const k = normalize(axis);
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const kxv = cross(k, v);
  const kdv = dot(k, v);
  return [0, 1, 2].map(i => v[i] * c + kxv[i] * s + k[i] * kdv * (1 - c));
}

/**
 * Ejes de adquisición a partir de ImageOrientationPatient (fila, columna) o
 * de la dirección de un volumen (9 números: fila, columna, normal).
 */
export function acquisitionAxes(orientation: number[]): number[][] | null {
  if (!orientation || orientation.length < 6 || orientation.some(v => !Number.isFinite(v))) {
    return null;
  }
  const row = normalize(orientation.slice(0, 3));
  const col = normalize(orientation.slice(3, 6));
  const normal = normalize(cross(row, col));
  if (!normal[0] && !normal[1] && !normal[2]) {
    return null;
  }
  return [row, col, normal];
}

/**
 * Cuánto se aparta un plano (dado por su normal) del plano de adquisición o
 * de sus reconstrucciones ortogonales. Es el ángulo al eje de adquisición más
 * cercano, así que un sagital o coronal del MPR cuenta como 0 y no como 90.
 */
export function obliquityDegrees(planeNormal: Vec3, axes: number[][]): number {
  const n = normalize(planeNormal);
  const best = Math.max(...axes.map(axis => Math.abs(dot(n, axis))));
  return (Math.acos(Math.min(1, best)) * 180) / Math.PI;
}

export function isOblique(planeNormal: Vec3, axes: number[][] | null): boolean {
  return !!axes && obliquityDegrees(planeNormal, axes) >= OBLIQUE_TOLERANCE_DEG;
}

export type CameraLike = {
  viewPlaneNormal: Vec3;
  viewUp: Vec3;
  focalPoint: Vec3;
  position: Vec3;
};

/**
 * Inclina la cámara alrededor del punto focal. El arrastre horizontal gira
 * alrededor del eje vertical de la pantalla y el vertical alrededor del
 * horizontal, así que la anatomía del centro de la vista no se mueve; nunca
 * gira dentro del plano (eso es la herramienta Rotar).
 */
export function tiltCamera(camera: CameraLike, dxPixels: number, dyPixels: number): CameraLike {
  const toRad = (DEGREES_PER_PIXEL * Math.PI) / 180;
  const up = normalize(camera.viewUp);
  const right = normalize(cross(up, camera.viewPlaneNormal));

  let normal = normalize(camera.viewPlaneNormal);
  let viewUp = up;

  if (dxPixels) {
    normal = rotateAround(normal, up, dxPixels * toRad);
  }
  if (dyPixels) {
    normal = rotateAround(normal, right, dyPixels * toRad);
    viewUp = rotateAround(viewUp, right, dyPixels * toRad);
  }

  normal = normalize(normal);
  // Reortogonaliza para que el error numérico no se acumule en arrastres largos.
  viewUp = normalize(cross(normal, cross(viewUp, normal)));

  const fp = camera.focalPoint;
  const distance = Math.hypot(
    camera.position[0] - fp[0],
    camera.position[1] - fp[1],
    camera.position[2] - fp[2]
  );

  return {
    viewPlaneNormal: normal,
    viewUp,
    focalPoint: [fp[0], fp[1], fp[2]],
    position: [0, 1, 2].map(i => fp[i] + normal[i] * distance),
  };
}
