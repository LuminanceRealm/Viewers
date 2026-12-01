import React from 'react';
import { cache, getEnabledElementByViewportId } from '@cornerstonejs/core';
import { slabOverlayText } from '../utils/slabProjection';
import { obliqueOverlayText } from '../utils/obliquePlane';
import { volumeEditOverlayText } from '../utils/volumeEdit';

export default {
  'viewportOverlay.topLeft': [
    {
      id: 'PatientId',
      inheritsFrom: 'ohif.overlayItem',
      label: 'ID: ',
      title: 'Patient ID',
      color: '#cbcdd3',
      condition: ({ referenceInstance }) => !!referenceInstance?.PatientID,
      contentF: ({ referenceInstance }) => referenceInstance.PatientID,
    },
    {
      id: 'PatientName',
      inheritsFrom: 'ohif.overlayItem',
      label: '',
      title: 'Patient',
      color: '#52AFE3',
      condition: ({ referenceInstance }) => !!referenceInstance?.PatientName,
      contentF: ({ referenceInstance }) => referenceInstance.PatientName,
    },
    {
      id: 'PatientSexAndAge',
      inheritsFrom: 'ohif.overlayItem',
      label: '',
      title: 'Sex/Age/DOB',
      color: '#cbcdd3',
      condition: ({ referenceInstance }) =>
        !!(referenceInstance?.PatientSex && referenceInstance?.PatientAge),
      contentF: ({ referenceInstance, formatters: { formatDate } }) => {
        let text = `${referenceInstance.PatientSex} ${referenceInstance.PatientAge}`;
        const dob = referenceInstance.PatientBirthDate;
        if (dob) {
          const d = formatDate(dob);
          if (d && d.toLowerCase() !== 'invalid date') {
            text += ` (${d})`;
          }
        }
        return text;
      },
    },
    {
      id: 'InstitutionName',
      inheritsFrom: 'ohif.overlayItem',
      label: '',
      title: 'Institution',
      color: '#cbcdd3',
      condition: ({ referenceInstance }) => !!referenceInstance?.InstitutionName,
      contentF: ({ referenceInstance }) => referenceInstance.InstitutionName,
    },
  ],

  'viewportOverlay.topRight': [
    {
      id: 'StudyDate',
      inheritsFrom: 'ohif.overlayItem',
      label: '',
      title: 'Date/Time',
      color: '#98a6ad',
      condition: ({ referenceInstance }) =>
        !!(referenceInstance?.StudyDate && referenceInstance?.StudyTime),
      contentF: ({ referenceInstance, formatters: { formatDate, formatTime } }) =>
        `${formatDate(referenceInstance.StudyDate)} ${formatTime(referenceInstance.StudyTime)}`,
    },
    {
      id: 'StudyDescription',
      inheritsFrom: 'ohif.overlayItem',
      label: 'ST: ',
      title: 'Study',
      color: '#98a6ad',
      condition: ({ referenceInstance }) => !!referenceInstance?.StudyDescription,
      contentF: ({ referenceInstance }) => referenceInstance.StudyDescription,
    },
    {
      id: 'SeriesDescription',
      inheritsFrom: 'ohif.overlayItem',
      label: 'SE: ',
      title: 'Series',
      color: '#98a6ad',
      condition: ({ referenceInstance }) => !!referenceInstance?.SeriesDescription,
      contentF: ({ referenceInstance }) => referenceInstance.SeriesDescription,
    },
    {
      id: 'SequenceName',
      inheritsFrom: 'ohif.overlayItem',
      label: 'SQ: ',
      title: 'Sequence',
      color: '#98a6ad',
      condition: ({ referenceInstance }) => !!referenceInstance?.SequenceName,
      contentF: ({ referenceInstance }) => referenceInstance.SequenceName,
    },
    {
      id: 'OperatorsName',
      inheritsFrom: 'ohif.overlayItem',
      label: 'OP: ',
      title: 'Operator',
      color: '#98a6ad',
      condition: ({ referenceInstance }) => !!referenceInstance?.OperatorsName,
      contentF: ({ referenceInstance }) => referenceInstance.OperatorsName,
    },
  ],

  'viewportOverlay.bottomLeft': [
    {
      // A series with more slices than the GPU's 3D texture depth cannot be
      // uploaded whole, so the volume is rebuilt from a contiguous sub-range at
      // native resolution. Spacing is untouched and measurements stay exact,
      // but anatomy outside the range is simply absent — the reader has to know
      // that for as long as they are looking at it, not just when it opened.
      //
      // It lives in the overlay stack rather than floating over the image so it
      // flows with the other items instead of colliding with them, and is
      // coloured as a caution to stand apart from the surrounding metadata.
      id: 'VolumeSubRange',
      inheritsFrom: 'ohif.overlayItem',
      label: '',
      title: 'Reconstrucción parcial',
      color: '#f0a020',
      condition: ({ displaySet }) => !!displaySet?.volumeSubRange,
      contentF: ({ displaySet }) => {
        const { start, end, total } = displaySet.volumeSubRange;

        // A div rather than the usual span: the overlay truncates spans to a
        // single line (CustomizableViewportOverlay.css), which in a 1x3 MPR
        // layout cuts the text off before the slice numbers — the only part
        // that carries information. Wrapping keeps them visible.
        return (
          <div
            className="whitespace-normal"
            style={{ color: '#f0a020' }}
            title={
              `Esta computadora no puede reconstruir los ${total} cortes de la serie. ` +
              `Se reconstruyeron los cortes ${start + 1} al ${end} a resolución completa, ` +
              `con espaciado nativo, por lo que las mediciones son exactas. El resto del ` +
              `estudio no está incluido en esta reconstrucción.`
            }
          >
            Parcial: cortes {start + 1}–{end} de {total}
          </div>
        );
      },
    },
    {
      id: 'WindowLevel',
      inheritsFrom: 'ohif.overlayItem.windowLevel',
      label: '',
      color: '#98a6ad',
    },
    {
      id: 'ZoomLevel',
      inheritsFrom: 'ohif.overlayItem.zoomLevel',
      label: '',
      color: '#98a6ad',
      condition: props =>
        props.toolGroupService.getActiveToolForViewport(props.viewportId) === 'Zoom',
    },
    {
      id: 'SeqParams',
      inheritsFrom: 'ohif.overlayItem',
      label: '',
      title: 'Seq Params',
      color: '#98a6ad',
      condition: ({ referenceInstance }) =>
        !!(
          referenceInstance?.PixelBandwidth ||
          referenceInstance?.ReceiveCoilName ||
          referenceInstance?.TransmitCoilName ||
          referenceInstance?.AcquisitionDuration ||
          referenceInstance?.SAR
        ),
      contentF: ({ referenceInstance }) => {
        const parts = [];
        if (referenceInstance.PixelBandwidth) {
          parts.push(`BW:${referenceInstance.PixelBandwidth}`);
        }
        if (referenceInstance.ReceiveCoilName) {
          parts.push(referenceInstance.ReceiveCoilName);
        }
        if (referenceInstance.TransmitCoilName) {
          parts.push(`Tx:${referenceInstance.TransmitCoilName}`);
        }
        if (referenceInstance.AcquisitionDuration) {
          parts.push(`Dur:${referenceInstance.AcquisitionDuration}`);
        }
        if (referenceInstance.SAR) {
          parts.push(`SAR:${referenceInstance.SAR}`);
        }
        return parts.join(' ');
      },
    },
    {
      id: 'PatientOrientation',
      inheritsFrom: 'ohif.overlayItem',
      label: 'ORI: ',
      title: 'Orientation',
      color: '#98a6ad',
      condition: ({ referenceInstance }) => Array.isArray(referenceInstance?.PatientOrientation),
      contentF: ({ referenceInstance }) => referenceInstance.PatientOrientation.join('>'),
    },
    {
      id: 'Pos',
      inheritsFrom: 'ohif.overlayItem',
      label: 'POS: ',
      title: 'Position',
      color: '#98a6ad',
      condition: ({ referenceInstance }) =>
        Array.isArray(referenceInstance?.ImagePositionPatient) &&
        referenceInstance.ImagePositionPatient.length > 0,
      contentF: ({ referenceInstance }) =>
        referenceInstance.ImagePositionPatient.map(v =>
          typeof v === 'number' ? v.toFixed(2) : v
        ).join(', '),
    },
    {
      id: 'Lat',
      inheritsFrom: 'ohif.overlayItem',
      label: 'LAT: ',
      title: 'Laterality',
      color: '#98a6ad',
      condition: ({ referenceInstance }) => !!referenceInstance?.ImageLaterality,
      contentF: ({ referenceInstance }) =>
        referenceInstance.ImageLaterality.toUpperCase() === 'L'
          ? '←'
          : referenceInstance.ImageLaterality.toUpperCase() === 'R'
            ? '→'
            : referenceInstance.ImageLaterality,
    },
    {
      id: 'Device',
      inheritsFrom: 'ohif.overlayItem',
      label: 'DEV: ',
      title: 'Device',
      color: '#98a6ad',
      condition: ({ referenceInstance }) => !!referenceInstance?.ManufacturerModelName,
      contentF: ({ referenceInstance }) => referenceInstance.ManufacturerModelName,
    },
  ],

  'viewportOverlay.bottomRight': [
    {
      // NUBIX: la imagen se mostró con el patrón de rejilla filtrado (ver gridSuppression.ts).
      id: 'GridSuppression',
      inheritsFrom: 'ohif.overlayItem',
      label: '',
      title: 'Se filtró el patrón de la rejilla antidifusora grabado en la imagen',
      color: '#98a6ad',
      condition: ({ viewportId }) => {
        const viewport = getEnabledElementByViewportId(viewportId)?.viewport;
        const imageId = viewport?.getCurrentImageId?.();
        return !!(imageId && cache.getImage(imageId)?.nubixGridSuppression);
      },
      contentF: () => 'Rejilla suprimida',
    },
    {
      // NUBIX: el 3D sin mesa o recortado lo dice; el MPR no cambia.
      id: 'VolumeEdit',
      inheritsFrom: 'ohif.overlayItem',
      label: '',
      title: 'El render 3D muestra una copia editada del volumen; el MPR no cambia',
      color: '#fbbf24',
      condition: ({ viewportId }) =>
        !!volumeEditOverlayText(getEnabledElementByViewportId(viewportId)?.viewport),
      contentF: ({ viewportId }) =>
        volumeEditOverlayText(getEnabledElementByViewportId(viewportId)?.viewport),
    },
    {
      // NUBIX: un plano inclinado nunca debe leerse como uno de adquisición.
      // Sale aunque el modo de giro esté apagado, y también en el MPR si se giró la mira.
      id: 'ObliquePlane',
      inheritsFrom: 'ohif.overlayItem',
      label: '',
      title: 'Plano oblicuo: grados respecto al plano de adquisición más cercano',
      color: '#fbbf24',
      condition: ({ viewportId }) =>
        !!obliqueOverlayText(getEnabledElementByViewportId(viewportId)?.viewport),
      contentF: ({ viewportId }) =>
        obliqueOverlayText(getEnabledElementByViewportId(viewportId)?.viewport),
    },
    {
      // NUBIX: una proyección de grosor no es un corte; la etiqueta lo deja claro.
      id: 'SlabProjection',
      inheritsFrom: 'ohif.overlayItem',
      label: '',
      title: 'Proyección de grosor',
      color: '#fbbf24',
      // La condición sólo recibe viewportId (no los servicios): se pide el viewport a cornerstone.
      condition: ({ viewportId }) =>
        !!slabOverlayText(getEnabledElementByViewportId(viewportId)?.viewport),
      contentF: ({ viewportId }) =>
        slabOverlayText(getEnabledElementByViewportId(viewportId)?.viewport),
    },
    {
      id: 'InstanceNumber',
      inheritsFrom: 'ohif.overlayItem.instanceNumber',
      label: 'IN: ',
      color: '#98a6ad',
    },
    {
      id: 'SliceThickness',
      inheritsFrom: 'ohif.overlayItem',
      label: 'TH: ',
      title: 'Thickness',
      color: '#98a6ad',
      condition: ({ referenceInstance }) => !!referenceInstance?.SliceThickness,
      contentF: ({ referenceInstance }) => `${referenceInstance.SliceThickness}mm`,
    },
    {
      id: 'Calc',
      inheritsFrom: 'ohif.overlayItem',
      label: '',
      title: 'Calculated',
      color: '#98a6ad',
      condition: ({ referenceInstance }) =>
        (!!referenceInstance?.PixelSpacing &&
          referenceInstance?.Columns &&
          referenceInstance?.Rows) ||
        !!referenceInstance?.NumberOfFrames ||
        !!referenceInstance?.SpacingBetweenSlices ||
        !!referenceInstance?.ReconstructionDiameter,
      contentF: ({ referenceInstance }) => {
        const parts = [];
        const ps = referenceInstance.PixelSpacing;
        const {
          Columns: cols,
          Rows: rows,
          NumberOfFrames: frames,
          SpacingBetweenSlices: sbs,
          ReconstructionDiameter: rd,
        } = referenceInstance;
        if (ps && cols && rows) {
          const fovX = (ps[0] * cols).toFixed(1);
          const fovY = (ps[1] * rows).toFixed(1);
          parts.push(`FoV:${fovX}×${fovY}mm`);
        }
        if (sbs) {
          parts.push(`Gap:${sbs}mm`);
        }
        if (rd) {
          parts.push(`RD:${rd}mm`);
        }
        if (frames) {
          parts.push(`Frames:${frames}`);
        }
        return parts.join(' ');
      },
    },
    {
      id: 'Exp',
      inheritsFrom: 'ohif.overlayItem',
      label: '',
      title: 'Exposure',
      color: '#98a6ad',
      condition: ({ referenceInstance }) =>
        !!(
          referenceInstance?.KVP ||
          referenceInstance?.XRayTubeCurrent ||
          referenceInstance?.Exposure
        ),
      contentF: ({ referenceInstance }) => {
        const parts = [];
        if (referenceInstance.KVP) {
          parts.push(`${referenceInstance.KVP}kV`);
        }
        if (referenceInstance.XRayTubeCurrent) {
          parts.push(`${referenceInstance.XRayTubeCurrent}mA`);
        }
        if (referenceInstance.Exposure) {
          parts.push(`${referenceInstance.Exposure}mAs`);
        }
        return parts.join(' ');
      },
    },
    {
      id: 'MRI',
      inheritsFrom: 'ohif.overlayItem',
      label: '',
      title: 'MRI',
      color: '#98a6ad',
      condition: ({ referenceInstance }) =>
        !!(
          referenceInstance?.RepetitionTime ||
          referenceInstance?.EchoTime ||
          referenceInstance?.InversionTime
        ),
      contentF: ({ referenceInstance }) => {
        const parts = [];
        if (referenceInstance.RepetitionTime) {
          parts.push(`TR:${referenceInstance.RepetitionTime}ms`);
        }
        if (referenceInstance.EchoTime) {
          parts.push(`TE:${referenceInstance.EchoTime}ms`);
        }
        if (referenceInstance.InversionTime) {
          parts.push(`TI:${referenceInstance.InversionTime}ms`);
        }
        return parts.join(' ');
      },
    },
  ],
};
