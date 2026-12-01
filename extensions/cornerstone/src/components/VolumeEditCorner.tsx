import React, { useEffect, useState } from 'react';

import { VOLUME_EDIT_EVENT, volumeEditOverlayText } from '../utils/volumeEdit';

type VolumeEditCornerProps = {
  viewportId: string;
  element: HTMLDivElement | null;
  servicesManager: AppTypes.ServicesManager;
};

/**
 * NUBIX: etiqueta ámbar "3D editado: mesa quitada, 2 recortes" sobre el
 * render 3D. El viewport 3D no tiene overlay de texto, así que va como
 * componente de esquina. Devuelve null mientras el volumen esté completo.
 */
export default function VolumeEditCorner({
  viewportId,
  element,
  servicesManager,
}: VolumeEditCornerProps) {
  const { cornerstoneViewportService } = servicesManager.services;
  const [, setRevision] = useState(0);

  useEffect(() => {
    const bump = () => setRevision(r => r + 1);
    element?.addEventListener(VOLUME_EDIT_EVENT, bump);
    const sub = cornerstoneViewportService.subscribe(
      cornerstoneViewportService.EVENTS.VIEWPORT_DATA_CHANGED,
      bump
    );
    return () => {
      element?.removeEventListener(VOLUME_EDIT_EVENT, bump);
      sub.unsubscribe();
    };
  }, [element, cornerstoneViewportService]);

  const text = volumeEditOverlayText(cornerstoneViewportService.getCornerstoneViewport(viewportId));
  if (!text) {
    return null;
  }
  return (
    <div
      data-cy="VolumeEditLabel"
      className="rounded bg-black/50 px-1.5 py-0.5 text-xs"
      style={{ color: '#fbbf24' }}
      title="El 3D muestra una copia editada del volumen; el MPR no cambia"
    >
      {text}
    </div>
  );
}
