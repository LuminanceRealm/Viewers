import { cache, metaData, volumeLoader, VolumeViewport3D } from '@cornerstonejs/core';

import { detectTable } from './tableDetection';
import { markInsideStroke, planeAxes, Point2, rasterizePolygon } from './scissorGeometry';
import { scheduleGpuHealthCheck } from '../watchWebGLContextLoss';

/**
 * NUBIX: quitar la mesa y recortar con tijera en el render 3D de una TC.
 *
 * El 3D y el MPR comparten el mismo volumen (y la misma textura en la tarjeta
 * gráfica). Borrar vóxeles del original los borraría también del MPR, donde
 * se mide. Por eso la primera edición crea una copia sólo para el viewport 3D
 * (`createLocalVolume`) y el actor pasa a mostrarla, conservando preajuste,
 * iluminación, calidad y cámara. El MPR no cambia nunca.
 *
 * Cada operación deja su número en `labels` (1 = mesa, 2.. = recortes), así
 * que deshacer devuelve sólo lo suyo, leyendo los valores del volumen
 * original. Cuando no queda ninguna, el viewport vuelve al original y la
 * copia se libera. Nada se guarda: al recargar o cambiar de distribución, el
 * 3D vuelve completo.
 */

export const VOLUME_SCISSOR_TOOL_NAME = 'VolumeScissor';
/** Se emite en el elemento del viewport cada vez que cambia la edición. */
export const VOLUME_EDIT_EVENT = 'nubix-volume-edit';

const TABLE_OP = 1;
const MAX_OP = 255;

type EditState = {
  originalVolumeId: string;
  editedVolumeId: string;
  scalars: Float32Array | Int16Array | Uint16Array | Uint8Array | Int8Array;
  labels: Uint8Array;
  /** Operaciones aplicadas, en orden; la mesa es 1. */
  ops: number[];
  nextOp: number;
  fill: number;
};

const states = new Map<string, EditState>();

type ScalarArray = EditState['scalars'];
/** Lo que se lee y se copia del mapper de vtk (no viene tipado en cornerstone). */
type MapperSampling = {
  getSampleDistance?: () => number;
  getMaximumSamplesPerRay?: () => number;
  setSampleDistance?: (value: number) => void;
  setMaximumSamplesPerRay?: (value: number) => void;
};

export function isVolume3D(viewport): viewport is VolumeViewport3D {
  return viewport instanceof VolumeViewport3D;
}

function currentVolumeId(viewport): string | undefined {
  return viewport.getDefaultActor?.()?.referencedId ?? viewport.getVolumeId?.();
}

/** El estado sigue vigente sólo si el viewport muestra todavía la copia. */
function getState(viewport): EditState | undefined {
  const state = states.get(viewport.id);
  if (state && currentVolumeId(viewport) !== state.editedVolumeId) {
    // OHIF recreó el viewport (cambio de distribución o de serie): se olvida.
    forget(viewport.id);
    return undefined;
  }
  return state;
}

function forget(viewportId: string) {
  const state = states.get(viewportId);
  if (!state) {
    return;
  }
  states.delete(viewportId);
  try {
    cache.removeVolumeLoadObject(state.editedVolumeId);
  } catch (error) {
    console.warn('[NUBIX] edición 3D: no se pudo liberar la copia', error);
  }
}

/** Sólo TC: el umbral de la mesa y el relleno con aire suponen HU. */
export function canEditVolume(viewport): boolean {
  if (!isVolume3D(viewport)) {
    return false;
  }
  const volumeId = getState(viewport)?.originalVolumeId ?? currentVolumeId(viewport);
  const volume = volumeId ? cache.getVolume(volumeId) : undefined;
  if (!volume) {
    return false;
  }
  const modality =
    volume.metadata?.Modality ??
    (volume.imageIds?.[0] ? metaData.get('generalSeriesModule', volume.imageIds[0])?.modality : '');
  return modality === 'CT';
}

export type EditSummary = { table: boolean; cuts: number };

export function getEditSummary(viewport): EditSummary {
  const state = viewport && isVolume3D(viewport) ? getState(viewport) : undefined;
  if (!state) {
    return { table: false, cuts: 0 };
  }
  return {
    table: state.ops.includes(TABLE_OP),
    cuts: state.ops.filter(op => op !== TABLE_OP).length,
  };
}

/** Texto ámbar de la esquina del 3D, o null si el volumen está completo. */
export function volumeEditOverlayText(viewport): string | null {
  const { table, cuts } = getEditSummary(viewport);
  const parts = [];
  if (table) {
    parts.push('Mesa quitada');
  }
  if (cuts) {
    parts.push(cuts === 1 ? '1 recorte' : `${cuts} recortes`);
  }
  return parts.length ? `3D editado: ${parts.join(', ')}` : null;
}

