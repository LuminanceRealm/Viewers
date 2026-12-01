import {
  acquisitionAxes,
  dot,
  isOblique,
  obliquityDegrees,
  tiltCamera,
  DEGREES_PER_PIXEL,
} from './geometry';

const axial = acquisitionAxes([1, 0, 0, 0, 1, 0]);

const axialCamera = {
  viewPlaneNormal: [0, 0, 1],
  viewUp: [0, -1, 0],
  focalPoint: [10, 20, 30],
  position: [10, 20, 530],
};

describe('obliquityDegrees', () => {
  it('es 0 en el plano de adquisición y en sus reconstrucciones ortogonales', () => {
    expect(obliquityDegrees([0, 0, 1], axial)).toBeCloseTo(0);
    expect(obliquityDegrees([0, 0, -1], axial)).toBeCloseTo(0);
    expect(obliquityDegrees([1, 0, 0], axial)).toBeCloseTo(0);
    expect(obliquityDegrees([0, 1, 0], axial)).toBeCloseTo(0);
  });

  it('mide el ángulo al eje más cercano', () => {
    const tilted = [0, Math.sin((12 * Math.PI) / 180), Math.cos((12 * Math.PI) / 180)];
    expect(obliquityDegrees(tilted, axial)).toBeCloseTo(12);
    // 45° es lo más oblicuo que puede estar respecto a dos ejes.
    expect(obliquityDegrees([1, 1, 0], axial)).toBeCloseTo(45);
  });

  it('usa la orientación de la serie, no la de la mesa', () => {
    const c = Math.cos(0.2);
    const s = Math.sin(0.2);
    const gantryTilt = acquisitionAxes([1, 0, 0, 0, c, s]);
    expect(obliquityDegrees([0, -s, c], gantryTilt)).toBeCloseTo(0);
    expect(isOblique([0, 0, 1], gantryTilt)).toBe(true);
  });

  it('no declara oblicuo el ruido de redondeo', () => {
    expect(isOblique([0, 0.001, 1], axial)).toBe(false);
    expect(isOblique([0, 0.02, 1], axial)).toBe(true);
    expect(isOblique([0, 0.02, 1], null)).toBe(false);
  });
});

describe('acquisitionAxes', () => {
  it('rechaza orientaciones vacías o degeneradas', () => {
    expect(acquisitionAxes(undefined)).toBeNull();
    expect(acquisitionAxes([1, 0, 0])).toBeNull();
    expect(acquisitionAxes([1, 0, 0, 1, 0, 0])).toBeNull();
    expect(acquisitionAxes([1, 0, 0, 0, NaN, 0])).toBeNull();
  });
});

describe('tiltCamera', () => {
  it('el arrastre horizontal inclina alrededor del eje vertical de la pantalla', () => {
    const px = 50;
    const cam = tiltCamera(axialCamera, px, 0);
    expect(obliquityDegrees(cam.viewPlaneNormal, axial)).toBeCloseTo(px * DEGREES_PER_PIXEL);
    // El eje de giro es viewUp (Y): la normal no gana componente en Y.
    expect(cam.viewPlaneNormal[1]).toBeCloseTo(0);
    expect(cam.viewUp).toEqual(expect.arrayContaining([expect.any(Number)]));
    expect(dot(cam.viewUp, [0, -1, 0])).toBeCloseTo(1);
  });

  it('el arrastre vertical inclina alrededor del eje horizontal y gira viewUp con él', () => {
    const cam = tiltCamera(axialCamera, 0, 50);
    expect(obliquityDegrees(cam.viewPlaneNormal, axial)).toBeCloseTo(10);
    expect(cam.viewPlaneNormal[0]).toBeCloseTo(0);
    expect(dot(cam.viewUp, cam.viewPlaneNormal)).toBeCloseTo(0);
  });

  it('conserva el punto focal y la distancia de la cámara', () => {
    const cam = tiltCamera(axialCamera, 37, -23);
    expect(cam.focalPoint).toEqual([10, 20, 30]);
    const d = Math.hypot(...cam.position.map((p, i) => p - cam.focalPoint[i]));
    expect(d).toBeCloseTo(500);
    const toCamera = cam.position.map((p, i) => (p - cam.focalPoint[i]) / d);
    expect(dot(toCamera, cam.viewPlaneNormal)).toBeCloseTo(1);
  });

  it('ida y vuelta regresa al plano de adquisición', () => {
    const there = tiltCamera(axialCamera, 40, 0);
    const back = tiltCamera(there, -40, 0);
    expect(obliquityDegrees(back.viewPlaneNormal, axial)).toBeCloseTo(0);
  });

  it('mantiene la base ortonormal tras muchos pasos', () => {
    let cam = axialCamera;
    for (let i = 0; i < 500; i++) {
      cam = tiltCamera(cam, 3, -2);
    }
    expect(Math.hypot(...cam.viewPlaneNormal)).toBeCloseTo(1, 10);
    expect(Math.hypot(...cam.viewUp)).toBeCloseTo(1, 10);
    expect(dot(cam.viewUp, cam.viewPlaneNormal)).toBeCloseTo(0, 10);
  });
});
