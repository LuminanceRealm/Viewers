import { detectTable, isTableShaped } from './tableDetection';
import {
  applyHomography,
  homographyFrom4,
  markInsideStroke,
  rasterizePolygon,
} from './scissorGeometry';

const AXIAL = [1, 0, 0, 0, 1, 0, 0, 0, 1];

/**
 * Fantoma: cuerpo elíptico, mesa plana debajo (Y posterior en LPS) separada
 * por un colchón poco denso, y un brazo suelto al costado.
 */
function phantom({ touching = false, withArm = true } = {}) {
  const nx = 120;
  const ny = 120;
  const nz = 20;
  const spacing = [2, 2, 3];
  const data = new Int16Array(nx * ny * nz).fill(-1000);
  const at = (i, j, k) => i + j * nx + k * nx * ny;
  for (let k = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const x = (i - 60) * 2;
        const y = (j - 55) * 2;
        if ((x / 70) ** 2 + (y / 50) ** 2 < 1) {
          data[at(i, j, k)] = 40; // cuerpo
        }
        // Colchón (−700 HU) y mesa de 200 mm × 8 mm debajo del cuerpo.
        if (Math.abs(x) < 100 && y >= 50 && y < 56) {
          data[at(i, j, k)] = touching ? 40 : -700;
        }
        if (Math.abs(x) < 100 && y >= 56 && y < 64) {
          data[at(i, j, k)] = 300;
        }
        // Brazo: cilindro de 30 mm, suelto, a la derecha del cuerpo.
        if (withArm && (x - 95) ** 2 + (y + 10) ** 2 < 15 ** 2) {
          data[at(i, j, k)] = 40;
        }
      }
    }
  }
  return { data, geometry: { dimensions: [nx, ny, nz], spacing, direction: AXIAL }, at };
}

describe('detectTable', () => {
  it('quita la mesa separada y conserva cuerpo y brazo', () => {
    const { data, geometry, at } = phantom();
    const result = detectTable(data, geometry);
    expect(result.pieces).toBe(1);
    expect(result.mask[at(60, 85, 10)]).toBe(1); // mesa (y = 60 mm)
    expect(result.mask[at(60, 55, 10)]).toBe(0); // centro del cuerpo
    expect(result.mask[at(60, 79, 10)]).toBe(0); // borde posterior del cuerpo
    expect(result.mask[at(107, 50, 10)]).toBe(0); // brazo
    // Nada del cuerpo ni del brazo se marca.
    for (let v = 0; v < data.length; v++) {
      if (result.mask[v]) {
        expect(data[v]).toBe(300);
      }
    }
  });

  it('si la mesa toca el cuerpo no quita nada', () => {
    const { data, geometry } = phantom({ touching: true });
    const result = detectTable(data, geometry);
    expect(result.mask).toBeNull();
    expect(result.reason).toBe('not-found');
  });

  it('no actúa si los valores no son HU de TC', () => {
    const { data, geometry } = phantom();
    const shifted = Int16Array.from(data, v => v + 1024);
    expect(detectTable(shifted, geometry).reason).toBe('not-ct');
  });

  it('sólo lo ancho y plano tiene forma de mesa', () => {
    expect(isTableShaped(400, 20)).toBe(true);
    expect(isTableShaped(400, 150)).toBe(false); // demasiado gruesa
    expect(isTableShaped(100, 10)).toBe(false); // demasiado angosta: una mano
    expect(isTableShaped(30, 30)).toBe(false); // un brazo
  });
});