/**
 * Cambia el volumen que muestra el viewport 3D sin perder cómo se ve: el
 * actor nuevo comparte la propiedad del anterior (preajuste, opacidad,
 * iluminación) y el muestreo del mapper; la cámara se restaura.
 */
async function showVolume(viewport: VolumeViewport3D, volumeId: string, servicesManager) {
  const old = viewport.getDefaultActor();
  const property = old?.actor.getProperty();
  const oldMapper = old?.actor.getMapper() as unknown as MapperSampling;
  const sampleDistance = oldMapper?.getSampleDistance?.();
  const samplesPerRay = oldMapper?.getMaximumSamplesPerRay?.();
  const camera = viewport.getCamera();

  await viewport.setVolumes([{ volumeId }], false, true);

  const actor = viewport.getDefaultActor()?.actor;
  if (actor && property) {
    actor.setProperty(property);
  }
  const mapper = actor?.getMapper() as unknown as MapperSampling;
  if (sampleDistance) {
    mapper?.setSampleDistance?.(sampleDistance);
  }
  if (samplesPerRay) {
    mapper?.setMaximumSamplesPerRay?.(samplesPerRay);
  }
  viewport.setCamera(camera);
  viewport.render();
  // La copia es otra textura 3D del mismo tamaño: si no cabe, que se avise igual
  // que con el MPR.
  scheduleGpuHealthCheck(viewport.getRenderingEngine(), servicesManager);
}

async function ensureState(viewport: VolumeViewport3D, servicesManager): Promise<EditState> {
  const existing = getState(viewport);
  if (existing) {
    return existing;
  }
  const originalVolumeId = currentVolumeId(viewport);
  const original = originalVolumeId ? cache.getVolume(originalVolumeId) : undefined;
  if (!original) {
    throw new Error('No hay volumen en esta vista.');
  }
  const source = original.voxelManager.getCompleteScalarDataArray() as ScalarArray;
  const Ctor = source.constructor as new (length: number) => ScalarArray;
  const scalars = new Ctor(source.length);
  scalars.set(source);

  let fill = Infinity;
  for (let i = 0; i < scalars.length; i++) {
    if (scalars[i] < fill) {
      fill = scalars[i];
    }
  }

  const editedVolumeId = `nubix-edit3d:${viewport.id}:${Date.now()}`;
  const { metadata, dimensions, spacing, origin, direction } = original;
  volumeLoader.createLocalVolume(editedVolumeId, {
    metadata,
    dimensions,
    spacing,
    origin,
    direction,
    scalarData: scalars,
  });

  const state: EditState = {
    originalVolumeId,
    editedVolumeId,
    scalars,
    labels: new Uint8Array(scalars.length),
    ops: [],
    nextOp: TABLE_OP + 1,
    fill,
  };
  states.set(viewport.id, state);
  await showVolume(viewport, editedVolumeId, servicesManager);
  return state;
}

/** Sube los vóxeles editados a la copia y redibuja. */
function commit(viewport: VolumeViewport3D, state: EditState) {
  const edited = cache.getVolume(state.editedVolumeId);
  edited.voxelManager.setCompleteScalarDataArray(state.scalars);
  edited.invalidate();
  viewport.render();
  viewport.element.dispatchEvent(new CustomEvent(VOLUME_EDIT_EVENT));
}

/** Devuelve al valor original los vóxeles de una operación. */
function restoreOp(state: EditState, op: number) {
  const original = cache.getVolume(state.originalVolumeId);
  const { labels, scalars } = state;
  const vm = original.voxelManager;
  for (let i = 0; i < labels.length; i++) {
    if (labels[i] === op) {
      labels[i] = 0;
      scalars[i] = vm.getAtIndex(i) as number;
    }
  }
  state.ops = state.ops.filter(o => o !== op);
}

/** Si ya no queda ninguna edición, el 3D vuelve al volumen original. */
async function settle(viewport: VolumeViewport3D, state: EditState, servicesManager) {
  if (state.ops.length) {
    commit(viewport, state);
    return;
  }
  await showVolume(viewport, state.originalVolumeId, servicesManager);
  states.delete(viewport.id);
  try {
    cache.removeVolumeLoadObject(state.editedVolumeId);
  } catch (error) {
    console.warn('[NUBIX] edición 3D: no se pudo liberar la copia', error);
  }
  viewport.element.dispatchEvent(new CustomEvent(VOLUME_EDIT_EVENT));
}

export type TableResult = { removed: boolean; message: string };

