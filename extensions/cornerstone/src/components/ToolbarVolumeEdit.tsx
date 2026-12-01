import React, { useEffect, useState } from 'react';
import {
  Button,
  Icons,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  useViewportGrid,
} from '@ohif/ui-next';

import {
  canEditVolume,
  getEditSummary,
  VOLUME_EDIT_EVENT,
  VOLUME_SCISSOR_TOOL_NAME,
} from '../utils/volumeEdit';

/**
 * NUBIX: editar el render 3D de una TC: quitar la mesa (a petición, nunca
 * sola) y recortar con tijera. Sólo existe con un viewport 3D de TC activo.
 * Todo actúa sobre una copia del 3D; el MPR no cambia.
 */
export default function ToolbarVolumeEdit({ servicesManager, commandsManager }: withAppTypes) {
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
    element?.addEventListener(VOLUME_EDIT_EVENT, bump);
    return () => element?.removeEventListener(VOLUME_EDIT_EVENT, bump);
  }, [viewport]);

  if (!viewport || !canEditVolume(viewport)) {
    return null;
  }

  const { table, cuts } = getEditSummary(viewport);
  const toolGroup = toolGroupService.getToolGroupForViewport(activeViewportId);
  const scissorOn = toolGroup?.getActivePrimaryMouseButtonTool() === VOLUME_SCISSOR_TOOL_NAME;
  const edited = table || cuts > 0;

  const run = async (command: string) => {
    setBusy(true);
    try {
      await commandsManager.run(command, { viewportId: activeViewportId });
    } finally {
      setBusy(false);
      setRevision(r => r + 1);
    }
  };

  const item = (
    label: string,
    onClick: () => void,
    options: { disabled?: boolean; active?: boolean; hint?: string } = {}
  ) => (
    <button
      type="button"
      disabled={busy || options.disabled}
      onClick={onClick}
      className={`flex w-full flex-col items-start rounded px-3 py-2 text-left text-sm disabled:opacity-40 ${
        options.active ? 'bg-highlight/20 text-highlight' : 'text-foreground hover:bg-primary/20'
      }`}
    >
      <span>{label}</span>
      {options.hint && <span className="text-muted-foreground text-xs">{options.hint}</span>}
    </button>
  );

  return (
    <Popover>
      <Tooltip>
        <TooltipTrigger asChild>
          <span data-cy="VolumeEdit">
            <PopoverTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Editar 3D: quitar mesa, tijera"
                className={`inline-flex h-10 w-10 items-center justify-center !rounded-lg ${
                  edited || scissorOn
                    ? 'bg-highlight text-background hover:!bg-highlight/80'
                    : 'text-foreground/80 hover:bg-background hover:text-highlight bg-transparent'
                } ${busy ? 'animate-pulse' : ''}`}
              >
                <Icons.ByName
                  name="tool-volume-scissor"
                  className="h-7 w-7"
                />
              </Button>
            </PopoverTrigger>
          </span>
        </TooltipTrigger>
        <TooltipContent side="bottom">Editar 3D: quitar mesa, tijera</TooltipContent>
      </Tooltip>
      <PopoverContent
        side="bottom"
        align="center"
        sideOffset={6}
        className="bg-secondary-dark w-64 border-none p-1"
      >
        <div className="text-aqua-pale px-3 pt-2 pb-1 text-xs">
          Editar 3D · sólo afecta al 3D, el MPR no cambia
        </div>
        {table
          ? item('Devolver la mesa', () => run('restoreVolumeTable'))
          : item('Quitar mesa', () => run('removeVolumeTable'), {
              hint: 'Oculta lo que no está unido al cuerpo y tiene forma de mesa',
            })}
        {item(scissorOn ? 'Tijera (activa)' : 'Tijera', () => run('toggleVolumeScissor'), {
          active: scissorOn,
          hint: scissorOn
            ? 'Trace un contorno; se quita lo que cae dentro, en toda la profundidad'
            : 'Recortar a mano lo que estorbe',
        })}
        {item('Deshacer último recorte', () => run('undoVolumeCut'), { disabled: !cuts })}
        {item('Restaurar volumen completo', () => run('restoreEditedVolume'), {
          disabled: !edited,
        })}
      </PopoverContent>
    </Popover>
  );
}
