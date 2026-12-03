// ⚠️ Ficheiro gerado por `npm run sync-contract` a partir de backend/src/contract. Não editar aqui.
/**
 * Catálogo estático de cores Bambu Lab. O código (SKU) identifica a cor e determina
 * a marca, o tipo, o nome e o HEX da bobina. Para acrescentar cores, basta uma linha nova.
 */
export const FILAMENT_TYPES = ['PLA Matte', 'PLA Basic'] as const;
export type FilamentType = (typeof FILAMENT_TYPES)[number];

export const FILAMENT_BRAND = 'Bambu Lab';
/** Marcas disponíveis no catálogo (para já estático, só a Bambu Lab). */
export const FILAMENT_BRANDS = [FILAMENT_BRAND] as const;
export type FilamentBrand = (typeof FILAMENT_BRANDS)[number];
/** Tipos de filamento de cada marca. */
export const BRAND_TYPES: Record<FilamentBrand, readonly FilamentType[]> = { [FILAMENT_BRAND]: FILAMENT_TYPES };

export interface CatalogColor {
  code: string;
  name: string;
  hex: string;
  type: FilamentType;
}

const COLORS: Record<FilamentType, ReadonlyArray<readonly [code: string, name: string, hex: string]>> = {
  'PLA Matte': [
    ['11100', 'Ivory White', '#FFFFFF'],
    ['11101', 'Charcoal', '#000000'],
    ['11102', 'Ash Gray', '#9B9EA0'],
    ['11103', 'Bone White', '#CBC6B8'],
    ['11104', 'Nardo Gray', '#757575'],
    ['11200', 'Scarlet Red', '#DE4343'],
    ['11201', 'Sakura Pink', '#E8AFCF'],
    ['11202', 'Dark Red', '#BB3D43'],
    ['11203', 'Terracotta', '#B15533'],
    ['11204', 'Plum', '#950051'],
    ['11300', 'Mandarin Orange', '#F99963'],
    ['11400', 'Lemon Yellow', '#F7D959'],
    ['11401', 'Desert Tan', '#E8DBB7'],
    ['11500', 'Grass Green', '#61C680'],
    ['11501', 'Dark Green', '#68724D'],
    ['11502', 'Apple Green', '#C2E189'],
    ['11600', 'Marine Blue', '#0078BF'],
    ['11601', 'Ice Blue', '#A3D8E1'],
    ['11602', 'Dark Blue', '#042F56'],
    ['11603', 'Sky Blue', '#56B7E6'],
    ['11700', 'Lilac Purple', '#AE96D4'],
    ['11800', 'Latte Brown', '#D3B7A7'],
    ['11801', 'Dark Brown', '#7D6556'],
    ['11802', 'Dark Chocolate', '#4D3324'],
    ['11803', 'Caramel', '#AE835B'],
  ],
  'PLA Basic': [
    ['10100', 'Jade White', '#FFFFFF'],
    ['10101', 'Black', '#000000'],
    ['10102', 'Silver', '#A6A9AA'],
    ['10103', 'Gray', '#8E9089'],
    ['10104', 'Light Gray', '#D1D3D5'],
    ['10105', 'Dark Gray', '#545454'],
    ['10200', 'Red', '#C12E1F'],
    ['10201', 'Beige', '#F7E6DE'],
    ['10202', 'Magenta', '#EC008C'],
    ['10203', 'Pink', '#F55A74'],
    ['10204', 'Hot Pink', '#F5547C'],
    ['10205', 'Maroon Red', '#9D2235'],
    ['10300', 'Orange', '#FF6A13'],
    ['10301', 'Pumpkin Orange', '#FF9016'],
    ['10400', 'Yellow', '#F4EE2A'],
    ['10401', 'Gold', '#E4BD68'],
    ['10402', 'Sunflower Yellow', '#FEC600'],
    ['10501', 'Bambu Green', '#00AE42'],
    ['10502', 'Mistletoe Green', '#3F8E43'],
    ['10503', 'Bright Green', '#BECF00'],
    ['10601', 'Blue', '#0A2989'],
    ['10602', 'Blue Grey', '#5B6579'],
    ['10603', 'Cyan', '#0086D6'],
    ['10604', 'Cobalt Blue', '#0056B8'],
    ['10605', 'Turquoise', '#00B1B7'],
    ['10700', 'Purple', '#5E43B7'],
    ['10701', 'Indigo Purple', '#482960'],
    ['10800', 'Brown', '#9D432C'],
    ['10801', 'Bronze', '#847D48'],
    ['10802', 'Cocoa Brown', '#6F5034'],
  ],
};

export const CATALOG_COLORS: CatalogColor[] = FILAMENT_TYPES.flatMap((type) => COLORS[type].map(([code, name, hex]) => ({ code, name, hex, type })));

const byCode = new Map(CATALOG_COLORS.map((c) => [c.code, c]));
export const findCatalogColor = (code: string | null | undefined): CatalogColor | undefined => (code ? byCode.get(code) : undefined);

/** Nome predefinido da bobina (ex.: «PLA Matte Scarlet Red»). */
export const catalogSpoolName = (c: CatalogColor) => `${c.type} ${c.name}`;
