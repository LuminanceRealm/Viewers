import { getEnabledElement, Types as csTypes } from '@cornerstonejs/core';
import { AnnotationDisplayTool, drawing, utilities as csToolsUtils } from '@cornerstonejs/tools';

import { canEditVolume, VOLUME_SCISSOR_TOOL_NAME } from '../utils/volumeEdit';

const { drawPolyline } = drawing;

/**
 * NUBIX: tijera del render 3D. Con el ratón o un dedo se traza un contorno
 * sobre la imagen; al soltar, se quita del 3D todo lo que cae dentro, en toda
 * la profundidad (ver `utils/volumeEdit`). El MPR no se toca.
 *
 * Mismo patrón que `DentalArchTool`: `AnnotationDisplayTool` que dibuja su
 * propio trazo, con los nombres de callback de ratón y de tacto.
 */
class VolumeScissorTool extends AnnotationDisplayTool {
  static toolName = VOLUME_SCISSOR_TOOL_NAME;

  private stroke: { viewportId: string; points: csTypes.Point2[] } | null = null;

  constructor(
    toolProps = {},
    defaultToolProps = {
      supportedInteractionTypes: ['Mouse', 'Touch'],
      configuration: {
        /** Lo recibe el comando: corta y avisa. */
        onStroke: (_viewport, _points: csTypes.Point2[]) => {},
      },
    }
  ) {
    super(toolProps, defaultToolProps);
  }

  preMouseDownCallback = (evt): boolean => {
    const { element, currentPoints } = evt.detail;
    const viewport = getEnabledElement(element)?.viewport;
    if (!viewport || !canEditVolume(viewport)) {
      return false;
    }
    this.stroke = { viewportId: viewport.id, points: [currentPoints.canvas] };
    return true;
  };

  mouseDragCallback = (evt): void => {
    if (!this.stroke) {
      return;
    }
    const point = evt.detail.currentPoints.canvas as csTypes.Point2;
    const last = this.stroke.points[this.stroke.points.length - 1];
    // Un punto cada 2 px basta y mantiene el polígono corto.
    if (Math.hypot(point[0] - last[0], point[1] - last[1]) >= 2) {
      this.stroke.points.push(point);
      csToolsUtils.triggerAnnotationRenderForViewportIds([this.stroke.viewportId]);
    }
  };

  mouseUpCallback = (evt): void => {
    const stroke = this.stroke;
    this.stroke = null;
    if (!stroke) {
      return;
    }
    csToolsUtils.triggerAnnotationRenderForViewportIds([stroke.viewportId]);
    const viewport = getEnabledElement(evt?.detail?.element)?.viewport;
    if (viewport && stroke.points.length >= 3) {
      this.configuration.onStroke(viewport, stroke.points);
    }
  };

  preTouchStartCallback = (evt): boolean => this.preMouseDownCallback(evt);
  touchDragCallback = (evt): void => this.mouseDragCallback(evt);
  touchEndCallback = (evt): void => this.mouseUpCallback(evt);

  renderAnnotation = (enabledElement: csTypes.IEnabledElement, svgDrawingHelper): boolean => {
    const stroke = this.stroke;
    if (!stroke || stroke.viewportId !== enabledElement.viewport.id || stroke.points.length < 2) {
      return false;
    }
    drawPolyline(svgDrawingHelper, 'nubix-volume-scissor', 'stroke', stroke.points, {
      color: 'rgb(251, 191, 36)',
      lineWidth: 2,
      lineDash: '6,4',
      closePath: true,
    });
    return true;
  };
}

export default VolumeScissorTool;
