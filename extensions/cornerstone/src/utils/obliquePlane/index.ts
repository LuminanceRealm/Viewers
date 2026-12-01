import { cache, Enums, metaData, VolumeViewport } from '@cornerstonejs/core';

import {
  acquisitionAxes,
  dot,
  normalize,
  obliquityDegrees,
  OBLIQUE_TOLERANCE_DEG,
} from './geometry';

/**
 * NUBIX: plano oblicuo en el visor 2D, sin cambiar de diseño.
 *
 * Un stack sólo muestra los cortes tal como llegaron, así que para inclinar
 * el plano la serie pasa a `VolumeViewport` en el mismo hueco de la rejilla
 * (mismo patrón que `SegmentationService.convertStackToVolumeViewport`), y la
 * herramienta `ObliquePlane` gira la cámara con el arrastre. Al volver, la
 * serie regresa a stack en el corte más cercano al centro de la vista.
 *
 * Seguridad, decidido con Arturo:
 * - el giro es un modo explícito (una herramienta de la barra); un arrastre
 *   por costumbre con otra herramienta nunca inclina el plano;
 * - mientras el plano no sea de adquisición, la esquina dice "Oblicuo N°",
 *   aunque el modo esté apagado (también en el MPR, si se giró la mira);
 * - el stack no se toca hasta que se pide inclinar.
 */

export const OBLIQUE_TOOL_NAME = 'ObliquePlane';

/** Se emite en el elemento al entrar o salir del plano oblicuo. */
export const OBLIQUE_STATE_EVENT = 'nubix-oblique-state';

/** viewportId → display set que se convirtió a volumen para inclinarlo. */
const converted = new Map<string, string>();
/** Conversiones en curso (entre pedir el volumen y que llegue). */
const pending = new Set<string>();

export function isObliqueVolume(viewport): viewport is VolumeViewport {
  return viewport instanceof VolumeViewport && viewport.type === Enums.ViewportType.ORTHOGRAPHIC;
}

/**
 * El viewport es un stack que esta herramienta convirtió y sigue mostrando esa
 * serie como volumen. Si se arrastró otra serie o cambió el protocolo, deja de
 * serlo y se olvida.
 */
export function isConvertedForOblique(servicesManager, viewportId: string): boolean {
  const uid = converted.get(viewportId);
  if (!uid) {
    return false;
  }
  const { cornerstoneViewportService } = servicesManager.services;
  const viewport = cornerstoneViewportService.getCornerstoneViewport(viewportId);
  const { displaySet } = getDisplaySet(servicesManager, viewportId);
  if (!isObliqueVolume(viewport) || displaySet?.displaySetInstanceUID !== uid) {
    // Mientras la conversión está en curso el viewport aún es stack: no olvidar.
    if (!pending.has(viewportId)) {
      converted.delete(viewportId);
    }
    return false;
  }
  return true;
}

/** Ejes de adquisición del volumen que muestra el viewport. */
export function viewportAxes(viewport): number[][] | null {
  if (!isObliqueVolume(viewport)) {
    return null;
  }
  const volumeId = viewport.getVolumeId?.();
  const direction = volumeId ? cache.getVolume(volumeId)?.direction : undefined;
  return direction ? acquisitionAxes(Array.from(direction)) : null;
}

/** Grados de oblicuidad del plano visible, o null si no es una vista de volumen. */
export function viewportObliquity(viewport): number | null {
  const axes = viewportAxes(viewport);
  if (!axes) {
    return null;
  }
  const { viewPlaneNormal } = viewport.getCamera();
  return viewPlaneNormal ? obliquityDegrees(viewPlaneNormal, axes) : null;
}

/** Texto ámbar de la esquina, o null si el plano es de adquisición. */
export function obliqueOverlayText(viewport): string | null {
  const degrees = viewportObliquity(viewport);
  if (degrees === null || degrees < OBLIQUE_TOLERANCE_DEG) {
    return null;
  }
  return `Oblicuo ${formatDegrees(degrees)}`;
}

export function formatDegrees(degrees: number): string {
  return degrees < 10 ? `${degrees.toFixed(1)}°` : `${Math.round(degrees)}°`;
}

