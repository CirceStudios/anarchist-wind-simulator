// 📷 Las fotos de las unidades del creador de ejércitos: public/unidades/<ficha>.jpg, salvo las que comparten la foto
// de tu miniatura con una unidad de la Cruzada.
/** Fichas del catálogo que comparten foto con una unidad de la Cruzada (la foto de tu miniatura). */
export const FOTO_ALIAS: Record<string, string> = {
  csm_chaos_lord: 'chaos_lord',
  csm_dark_apostle: 'dark_apostle',
  csm_cultist_mob: 'cultist_mob',
  csm_chosen: 'chosen',
  csm_raptors: 'raptors',
  csm_warp_talons: 'warp_talons',
  csm_accursed_cultists: 'accursed_cultists',
  csm_helbrute: 'helbrute',
  csm_venomcrawler: 'venomcrawler',
  csm_defiler: 'defiler',
  csm_forgefiend: 'forgefiend',
  csm_chaos_predator_destructor: 'predator',
  csm_chaos_rhino: 'rhino',
};
export const fotoFicha = (id: string) => FOTO_ALIAS[id] ?? id;