describe('rasterizePolygon', () => {
  it('rellena un cuadrado', () => {
    const r = rasterizePolygon(
      [
        [2, 2],
        [6, 2],
        [6, 6],
        [2, 6],
      ],
      10,
      10
    );
    const inside = r.reduce((a, b) => a + b, 0);
    expect(inside).toBe(16);
    expect(r[3 + 3 * 10]).toBe(1);
    expect(r[7 + 7 * 10]).toBe(0);
  });

  it('respeta la regla par-impar en un trazo que se cruza', () => {
    const r = rasterizePolygon(
      [
        [0, 0],
        [10, 10],
        [10, 0],
        [0, 10],
      ],
      10,
      10
    );
    // Moño: los triángulos de izquierda y derecha están dentro; arriba, fuera.
    expect(r[1 + 5 * 10]).toBe(1);
    expect(r[8 + 5 * 10]).toBe(1);
    expect(r[5 + 1 * 10]).toBe(0);
  });
});

describe('homografía', () => {
  it('reproduce las cuatro esquinas y una perspectiva', () => {
    const src = [
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
    ];
    const dst = [
      [100, 100],
      [200, 110],
      [190, 220],
      [95, 200],
    ];
    const h = homographyFrom4(src, dst);
    src.forEach((p, n) => {
      const [u, v] = applyHomography(h, p[0], p[1]);
      expect(u).toBeCloseTo(dst[n][0], 6);
      expect(v).toBeCloseTo(dst[n][1], 6);
    });
  });

  it('rechaza esquinas degeneradas', () => {
    const p = [
      [0, 0],
      [1, 0],
      [2, 0],
      [3, 0],
    ];
    expect(homographyFrom4(p, p)).toBeNull();
  });
});

describe('markInsideStroke', () => {
  it('con la vista de frente recorre planos coronales (eje j), no axiales', () => {
    // Volumen 20 × 10 × 30 visto desde delante: en pantalla, i a la derecha
    // (10 px) y k hacia arriba (10 px); j es la profundidad.
    const dims = [20, 10, 30];
    const corners = () => [
      [0, 290],
      [190, 290],
      [190, 0],
      [0, 0],
    ];
    const raster = rasterizePolygon(
      [
        [0, 0],
        [95, 0],
        [95, 95],
        [0, 95],
      ],
      200,
      300
    );
    const mask = new Uint8Array(20 * 10 * 30);
    const marked = markInsideStroke(dims, 1, corners, raster, 200, 300, mask, 1);
    // 10 columnas en i × 10 filas arriba en k × toda la profundidad (10).
    expect(marked).toBe(10 * 10 * 10);
    const at = (i, j, k) => i + j * 20 + k * 200;
    expect(mask[at(3, 7, 25)]).toBe(1);
    expect(mask[at(3, 7, 5)]).toBe(0);
    expect(mask[at(15, 0, 25)]).toBe(0);
  });

  it('marca la columna de vóxeles bajo el trazo en todos los cortes', () => {
    const dims = [20, 20, 5];
    // Vista desde arriba, 10 px por vóxel, sin perspectiva.
    const corners = () => [
      [0, 0],
      [190, 0],
      [190, 190],
      [0, 190],
    ];
    const raster = rasterizePolygon(
      [
        [45, 45],
        [95, 45],
        [95, 95],
        [45, 95],
      ],
      200,
      200
    );
    const mask = new Uint8Array(20 * 20 * 5);
    const marked = markInsideStroke(dims, 2, corners, raster, 200, 200, mask, 3);
    expect(marked).toBe(5 * 5 * 5);
    expect(mask[7 + 7 * 20 + 2 * 400]).toBe(3);
    expect(mask[12 + 7 * 20]).toBe(0);
  });

  it('no pisa marcas anteriores ni lo que se pide saltar', () => {
    const dims = [4, 4, 1];
    const corners = () => [
      [0, 0],
      [30, 0],
      [30, 30],
      [0, 30],
    ];
    const raster = new Uint8Array(40 * 40).fill(1);
    const mask = new Uint8Array(16);
    mask[0] = 1;
    const marked = markInsideStroke(dims, 2, corners, raster, 40, 40, mask, 2, v => v === 5);
    expect(mask[0]).toBe(1);
    expect(mask[5]).toBe(0);
    expect(marked).toBe(14);
  });
});
