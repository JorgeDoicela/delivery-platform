import { describe, expect, it } from 'vitest';
import {
  buildDeliveryNavigationLinks,
  hasValidCoordinates,
} from './navigationLinks';

describe('hasValidCoordinates', () => {
  it('acepta coordenadas válidas negativas y de zona ecuatorial (lat 0)', () => {
    expect(hasValidCoordinates(-0.180653, -78.467834)).toBe(true);
    expect(hasValidCoordinates(0, -78.4558)).toBe(true);
  });

  it('rechaza valores nulos, indefinidos, NaN, fuera de rango y Null Island (0, 0)', () => {
    expect(hasValidCoordinates(null, null)).toBe(false);
    expect(hasValidCoordinates(undefined, -78.5)).toBe(false);
    expect(hasValidCoordinates(Number.NaN, -78.5)).toBe(false);
    expect(hasValidCoordinates(0, 0)).toBe(false);
    expect(hasValidCoordinates(95, -78.5)).toBe(false);
    expect(hasValidCoordinates(-0.2, 200)).toBe(false);
  });
});

describe('buildDeliveryNavigationLinks', () => {
  it('genera enlaces de Google Maps (driving) y Waze con coordenadas GPS exactas', () => {
    const result = buildDeliveryNavigationLinks({
      latitude: -0.3323,
      longitude: -78.5571,
      addressStreet: 'Oe4I, Añoranza',
    });

    expect(result.mode).toBe('coordinates');
    expect(result.googleMapsUrl).toBe(
      'https://www.google.com/maps/dir/?api=1&destination=-0.3323,-78.5571&travelmode=driving'
    );
    expect(result.wazeUrl).toBe(
      'https://waze.com/ul?ll=-0.3323,-78.5571&navigate=yes'
    );
  });

  it('hace fallback a la dirección escrita codificada cuando no hay coordenadas GPS', () => {
    const result = buildDeliveryNavigationLinks({
      latitude: null,
      longitude: null,
      addressStreet: 'Av. Amazonas & Naciones Unidas',
      addressReference: 'Edificio Torre Norte',
    });

    const expectedQuery = encodeURIComponent(
      'Av. Amazonas & Naciones Unidas, Edificio Torre Norte'
    );

    expect(result.mode).toBe('address');
    expect(result.googleMapsUrl).toBe(
      `https://www.google.com/maps/dir/?api=1&destination=${expectedQuery}&travelmode=driving`
    );
    expect(result.wazeUrl).toBe(
      `https://waze.com/ul?q=${expectedQuery}&navigate=yes`
    );
  });

  it('retorna modo none y enlaces nulos cuando no hay ni coordenadas ni dirección', () => {
    const result = buildDeliveryNavigationLinks({
      latitude: null,
      longitude: null,
      addressStreet: '   ',
      addressReference: '',
    });

    expect(result.mode).toBe('none');
    expect(result.googleMapsUrl).toBeNull();
    expect(result.wazeUrl).toBeNull();
  });
});
