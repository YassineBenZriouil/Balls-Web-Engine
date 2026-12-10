/**
 * Physically based ball materials. The per-ball colour arrives as the instance
 * colour, which multiplies `color`: albedo for plastic, rubber and marble, the
 * reflectance tint for metal, and the transmission tint for glass.
 */
import { Color, MeshPhysicalMaterial, Vector2, type Texture } from 'three';
import type { BallMaterial, Quality } from '../../types/config';
import { brushedRoughnessTexture, grainNormalTexture, marbleTexture } from './textures';

export interface BallMaterials {
  get(kind: BallMaterial): MeshPhysicalMaterial;
  /** Glass needs a rebuild when real refraction is switched on or off. */
  setQuality(q: Quality): void;
  /** Glass refraction thickness follows the ball size. */
  setRadius(r: number): void;
  dispose(): void;
}

export function createBallMaterials(initialQuality: Quality): BallMaterials {
  const cache = new Map<BallMaterial, MeshPhysicalMaterial>();
  const textures: Texture[] = [];
  let quality = initialQuality;
  let radius = 0.05;

  function texture<T extends Texture>(t: T): T {
    textures.push(t);
    return t;
  }

  function make(kind: BallMaterial): MeshPhysicalMaterial {
    switch (kind) {
      case 'plastic':
        // Glossy injection-moulded plastic: a soft base under a sharp clear coat.
        return new MeshPhysicalMaterial({
          color: 0xffffff,
          roughness: 0.38,
          metalness: 0,
          clearcoat: 1,
          clearcoatRoughness: 0.035,
          specularIntensity: 0.6,
        });
      case 'rubber': {
        const grain = texture(grainNormalTexture(256, 1.2));
        grain.repeat.set(6, 3);
        return new MeshPhysicalMaterial({
          color: 0xffffff,
          roughness: 0.74,
          metalness: 0,
          sheen: 0.35,
          sheenRoughness: 0.55,
          sheenColor: new Color(0.35, 0.35, 0.35),
          normalMap: grain,
          normalScale: new Vector2(0.35, 0.35),
          specularIntensity: 0.35,
        });
      }
      case 'metal':
        return new MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.055, metalness: 1 });
      case 'brushed': {
        // Satin steel: a fine hairline roughness map and a gentle anisotropy along
        // the brush direction. Strong anisotropy on a sphere smears the room into
        // broad zebra bands, so it stays well below 1.
        const marks = texture(brushedRoughnessTexture());
        marks.repeat.set(1, 2);
        return new MeshPhysicalMaterial({
          color: new Color(0.86, 0.86, 0.85),
          roughness: 1,
          roughnessMap: marks,
          metalness: 1,
          anisotropy: 0.25,
        });
      }
      case 'glass':
        if (quality === 'low') {
          // No refraction pass: a thin see-through shell with clear-coat reflections.
          return new MeshPhysicalMaterial({
            color: 0xffffff,
            roughness: 0.05,
            metalness: 0,
            transparent: true,
            opacity: 0.32,
            clearcoat: 1,
            clearcoatRoughness: 0.02,
            depthWrite: false,
          });
        }
        return new MeshPhysicalMaterial({
          color: 0xffffff,
          roughness: 0.015,
          metalness: 0,
          transmission: 1,
          ior: 1.5,
          thickness: radius * 1.6,
          specularIntensity: 1,
          attenuationColor: new Color(0.94, 0.98, 0.97),
          attenuationDistance: 0.6,
          dispersion: quality === 'high' ? 0.15 : 0,
        });
      case 'marble': {
        const map = texture(marbleTexture());
        return new MeshPhysicalMaterial({
          color: 0xffffff,
          map,
          roughness: 0.16,
          metalness: 0,
          clearcoat: 0.7,
          clearcoatRoughness: 0.06,
          specularIntensity: 0.55,
        });
      }
    }
  }

  return {
    get(kind) {
      let m = cache.get(kind);
      if (!m) {
        m = make(kind);
        cache.set(kind, m);
      }
      return m;
    },
    setQuality(q) {
      if (q === quality) return;
      const glassChanges = (q === 'low') !== (quality === 'low') || q === 'high' || quality === 'high';
      quality = q;
      if (!glassChanges) return;
      const glass = cache.get('glass');
      if (glass) {
        glass.dispose();
        cache.delete('glass');
      }
    },
    setRadius(r) {
      radius = r;
      const glass = cache.get('glass');
      if (glass && glass.transmission > 0) glass.thickness = r * 1.6;
    },
    dispose() {
      for (const m of cache.values()) m.dispose();
      for (const t of textures) t.dispose();
      cache.clear();
      textures.length = 0;
    },
  };
}
