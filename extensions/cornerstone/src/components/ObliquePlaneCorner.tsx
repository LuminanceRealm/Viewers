import React, { useEffect, useState } from 'react';
import { Enums } from '@cornerstonejs/core';
import { Tooltip, TooltipContent, TooltipTrigger } from '@ohif/ui-next';

import { cross, dot, normalize } from '../utils/obliquePlane/geometry';
import {
  isConvertedForOblique,
  OBLIQUE_STATE_EVENT,
  viewportObliquity,
} from '../utils/obliquePlane';

/**
 * NUBIX: cubo de orientación y "Volver a adquisición" en la esquina de una
 * vista que se inclinó. El cubo sólo indica (las caras son las del paciente,
 * LPS); el giro se hace arrastrando la imagen con el modo activo. Sólo existe
 * en las vistas que convirtió el botón "Inclinar plano": en el MPR la mira ya
 * dice cómo está el plano y la etiqueta "Oblicuo N°" basta.
 */

const SIZE = 28;
const HALF = 7;

// Caras del cubo en LPS: normal y letra de la cara que mira hacia allá.
const FACES: Array<{ normal: number[]; label: string }> = [
  { normal: [1, 0, 0], label: 'L' },
  { normal: [-1, 0, 0], label: 'R' },
  { normal: [0, 1, 0], label: 'P' },
  { normal: [0, -1, 0], label: 'A' },
  { normal: [0, 0, 1], label: 'S' },
  { normal: [0, 0, -1], label: 'I' },
];

function faceCorners(normal: number[]): number[][] {
  // Dos ejes del plano de la cara.
  const u = normal[0] ? [0, 1, 0] : [1, 0, 0];
  const v = cross(normal, u);
  return [
    [1, 1],
    [1, -1],
    [-1, -1],
    [-1, 1],
  ].map(([a, b]) => [0, 1, 2].map(i => normal[i] + a * u[i] + b * v[i]));
}

function OrientationCube({ camera }: { camera: { viewPlaneNormal: number[]; viewUp: number[] } }) {
  const normal = normalize(camera.viewPlaneNormal);
  const up = normalize(camera.viewUp);
  // Igual que cornerstone: derecha de la pantalla = viewUp × viewPlaneNormal.
  const right = normalize(cross(up, normal));
  const project = p => [SIZE / 2 + dot(p, right) * HALF, SIZE / 2 - dot(p, up) * HALF];

  const visible = FACES.map(face => ({ ...face, facing: dot(face.normal, normal) }))
    .filter(face => face.facing > 0.02)
    .sort((a, b) => a.facing - b.facing);

  return (
    <svg
      width={SIZE}
      height={SIZE}
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      aria-hidden="true"
    >
      {visible.map(face => {
        const points = faceCorners(face.normal).map(project);
        const [cx, cy] = project(face.normal);
        return (
          <g key={face.label}>
            <polygon
              points={points.map(p => p.join(',')).join(' ')}
              fill={`rgba(56, 189, 248, ${0.12 + 0.25 * face.facing})`}
              stroke="rgba(148, 163, 184, 0.8)"
              strokeWidth={0.75}
            />
            {face.facing > 0.3 && (
              <text
                x={cx}
                y={cy}
                fill="white"
                fontSize={5 + 3 * face.facing}
                fontWeight={600}
                textAnchor="middle"
                dominantBaseline="central"
              >
                {face.label}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

type ObliquePlaneCornerProps = {
  viewportId: string;
  element: HTMLDivElement | null;
  servicesManager: AppTypes.ServicesManager;
  commandsManager: AppTypes.CommandsManager;
};

export default function ObliquePlaneCorner({
  viewportId,
  element,
  servicesManager,
  commandsManager,
}: ObliquePlaneCornerProps) {
  const { cornerstoneViewportService } = servicesManager.services;
  const [, setRevision] = useState(0);

  useEffect(() => {
    const bump = () => setRevision(r => r + 1);
    const events = [Enums.Events.CAMERA_MODIFIED, Enums.Events.CAMERA_RESET, OBLIQUE_STATE_EVENT];
    events.forEach(name => element?.addEventListener(name, bump));
    const sub = cornerstoneViewportService.subscribe(
      cornerstoneViewportService.EVENTS.VIEWPORT_DATA_CHANGED,
      bump
    );
    return () => {
      events.forEach(name => element?.removeEventListener(name, bump));
      sub.unsubscribe();
    };
  }, [element, cornerstoneViewportService]);

  if (!isConvertedForOblique(servicesManager, viewportId)) {
    return null;
  }
  const viewport = cornerstoneViewportService.getCornerstoneViewport(viewportId);
  const camera = viewport?.getCamera();
  if (!camera?.viewPlaneNormal || !camera?.viewUp) {
    return null;
  }
  const degrees = viewportObliquity(viewport) ?? 0;

  return (
    <div className="pointer-events-auto flex items-center gap-1">
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            data-cy="ReturnToAcquisition"
            className="text-aqua-pale hover:text-primary-light rounded bg-black/40 px-1.5 py-0.5 text-xs"
            onClick={e => {
              e.stopPropagation();
              commandsManager.run('returnToAcquisitionPlane', { viewportId });
            }}
          >
            Volver
          </button>
        </TooltipTrigger>
        <TooltipContent side="bottom">
          {degrees >= 0.5
            ? 'Volver al plano de adquisición, en el corte más cercano'
            : 'Volver a la serie tal como llegó'}
        </TooltipContent>
      </Tooltip>
      <OrientationCube camera={camera} />
    </div>
  );
}
