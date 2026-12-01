import React, { useEffect, useState } from 'react';
import {
  Button,
  Icons,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  useViewportGrid,
} from '@ohif/ui-next';

import { canTiltViewport, OBLIQUE_STATE_EVENT, OBLIQUE_TOOL_NAME } from '../utils/obliquePlane';

/**
 * NUBIX: botón "Inclinar plano". Sólo aparece si la vista activa es una serie
 * reconstruible (o el volumen que ya se inclinó); en radiografías, US o el MPR
 * no ocupa sitio. Encendido = el arrastre inclina el plano; elegir otra
 * herramienta lo apaga, y el plano se queda donde quedó con su etiqueta.
 */
export default function ToolbarObliquePlane({ servicesManager, commandsManager }: withAppTypes) {
  const { cornerstoneViewportService, toolGroupService, toolbarService } = servicesManager.services;
  const [{ activeViewportId }] = useViewportGrid();
  const [busy, setBusy] = useState(false);
  const [, setRevision] = useState(0);

  useEffect(() => {
    const bump = () => setRevision(r => r + 1);
    const subs = [
      cornerstoneViewportService.subscribe(
        cornerstoneViewportService.EVENTS.VIEWPORT_DATA_CHANGED,
        bump
      ),
      toolbarService.subscribe(toolbarService.EVENTS.TOOL_BAR_STATE_MODIFIED, bump),
    ];
    return () => subs.forEach(s => s.unsubscribe());
  }, [cornerstoneViewportService, toolbarService]);

  const viewport = cornerstoneViewportService.getCornerstoneViewport(activeViewportId);

  useEffect(() => {
    const element = viewport?.element;
    const bump = () => setRevision(r => r + 1);
    element?.addEventListener(OBLIQUE_STATE_EVENT, bump);
    return () => element?.removeEventListener(OBLIQUE_STATE_EVENT, bump);
  }, [viewport]);

  const toolGroup = toolGroupService.getToolGroupForViewport(activeViewportId);
  if (
    !toolGroup?.hasTool(OBLIQUE_TOOL_NAME) ||
    !canTiltViewport(servicesManager, activeViewportId)
  ) {
    return null;
  }

  const isActive = toolGroup.getActivePrimaryMouseButtonTool() === OBLIQUE_TOOL_NAME;

  const onClick = async () => {
    setBusy(true);
    try {
      await commandsManager.run('toggleObliquePlane', { viewportId: activeViewportId });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span data-cy="ObliquePlane">
          <Button
            variant="ghost"
            size="icon"
            disabled={busy}
            aria-pressed={isActive}
            aria-label="Inclinar plano"
            onClick={onClick}
            className={`inline-flex h-10 w-10 items-center justify-center !rounded-lg ${
              isActive
                ? 'bg-highlight text-background hover:!bg-highlight/80'
                : 'text-foreground/80 hover:bg-background hover:text-highlight bg-transparent'
            } ${busy ? 'animate-pulse' : ''}`}
          >
            <Icons.ByName
              name="tool-oblique-plane"
              className="h-7 w-7"
            />
          </Button>
        </span>
      </TooltipTrigger>
      <TooltipContent side="bottom">
        {isActive
          ? 'Inclinar plano: arrastre para girar (clic para terminar)'
          : 'Inclinar plano (MPR oblicuo)'}
      </TooltipContent>
    </Tooltip>
  );
}