/** Quita la mesa. Si no la encuentra separada del cuerpo, no toca nada. */
export async function removeTable(
  viewport: VolumeViewport3D,
  servicesManager
): Promise<TableResult> {
  if (getEditSummary(viewport).table) {
    return { removed: true, message: 'La mesa ya está quitada.' };
  }
  const volumeId = getState(viewport)?.originalVolumeId ?? currentVolumeId(viewport);
  const original = cache.getVolume(volumeId);
  const data = original.voxelManager.getCompleteScalarDataArray() as ArrayLike<number>;
  const detection = detectTable(data, {
    dimensions: original.dimensions,
    spacing: original.spacing,
    direction: Array.from(original.direction),
  });
  if (!detection.mask) {
    const message =
      detection.reason === 'not-ct'
        ? 'Esta serie no está en unidades Hounsfield; no se puede buscar la mesa.'
        : 'No se encontró la mesa separada del cuerpo. Puede quitarla con la tijera.';
    return { removed: false, message };
  }
  const state = await ensureState(viewport, servicesManager);
  const { mask } = detection;
  for (let i = 0; i < mask.length; i++) {
    if (mask[i] && !state.labels[i]) {
      state.labels[i] = TABLE_OP;
      state.scalars[i] = state.fill;
    }
  }
  state.ops.push(TABLE_OP);
  commit(viewport, state);
  return { removed: true, message: 'Mesa quitada del 3D.' };
}

export async function restoreTable(viewport: VolumeViewport3D, servicesManager) {
  const state = getState(viewport);
  if (!state || !state.ops.includes(TABLE_OP)) {
    return;
  }
  restoreOp(state, TABLE_OP);
  await settle(viewport, state, servicesManager);
}

/**
 * Recorta lo que cae dentro del trazo (en píxeles de pantalla) a lo largo de
 * toda la profundidad. Devuelve cuántos vóxeles quitó.
 */
export async function cutWithStroke(
  viewport: VolumeViewport3D,
  stroke: Point2[],
  servicesManager
): Promise<number> {
  if (stroke.length < 3) {
    return 0;
  }
  // Se proyecta antes de cambiar de volumen: la cámara es la que vio el usuario.
  const canvas = viewport.canvas;
  const width = Math.max(1, Math.round(canvas.clientWidth));
  const height = Math.max(1, Math.round(canvas.clientHeight));
  const raster = rasterizePolygon(stroke, width, height);

  const state = await ensureState(viewport, servicesManager);
  if (state.nextOp > MAX_OP) {
    throw new Error('Demasiados recortes: deshaga alguno o restaure el volumen.');
  }
  const edited = cache.getVolume(state.editedVolumeId);
  const dims = edited.dimensions;
  // Se recorre en planos lo más de frente posible a la cámara.
  const { viewPlaneNormal } = viewport.getCamera();
  const dir = Array.from(edited.direction);
  let axis = 2;
  let best = -1;
  for (let a = 0; a < 3; a++) {
    const cos = Math.abs(
      dir[a * 3] * viewPlaneNormal[0] +
        dir[a * 3 + 1] * viewPlaneNormal[1] +
        dir[a * 3 + 2] * viewPlaneNormal[2]
    );
    if (cos > best) {
      best = cos;
      axis = a;
    }
  }
  const [ua, va] = planeAxes(axis);
  const corners = (s: number) =>
    [
      [0, 0],
      [dims[ua] - 1, 0],
      [dims[ua] - 1, dims[va] - 1],
      [0, dims[va] - 1],
    ].map(([u, v]) => {
      const ijk: [number, number, number] = [0, 0, 0];
      ijk[axis] = s;
      ijk[ua] = u;
      ijk[va] = v;
      return viewport.worldToCanvas(edited.imageData.indexToWorld(ijk) as [number, number, number]);
    });

  const op = state.nextOp;
  const { fill, scalars } = state;
  const marked = markInsideStroke(
    dims,
    axis,
    corners,
    raster,
    width,
    height,
    state.labels,
    op,
    // El aire ya es invisible: marcarlo sólo gastaría tiempo al deshacer.
    v => scalars[v] <= fill
  );
  if (!marked) {
    if (!state.ops.length) {
      await settle(viewport, state, servicesManager);
    }
    return 0;
  }
  for (let i = 0; i < state.labels.length; i++) {
    if (state.labels[i] === op) {
      scalars[i] = fill;
    }
  }
  state.ops.push(op);
  state.nextOp++;
  commit(viewport, state);
  return marked;
}

/** Deshace el último recorte (no la mesa, que tiene su propio botón). */
export async function undoLastCut(viewport: VolumeViewport3D, servicesManager) {
  const state = getState(viewport);
  const last = state?.ops.filter(op => op !== TABLE_OP).pop();
  if (!state || !last) {
    return;
  }
  restoreOp(state, last);
  await settle(viewport, state, servicesManager);
}

/** Vuelve al volumen completo. */
export async function restoreVolume(viewport: VolumeViewport3D, servicesManager) {
  const state = getState(viewport);
  if (!state) {
    return;
  }
  state.ops = [];
  await settle(viewport, state, servicesManager);
}
