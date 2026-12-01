import type { Button } from '@ohif/core/types';

import { EVENTS } from '@cornerstonejs/core';
import { ViewportGridService } from '@ohif/core';

const ReferenceLinesListeners = [
  {
    commandName: 'setSourceViewportForReferenceLinesTool',
    context: 'CORNERSTONE',
  },
];

export const setToolActiveToolbar = {
  commandName: 'setToolActiveToolbar',
  commandOptions: {
    toolGroupIds: ['default', 'mpr', 'SRToolGroup', 'volume3d'],
  },
};

const toolbarButtons: Button[] = [
  // sections
  {
    id: 'MeasurementTools',
    uiType: 'ohif.toolButtonList',
    props: {
      buttonSection: 'measurementSection',
      groupId: 'MeasurementTools',
    },
  },
  {
    id: 'MoreTools',
    uiType: 'ohif.toolButtonList',
    props: {
      buttonSection: 'moreToolsSection',
      groupId: 'MoreTools',
    },
  },
  // NUBIX: every way of getting an image out of the viewer lives in one split
  // button — quick click prints the screen, the dropdown holds the rest.
  {
    id: 'ExportTools',
    uiType: 'ohif.toolButtonList',
    props: {
      buttonSection: 'exportSection',
      groupId: 'ExportTools',
    },
  },
  // NUBIX: editar el 3D de una TC (quitar mesa, tijera). Sólo aparece con un
  // viewport 3D de TC activo.
  {
    id: 'VolumeEdit',
    uiType: 'nubix.volumeEdit',
    props: {},
  },
  // NUBIX: inclinar el plano (MPR oblicuo) sin salir del diseño. Componente
  // propio que sólo aparece si la serie activa se puede reconstruir.
  {
    id: 'ObliquePlane',
    uiType: 'nubix.obliquePlane',
    props: {},
  },
  // NUBIX: proyección de grosor (MIP/MinIP/promedio). Componente propio que sólo
  // aparece con un plano MPR activo; el panel trae el modo y el grosor.
  {
    id: 'SlabProjection',
    uiType: 'nubix.slabProjection',
    props: {},
  },
  // NUBIX: etapas de la lectura en espejo de mamografía (4 / CC / MLO). Sólo
  // aparece cuando el estudio abrió con ese protocolo.
  {
    id: 'MammoStages',
    uiType: 'nubix.mammoStages',
    props: {},
  },
  // tool defs
  // NUBIX: only registered in a button section when the viewer was opened
  // with ?token= (logged-in sessions) — see index.ts onModeEnter
  {
    id: 'FeaturedImage',
    uiType: 'ohif.toolButton',
    props: {
      icon: 'Pin',
      label: 'Imagen destacada',
      tooltip: 'Marcar/quitar imagen destacada',
      commands: 'toggleFeaturedImage',
      evaluate: 'evaluate.action',
    },
  },
  {
    id: 'Reset',
    uiType: 'ohif.toolButton',
    props: {
      icon: 'tool-reset',
      label: 'Restaurar',
      tooltip: 'Restaurar',
      commands: 'resetViewport',
      evaluate: 'evaluate.action',
    },
  },
  {
    id: 'rotate-right',
    uiType: 'ohif.toolButton',
    props: {
      icon: 'tool-rotate-right',
      label: 'Rotar',
      tooltip: 'Rotate +90',
      commands: 'rotateViewportCW',
      evaluate: [
        'evaluate.action',
        {
          name: 'evaluate.viewport.supported',
          unsupportedViewportTypes: ['video'],
        },
      ],
    },
  },
  {
    id: 'flipHorizontal',
    uiType: 'ohif.toolButton',
    props: {
      icon: 'tool-flip-horizontal',
      label: 'Voltear horizontalmente',
      tooltip: 'Flip Horizontally',
      commands: 'flipViewportHorizontal',
      evaluate: [
        'evaluate.viewportProperties.toggle',
        {
          name: 'evaluate.viewport.supported',
          unsupportedViewportTypes: ['video', 'volume3d'],
        },
      ],
    },
  },
  {
    id: 'ImageSliceSync',
    uiType: 'ohif.toolButton',
    props: {
      icon: 'link',
      label: 'Sincronización',
      tooltip: 'Enable position synchronization on stack viewports',
      commands: {
        commandName: 'toggleSynchronizer',
        commandOptions: {
          type: 'imageSlice',
        },
      },
      listeners: {
        [EVENTS.VIEWPORT_NEW_IMAGE_SET]: {
          commandName: 'toggleImageSliceSync',
          commandOptions: { toggledState: true },
        },
      },
      evaluate: [
        'evaluate.cornerstone.synchronizer',
        {
          name: 'evaluate.viewport.supported',
          unsupportedViewportTypes: ['video', 'volume3d'],
        },
      ],
    },
  },
  {
    id: 'ReferenceLines',
    uiType: 'ohif.toolButton',
    props: {
      icon: 'tool-referenceLines',
      label: 'Líneas de referencia',
      tooltip: 'Show Reference Lines',
      commands: 'toggleEnabledDisabledToolbar',
      listeners: {
        [ViewportGridService.EVENTS.ACTIVE_VIEWPORT_ID_CHANGED]: ReferenceLinesListeners,
        [ViewportGridService.EVENTS.VIEWPORTS_READY]: ReferenceLinesListeners,
      },
      evaluate: [
        'evaluate.cornerstoneTool.toggle',
        {
          name: 'evaluate.viewport.supported',
          unsupportedViewportTypes: ['video'],
        },
      ],
    },
  },
  {
    id: 'ImageOverlayViewer',
    uiType: 'ohif.toolButton',
    props: {
      icon: 'toggle-dicom-overlay',
      label: 'Superposición',
      tooltip: 'Toggle Image Overlay',
      commands: 'toggleEnabledDisabledToolbar',
      evaluate: [
        'evaluate.cornerstoneTool.toggle',
        {
          name: 'evaluate.viewport.supported',
          unsupportedViewportTypes: ['video'],
        },
      ],
    },
  },
  {
    id: 'StackScroll',
    uiType: 'ohif.toolButton',
    props: {
      icon: 'tool-stack-scroll',
      label: 'Recorrer',
      tooltip: 'Recorrer',
      commands: setToolActiveToolbar,
      evaluate: 'evaluate.cornerstoneTool',
    },
  },
  {
    id: 'invert',
    uiType: 'ohif.toolButton',
    props: {
      icon: 'tool-invert',
      label: 'Negativo',
      tooltip: 'Invert Colors',
      commands: 'invertViewport',
      evaluate: [
        'evaluate.viewportProperties.toggle',
        {
          name: 'evaluate.viewport.supported',
          unsupportedViewportTypes: ['video'],
        },
      ],
    },
  },
  {
    id: 'Probe',
    uiType: 'ohif.toolButton',
    props: {
      icon: 'tool-probe',
      label: 'Probar',
      tooltip: 'Probe',
      commands: setToolActiveToolbar,
      evaluate: 'evaluate.cornerstoneTool',
    },
  },
  {
    id: 'Cine',
    uiType: 'ohif.toolButton',
    props: {
      icon: 'tool-cine',
      label: 'Cine',
      tooltip: 'Cine',
      commands: 'toggleCine',
      evaluate: [
        'evaluate.cine',
        {
          name: 'evaluate.viewport.supported',
          unsupportedViewportTypes: ['volume3d'],
        },
      ],
    },
  },
  {
    id: 'Angle',
    uiType: 'ohif.toolButton',
    props: {
      icon: 'tool-angle',
      label: 'Ángulo',
      tooltip: 'Angle',
      commands: setToolActiveToolbar,
      evaluate: 'evaluate.cornerstoneTool',
    },
  },
  {
    id: 'CardiothoracicIndex',
    uiType: 'ohif.toolButton',
    props: {
      icon: 'tool-cardiothoracic-index',
      label: 'Índice cardiotorácico',
      tooltip: 'Índice cardiotorácico (ICT)',
      commands: setToolActiveToolbar,
      evaluate: [
        'evaluate.cornerstoneTool',
        {
          name: 'evaluate.viewport.supported',
          unsupportedViewportTypes: ['video'],
        },
      ],
    },
  },
  {
    id: 'AcetabularIndex',
    uiType: 'ohif.toolButton',
    props: {
      icon: 'tool-acetabular-index',
      label: 'Coxometría',
      tooltip: 'Coxometría: índice acetabular bilateral (Hilgenreiner y Perkins)',
      commands: setToolActiveToolbar,
      evaluate: [
        'evaluate.cornerstoneTool',
        {
          name: 'evaluate.viewport.supported',
          unsupportedViewportTypes: ['video'],
        },
      ],
    },
  },
  {
    id: 'MechanicalAxis',
    uiType: 'ohif.toolButton',
    props: {
      icon: 'tool-mechanical-axis',
      label: 'Gonometría',
      tooltip: 'Gonometría: eje mecánico femorotibial (HKA)',
      commands: setToolActiveToolbar,
      evaluate: [
        'evaluate.cornerstoneTool',
        {
          name: 'evaluate.viewport.supported',
          unsupportedViewportTypes: ['video'],
        },
      ],
    },
  },
  {
    // NUBIX: el id coincide con el nombre de la herramienta de clic de la
    // extensión calcium-score; el segundo comando prepara la serie y abre el panel.
    id: 'CalciumScore',
    uiType: 'ohif.toolButton',
    props: {
      icon: 'tool-calcium-score',
      label: 'Score de calcio · beta',
      tooltip: 'Score de calcio coronario (Agatston)',
      commands: [
        {
          commandName: 'setToolActiveToolbar',
          commandOptions: { toolGroupIds: ['default'] },
        },
        { commandName: 'calciumScoreActivate' },
      ],
      evaluate: [
        'evaluate.cornerstoneTool',
        {
          name: 'evaluate.modality.supported',
          supportedModalities: ['CT'],
          disabledText: 'Sólo disponible en tomografía',
        },
      ],
    },
  },
  {
    // NUBIX: reformateo curvo de coronarias (extensión coronary-cpr).
    id: 'CoronaryCPR',
    uiType: 'ohif.toolButton',
    props: {
      icon: 'tool-coronary-cpr',
      label: 'CPR coronario · beta',
      tooltip: 'Reformateo curvo de coronarias',
      commands: [
        {
          commandName: 'setToolActiveToolbar',
          commandOptions: { toolGroupIds: ['default', 'mpr'] },
        },
        { commandName: 'coronaryCprActivate' },
      ],
      evaluate: [
        'evaluate.cornerstoneTool',
        {
          name: 'evaluate.modality.supported',
          supportedModalities: ['CT'],
          disabledText: 'Sólo disponible en tomografía',
        },
      ],
    },
  },
  {
    // NUBIX: panorámica dental y cortes transversales sobre CBCT (extensión dental).
    // El id coincide con el nombre de la herramienta que traza el arco.
    id: 'DentalArch',
    uiType: 'ohif.toolButton',
    props: {
      icon: 'tool-dental',
      label: 'Dental · beta',
      tooltip: 'Panorámica dental, cortes transversales y canal mandibular (CBCT)',
      commands: [
        {
          commandName: 'setToolActiveToolbar',
          commandOptions: { toolGroupIds: ['default', 'mpr'] },
        },
        { commandName: 'dentalActivate' },
      ],
      evaluate: [
        'evaluate.cornerstoneTool',
        {
          name: 'evaluate.modality.supported',
          supportedModalities: ['CT'],
          disabledText: 'Sólo disponible en tomografía',
        },
      ],
    },
  },
  {
    // NUBIX: curvas cinéticas de resonancia dinámica (extensión breast-kinetics).
    id: 'BreastKinetics',
    uiType: 'ohif.toolButton',
    props: {
      icon: 'tool-breast-kinetics',
      label: 'Curvas cinéticas · beta',
      tooltip: 'Curvas cinéticas tiempo-intensidad (resonancia dinámica)',
      commands: [
        {
          commandName: 'setToolActiveToolbar',
          commandOptions: { toolGroupIds: ['default'] },
        },
        { commandName: 'breastKineticsActivate' },
      ],
      evaluate: [
        'evaluate.cornerstoneTool',
        {
          name: 'evaluate.modality.supported',
          supportedModalities: ['MR', 'CT'],
          disabledText: 'Sólo disponible en resonancia',
        },
      ],
    },
  },
  {
    id: 'VertebralLabel',
    uiType: 'ohif.toolButton',
    props: {
      icon: 'tool-vertebral-count',
      label: 'Conteo vertebral',
      tooltip: 'Conteo vertebral',
      commands: setToolActiveToolbar,
      evaluate: [
        'evaluate.cornerstoneTool',
        {
          name: 'evaluate.viewport.supported',
          unsupportedViewportTypes: ['video'],
        },
      ],
    },
  },
  {
    id: 'CobbAngle',
    uiType: 'ohif.toolButton',
    props: {
      icon: 'icon-tool-cobb-angle',
      label: 'Ángulo de Cobb',
      tooltip: 'Cobb Angle',
      commands: setToolActiveToolbar,
      evaluate: 'evaluate.cornerstoneTool',
    },
  },
  {
    id: 'Magnify',
    uiType: 'ohif.toolButton',
    props: {
      icon: 'tool-magnify',
      label: 'Zoom-in',
      tooltip: 'Zoom-in',
      commands: setToolActiveToolbar,
      evaluate: [
        'evaluate.cornerstoneTool',
        {
          name: 'evaluate.viewport.supported',
          unsupportedViewportTypes: ['video'],
        },
      ],
    },
  },
  {
    id: 'CalibrationLine',
    uiType: 'ohif.toolButton',
    props: {
      icon: 'tool-calibration',
      label: 'Calibración',
      tooltip: 'Calibration Line',
      commands: setToolActiveToolbar,
      evaluate: [
        'evaluate.cornerstoneTool',
        {
          name: 'evaluate.viewport.supported',
          unsupportedViewportTypes: ['video'],
        },
      ],
    },
  },
  {
    id: 'TagBrowser',
    uiType: 'ohif.toolButton',
    props: {
      icon: 'dicom-tag-browser',
      label: 'Navegador de etiquetas DICOM',
      tooltip: 'Dicom Tag Browser',
      commands: 'openDICOMTagViewer',
    },
  },
  {
    id: 'AdvancedMagnify',
    uiType: 'ohif.toolButton',
    props: {
      icon: 'icon-tool-loupe',
      label: 'Lupa de magnificación',
      tooltip: 'Magnify Probe',
      commands: 'toggleActiveDisabledToolbar',
      evaluate: [
        'evaluate.cornerstoneTool.toggle.ifStrictlyDisabled',
        {
          name: 'evaluate.viewport.supported',
          unsupportedViewportTypes: ['video'],
        },
      ],
    },
  },
  {
    id: 'UltrasoundDirectionalTool',
    uiType: 'ohif.toolButton',
    props: {
      icon: 'icon-tool-ultrasound-bidirectional',
      label: 'Ultrasonido direccional',
      tooltip: 'Ultrasound Directional',
      commands: setToolActiveToolbar,
      evaluate: [
        'evaluate.cornerstoneTool',
        {
          name: 'evaluate.modality.supported',
          supportedModalities: ['US'],
        },
      ],
    },
  },
  {
    id: 'WindowLevelRegion',
    uiType: 'ohif.toolButton',
    props: {
      icon: 'icon-tool-window-region',
      label: 'Ventana / Nivel de región',
      tooltip: 'Window Level Region',
      commands: setToolActiveToolbar,
      evaluate: [
        'evaluate.cornerstoneTool',
        {
          name: 'evaluate.viewport.supported',
          unsupportedViewportTypes: ['video'],
        },
      ],
    },
  },
  {
    id: 'Length',
    uiType: 'ohif.toolButton',
    props: {
      icon: 'tool-length',
      label: 'Longitud',
      tooltip: 'Longitud',
      commands: setToolActiveToolbar,
      evaluate: 'evaluate.cornerstoneTool',
    },
  },
  {
    id: 'Bidirectional',
    uiType: 'ohif.toolButton',
    props: {
      icon: 'tool-bidirectional',
      label: 'Bidireccional',
      tooltip: 'Bidirectional Tool',
      commands: setToolActiveToolbar,
      evaluate: 'evaluate.cornerstoneTool',
    },
  },
  {
    id: 'ArrowAnnotate',
    uiType: 'ohif.toolButton',
    props: {
      icon: 'tool-annotate',
      label: 'Anotación',
      tooltip: 'Arrow Annotate',
      commands: setToolActiveToolbar,
      evaluate: 'evaluate.cornerstoneTool',
    },
  },
  {
    id: 'EllipticalROI',
    uiType: 'ohif.toolButton',
    props: {
      icon: 'tool-ellipse',
      label: 'Elipse',
      tooltip: 'Ellipse ROI',
      commands: setToolActiveToolbar,
      evaluate: 'evaluate.cornerstoneTool',
    },
  },
  {
    id: 'RectangleROI',
    uiType: 'ohif.toolButton',
    props: {
      icon: 'tool-rectangle',
      label: 'Rectángulo',
      tooltip: 'Rectangle ROI',
      commands: setToolActiveToolbar,
      evaluate: 'evaluate.cornerstoneTool',
    },
  },
  {
    id: 'CircleROI',
    uiType: 'ohif.toolButton',
    props: {
      icon: 'tool-circle',
      label: 'Círculo',
      tooltip: 'Circle Tool',
      commands: setToolActiveToolbar,
      evaluate: 'evaluate.cornerstoneTool',
    },
  },
  {
    id: 'PlanarFreehandROI',
    uiType: 'ohif.toolButton',
    props: {
      icon: 'icon-tool-freehand-roi',
      label: 'Freehand ROI',
      tooltip: 'Freehand ROI',
      commands: setToolActiveToolbar,
      evaluate: 'evaluate.cornerstoneTool',
    },
  },
  {
    id: 'SplineROI',
    uiType: 'ohif.toolButton',
    props: {
      icon: 'icon-tool-spline-roi',
      label: 'ROI de spline',
      tooltip: 'Spline ROI',
      commands: setToolActiveToolbar,
      evaluate: 'evaluate.cornerstoneTool',
    },
  },
  {
    id: 'LivewireContour',
    uiType: 'ohif.toolButton',
    props: {
      icon: 'icon-tool-livewire',
      label: 'Herramienta de livewire',
      tooltip: 'Livewire tool',
      commands: setToolActiveToolbar,
      evaluate: 'evaluate.cornerstoneTool',
    },
  },
  // Window Level
  {
    id: 'WindowLevel',
    uiType: 'ohif.toolButton',
    props: {
      icon: 'tool-window-level',
      label: 'Ventana / Nivel',
      commands: setToolActiveToolbar,
      evaluate: [
        'evaluate.cornerstoneTool',
        {
          name: 'evaluate.viewport.supported',
          unsupportedViewportTypes: ['wholeSlide'],
        },
      ],
    },
  },
  {
    id: 'Pan',
    uiType: 'ohif.toolButton',
    props: {
      type: 'tool',
      icon: 'tool-move',
      label: 'Mover',
      commands: setToolActiveToolbar,
      evaluate: 'evaluate.cornerstoneTool',
    },
  },
  {
    id: 'Zoom',
    uiType: 'ohif.toolButton',
    props: {
      type: 'tool',
      icon: 'tool-zoom',
      label: 'Zoom',
      commands: setToolActiveToolbar,
      evaluate: 'evaluate.cornerstoneTool',
    },
  },
  {
    id: 'TrackballRotate',
    uiType: 'ohif.toolButton',
    props: {
      type: 'tool',
      icon: 'tool-3d-rotate',
      label: 'Rotar 3D',
      commands: setToolActiveToolbar,
      evaluate: {
        name: 'evaluate.cornerstoneTool',
        disabledText: 'Select a 3D viewport to enable this tool',
      },
    },
  },
  {
    id: 'Capture',
    uiType: 'ohif.toolButton',
    props: {
      icon: 'tool-capture',
      label: 'Descargar imagen',
      commands: 'showDownloadViewportModal',
      evaluate: [
        'evaluate.action',
        {
          name: 'evaluate.viewport.supported',
          unsupportedViewportTypes: ['video', 'wholeSlide'],
        },
      ],
    },
  },
  {
    id: 'Print',
    uiType: 'ohif.toolButton',
    props: {
      icon: 'tool-print',
      label: 'Imprimir pantalla',
      tooltip: 'Imprimir en hoja lo que ves en pantalla',
      commands: 'printVisibleViewports',
      evaluate: [
        'evaluate.action',
        {
          name: 'evaluate.viewport.supported',
          unsupportedViewportTypes: ['video', 'wholeSlide'],
        },
      ],
    },
  },
  {
    id: 'PrintSeries',
    uiType: 'ohif.toolButton',
    props: {
      icon: 'tool-print-series',
      label: 'Imprimir serie',
      tooltip: 'Imprimir en hoja la serie completa del viewport activo',
      commands: 'printActiveDisplaySet',
      evaluate: [
        'evaluate.action',
        {
          name: 'evaluate.viewport.supported',
          unsupportedViewportTypes: ['video', 'wholeSlide'],
        },
      ],
    },
  },
  {
    id: 'Layout',
    uiType: 'ohif.layoutSelector',
    props: {
      rows: 3,
      columns: 4,
      evaluate: 'evaluate.action',
    },
  },
  // NUBIX: la misma acción de "Inclinar plano" como entrada del menú Más
  // herramientas; en teléfono la barra no tiene sitio para el botón propio.
  {
    id: 'ObliquePlaneMenu',
    uiType: 'ohif.toolButton',
    props: {
      icon: 'tool-oblique-plane',
      label: 'Inclinar plano',
      tooltip: 'Inclinar plano (MPR oblicuo): arrastre para girar',
      commands: 'toggleObliquePlane',
      evaluate: {
        name: 'nubix.evaluate.obliquePlane',
        disabledText: 'La serie activa no se puede reconstruir',
      },
    },
  },
  {
    id: 'Crosshairs',
    uiType: 'ohif.toolButton',
    props: {
      type: 'tool',
      icon: 'tool-crosshair',
      label: 'Punto de mira',
      commands: {
        commandName: 'setToolActiveToolbar',
        commandOptions: {
          toolGroupIds: ['mpr'],
        },
      },
      evaluate: {
        name: 'evaluate.cornerstoneTool',
        disabledText: 'Select an MPR viewport to enable this tool',
      },
    },
  },
  {
    id: 'ShowViewportOverlay',
    uiType: 'ohif.toolButton',
    props: {
      icon: 'EyeVisible',
      label: 'Ocultar/Mostar datos',
      tooltip: 'Ocultar/Mostar datos',
      commands: 'toggleViewportOverlay',
    },
  },
  // {
  //   id: 'Undo',
  //   uiType: 'ohif.toolButton',
  //   props: {
  //     type: 'tool',
  //     icon: 'prev-arrow',
  //     label: 'Undo',
  //     commands: {
  //       commandName: 'undo',
  //     },
  //     evaluate: 'evaluate.action',
  //   },
  // },
  // {
  //   id: 'Redo',
  //   uiType: 'ohif.toolButton',
  //   props: {
  //     type: 'tool',
  //     icon: 'next-arrow',
  //     label: 'Redo',
  //     commands: {
  //       commandName: 'redo',
  //     },
  //     evaluate: 'evaluate.action',
  //   },
  // },
];

export default toolbarButtons;