/**
 * Oblicuidad del plano donde se dibujó una medición, respecto a la serie a la
 * que pertenece. null si no se puede saber o si es un plano de adquisición o
 * una reconstrucción ortogonal.
 */
export function measurementObliquity(viewPlaneNormal, displaySet): number | null {
  if (!viewPlaneNormal || !displaySet) {
    return null;
  }
  // `instance` apunta a un corte (no al localizador, ver splitLocalizers).
  const instance = displaySet.instance ?? displaySet.instances?.[0];
  const axes = acquisitionAxes(instance?.ImageOrientationPatient);
  if (!axes) {
    return null;
  }
  const degrees = obliquityDegrees(viewPlaneNormal, axes);
  return degrees >= OBLIQUE_TOLERANCE_DEG ? degrees : null;
}

function getDisplaySet(servicesManager, viewportId) {
  const { viewportGridService, displaySetService } = servicesManager.services;
  const gridViewport = viewportGridService.getState().viewports.get(viewportId);
  const uid = gridViewport?.displaySetInstanceUIDs?.[0];
  return { gridViewport, displaySet: uid ? displaySetService.getDisplaySetByUID(uid) : null };
}

/** Se puede inclinar: un stack de una serie reconstruible, o el volumen que ya se convirtió. */
export function canTiltViewport(servicesManager, viewportId: string): boolean {
  const { cornerstoneViewportService } = servicesManager.services;
  const viewport = cornerstoneViewportService.getCornerstoneViewport(viewportId);
  if (!viewport) {
    return false;
  }
  if (isConvertedForOblique(servicesManager, viewportId)) {
    return true;
  }
  if (viewport.type !== Enums.ViewportType.STACK) {
    return false;
  }
  const { displaySet } = getDisplaySet(servicesManager, viewportId);
  return !!displaySet?.isReconstructable;
}

function voiOf(viewport) {
  const { voiRange, invert } = viewport.getProperties?.() ?? {};
  return { voiRange, invert };
}

function applyVoi(viewport, { voiRange, invert }) {
  if (!voiRange) {
    return;
  }
  viewport.setProperties({ voiRange, invert });
}

/**
 * Pasa el stack a volumen en orientación de adquisición, en el mismo corte,
 * con la misma ventana, zoom y desplazamiento. Resuelve cuando el volumen
 * está asignado (o de inmediato si ya lo estaba).
 */
export function convertToObliqueVolume(servicesManager, viewportId: string): Promise<boolean> {
  const { cornerstoneViewportService, viewportGridService } = servicesManager.services;
  const stack = cornerstoneViewportService.getCornerstoneViewport(viewportId);

  if (isConvertedForOblique(servicesManager, viewportId)) {
    return Promise.resolve(true);
  }
  const { gridViewport, displaySet } = getDisplaySet(servicesManager, viewportId);
  if (!stack || stack.type !== Enums.ViewportType.STACK || !displaySet?.isReconstructable) {
    return Promise.resolve(false);
  }

  const presentation = stack.getViewPresentation();
  const reference = stack.getViewReference();
  const voi = voiOf(stack);
  const { element } = stack;

  return new Promise(resolve => {
    const onNewVolume = () => {
      element.removeEventListener(Enums.Events.VOLUME_VIEWPORT_NEW_VOLUME, onNewVolume);
      pending.delete(viewportId);
      const volume = cornerstoneViewportService.getCornerstoneViewport(viewportId);
      if (!isObliqueVolume(volume)) {
        converted.delete(viewportId);
        resolve(false);
        return;
      }
      try {
        volume.setViewPresentation(presentation);
        volume.setViewReference(reference);
        applyVoi(volume, voi);
      } catch (error) {
        console.warn('[NUBIX] plano oblicuo: no se pudo conservar la vista', error);
      }
      volume.render();
      element.dispatchEvent(new CustomEvent(OBLIQUE_STATE_EVENT));
      resolve(true);
    };

    element.addEventListener(Enums.Events.VOLUME_VIEWPORT_NEW_VOLUME, onNewVolume);
    // Si el volumen nunca llega (la tarjeta gráfica cayó), no dejar la marca colgada.
    setTimeout(() => {
      if (pending.delete(viewportId)) {
        element.removeEventListener(Enums.Events.VOLUME_VIEWPORT_NEW_VOLUME, onNewVolume);
        resolve(isObliqueVolume(cornerstoneViewportService.getCornerstoneViewport(viewportId)));
      }
    }, 60000);
    converted.set(viewportId, displaySet.displaySetInstanceUID);
    pending.add(viewportId);

    viewportGridService.setDisplaySetsForViewport({
      viewportId,
      displaySetInstanceUIDs: gridViewport.displaySetInstanceUIDs,
      viewportOptions: {
        ...gridViewport.viewportOptions,
        viewportType: 'volume',
        orientation: 'acquisition',
      },
    });
  });
}

