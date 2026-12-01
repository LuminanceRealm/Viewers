import { getEnabledElement } from '@cornerstonejs/core';
import { BaseTool } from '@cornerstonejs/tools';

import { tiltCamera } from '../utils/obliquePlane/geometry';
import { isObliqueVolume, OBLIQUE_TOOL_NAME } from '../utils/obliquePlane';

/**
 * NUBIX: inclina el plano de reconstrucción con el arrastre (ratón o un dedo).
 * Horizontal gira alrededor del eje vertical de la pantalla, vertical
 * alrededor del horizontal; el centro de la vista queda fijo. Sólo actúa en
 * vistas de volumen ortográficas: en un stack el arrastre no hace nada, y la
 * conversión la hace el botón de la barra, nunca un arrastre.
 */
class ObliquePlaneTool extends BaseTool {
  static toolName = OBLIQUE_TOOL_NAME;

  constructor(
    toolProps = {},
    defaultToolProps = {
      supportedInteractionTypes: ['Mouse', 'Touch'],
      configuration: {},
    }
  ) {
    super(toolProps, defaultToolProps);
  }

  mouseDragCallback = evt => this._tilt(evt);

  touchDragCallback = evt => this._tilt(evt);

  _tilt(evt) {
    const { element, deltaPoints } = evt.detail;
    const viewport = getEnabledElement(element)?.viewport;
    if (!isObliqueVolume(viewport)) {
      return;
    }
    const [dx, dy] = deltaPoints.canvas;
    if (!dx && !dy) {
      return;
    }
    const camera = viewport.getCamera();
    const { viewPlaneNormal, viewUp, focalPoint, position } = tiltCamera(camera as never, dx, dy);
    viewport.setCamera({
      viewPlaneNormal: viewPlaneNormal as never,
      viewUp: viewUp as never,
      focalPoint: focalPoint as never,
      position: position as never,
    });
    viewport.render();
  }
}

export default ObliquePlaneTool;