/**
 * Índice en `displaySet.imageIds` del corte más cercano al centro de la vista,
 * medido sobre la normal de adquisición. Así el stack vuelve donde estaba el
 * radiólogo, aunque el plano estuviera inclinado.
 */
function nearestImageIndex(volume, displaySet): number | undefined {
  const axes = viewportAxes(volume);
  const { focalPoint } = volume.getCamera();
  const imageIds: string[] = displaySet?.imageIds ?? [];
  if (!axes || !focalPoint || !imageIds.length) {
    return undefined;
  }
  const normal = normalize(axes[2]);
  const target = dot(focalPoint, normal);
  let best: number | undefined;
  let bestDistance = Infinity;
  imageIds.forEach((imageId, index) => {
    const plane = metaData.get('imagePlaneModule', imageId);
    const position = plane?.imagePositionPatient;
    const orientation = plane?.imageOrientationPatient;
    if (!position) {
      return;
    }
    // Un localizador dentro de la serie tiene otra orientación: no cuenta.
    const own = acquisitionAxes(orientation);
    if (own && Math.abs(dot(own[2], normal)) < 0.99) {
      return;
    }
    const distance = Math.abs(dot(position, normal) - target);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = index;
    }
  });
  return best;
}

/** Vuelve al stack original, en el corte más cercano al centro de la vista. */
export function returnToAcquisition(servicesManager, viewportId: string): boolean {
  const { cornerstoneViewportService, viewportGridService } = servicesManager.services;
  const volume = cornerstoneViewportService.getCornerstoneViewport(viewportId);
  if (!isConvertedForOblique(servicesManager, viewportId)) {
    return false;
  }
  const { gridViewport, displaySet } = getDisplaySet(servicesManager, viewportId);
  if (!gridViewport) {
    return false;
  }

  const index = nearestImageIndex(volume, displaySet);
  const presentation = volume.getViewPresentation();
  const voi = voiOf(volume);
  const { element } = volume;

  const onNewStack = () => {
    element.removeEventListener(Enums.Events.STACK_VIEWPORT_NEW_STACK, onNewStack);
    const stack = cornerstoneViewportService.getCornerstoneViewport(viewportId);
    if (!stack || stack.type !== Enums.ViewportType.STACK) {
      return;
    }
    try {
      // La vista de volumen no conserva rotación de imagen: no se le pasa al stack.
      stack.setViewPresentation({ zoom: presentation.zoom, pan: presentation.pan });
      applyVoi(stack, voi);
    } catch (error) {
      console.warn('[NUBIX] plano oblicuo: no se pudo conservar la vista', error);
    }
    stack.render();
  };
  element.addEventListener(Enums.Events.STACK_VIEWPORT_NEW_STACK, onNewStack);

  converted.delete(viewportId);
  const { orientation, ...viewportOptions } = gridViewport.viewportOptions ?? {};
  viewportGridService.setDisplaySetsForViewport({
    viewportId,
    displaySetInstanceUIDs: gridViewport.displaySetInstanceUIDs,
    viewportOptions: {
      ...viewportOptions,
      viewportType: 'stack',
      initialImageOptions: index === undefined ? undefined : { index },
    },
  });
  element.dispatchEvent(new CustomEvent(OBLIQUE_STATE_EVENT));
  return true;
}
