import { ProductMasterItem } from './types';

export const NSO_PRODUCT_MASTER_SHEET_ID = '1aLJyklypIIpgkoGhPm0szz7mqUI7_A8O';
export const NSO_PRODUCT_MASTER_SHEET_GID = '1748400548';
export const NSO_PRODUCT_MASTER_SHEET_URL =
  'https://docs.google.com/spreadsheets/d/1aLJyklypIIpgkoGhPm0szz7mqUI7_A8O/edit?gid=1748400548#gid=1748400548';

export function normalizeProductName(value: string): string {
  return String(value ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
}

export function productMasterDedupKey(
  item: Pick<ProductMasterItem, 'category' | 'article' | 'name'>
): string {
  return `${item.category}|${String(item.article ?? '').replace(/\.0$/, '').trim()}|${normalizeProductName(item.name)}`;
}

/**
 * Built-in or Google-Sheet-synced master items have IDs starting with `nso_pm_`
 * or legacy hardcoded `prd_master_`. Custom Excel uploads use `master_` IDs.
 */
export function isBuiltInDefaultProductId(id?: string): boolean {
  return /^(prd_master_\d+|nso_pm_)/.test(String(id ?? ''));
}

/**
 * Merges the live Google Sheet master catalog (primary) with any custom-uploaded
 * store items (secondary), deduplicating by (category, article, normalized name)
 * while automatically dropping stale legacy hardcoded entries so deletions or
 * renames in the Google Sheet reflect immediately.
 */
export function mergeProductMasters(
  primaryMaster: ProductMasterItem[] | undefined,
  reportMaster?: ProductMasterItem[] | undefined
): ProductMasterItem[] {
  const base = primaryMaster?.length ? primaryMaster : DEFAULT_PRODUCT_MASTER;
  const merged: ProductMasterItem[] = [];
  const seenKeys = new Set<string>();
  const seenIds = new Set<string>();

  for (const item of base) {
    if (!item?.name) continue;
    const key = productMasterDedupKey(item);
    if (seenKeys.has(key) || (item.id && seenIds.has(item.id))) continue;
    seenKeys.add(key);
    if (item.id) seenIds.add(item.id);
    merged.push(item);
  }

  for (const item of reportMaster ?? []) {
    if (!item?.name) continue;
    // Drop legacy/synced built-in items so the live Google Sheet stays the single source of truth
    if (isBuiltInDefaultProductId(item.id)) continue;
    const key = productMasterDedupKey(item);
    if (seenKeys.has(key) || (item.id && seenIds.has(item.id))) continue;
    seenKeys.add(key);
    if (item.id) seenIds.add(item.id);
    merged.push(item);
  }

  return merged;
}

// Offline/initial fallback snapshot synced from Google Spreadsheet:
// 038 - Form Penggunaan Produk atau Rawmat Training In Store (Update).xlsx (218 items)
export const DEFAULT_PRODUCT_MASTER: ProductMasterItem[] = [
  { id: 'nso_pm_bev_112932_ice_americano_regular', category: 'Beverage', article: '112932', name: 'Ice Americano Regular' },
  { id: 'nso_pm_bev_126652_ice_cranberry_americano_regular', category: 'Beverage', article: '126652', name: 'Ice Cranberry Americano Regular' },
  { id: 'nso_pm_bev_126235_ice_orange_americano_regular', category: 'Beverage', article: '126235', name: 'Ice Orange Americano Regular' },
  { id: 'nso_pm_bev_126243_ice_vanilla_americano_regular', category: 'Beverage', article: '126243', name: 'Ice Vanilla Americano Regular' },
  { id: 'nso_pm_bev_126239_ice_peach_americano_regular', category: 'Beverage', article: '126239', name: 'Ice Peach Americano Regular' },
  { id: 'nso_pm_bev_112931_ice_caf_latte_regular', category: 'Beverage', article: '112931', name: 'Ice Café Latte Regular' },
  { id: 'nso_pm_bev_112926_ice_cappucino_regular', category: 'Beverage', article: '112926', name: 'Ice Cappucino Regular' },
  { id: 'nso_pm_bev_112930_ice_vanilla_latte_regular', category: 'Beverage', article: '112930', name: 'Ice Vanilla Latte Regular' },
  { id: 'nso_pm_bev_112933_ice_dolce_latte_regular', category: 'Beverage', article: '112933', name: 'Ice Dolce Latte Regular' },
  { id: 'nso_pm_bev_126122_ice_coconut_latte_regular', category: 'Beverage', article: '126122', name: 'Ice Coconut Latte Regular' },
  { id: 'nso_pm_bev_114053_ice_kopi_susu_keluarga_regular', category: 'Beverage', article: '114053', name: 'Ice Kopi Susu Keluarga Regular' },
  { id: 'nso_pm_bev_122277_ice_caramel_macchiato_regular', category: 'Beverage', article: '122277', name: 'Ice Caramel Macchiato Regular' },
  { id: 'nso_pm_bev_124488_ice_black_sea_salt_latte_regular', category: 'Beverage', article: '124488', name: 'Ice Black Sea Salt Latte Regular' },
  { id: 'nso_pm_bev_124489_ice_butterscotch_sea_salt_latte_regu', category: 'Beverage', article: '124489', name: 'Ice Butterscotch Sea Salt Latte Regular' },
  { id: 'nso_pm_bev_123606_ice_coffee_jelly_latte_regular', category: 'Beverage', article: '123606', name: 'Ice Coffee Jelly Latte Regular' },
  { id: 'nso_pm_bev_126674_ice_mochapresso_small', category: 'Beverage', article: '126674', name: 'Ice Mochapresso Small' },
  { id: 'nso_pm_bev_121047_ice_tea_regular', category: 'Beverage', article: '121047', name: 'Ice Tea Regular' },
  { id: 'nso_pm_bev_112928_ice_matcha_latte_regular', category: 'Beverage', article: '112928', name: 'Ice Matcha Latte Regular' },
  { id: 'nso_pm_bev_114899_ice_premium_chocolate_regular', category: 'Beverage', article: '114899', name: 'Ice Premium Chocolate Regular' },
  { id: 'nso_pm_bev_124282_ice_matcha_cashew', category: 'Beverage', article: '124282', name: 'Ice Matcha Cashew' },
  { id: 'nso_pm_bev_124281_ice_chocolate_cashew', category: 'Beverage', article: '124281', name: 'Ice Chocolate Cashew' },
  { id: 'nso_pm_bev_123381_ice_greentea_yakult_regular', category: 'Beverage', article: '123381', name: 'Ice Greentea Yakult Regular' },
  { id: 'nso_pm_bev_116572_ice_brown_sugar_fresh_milk_bubble_re', category: 'Beverage', article: '116572', name: 'Ice Brown Sugar Fresh Milk Bubble Regular' },
  { id: 'nso_pm_bev_116581_ice_brown_sugar_milk_tea_bubble_regu', category: 'Beverage', article: '116581', name: 'Ice Brown Sugar Milk Tea Bubble Regular' },
  { id: 'nso_pm_bev_112130_hot_americano', category: 'Beverage', article: '112130', name: 'Hot Americano' },
  { id: 'nso_pm_bev_119365_hot_caf_latte', category: 'Beverage', article: '119365', name: 'Hot Café Latte' },
  { id: 'nso_pm_bev_112129_hot_cappucino', category: 'Beverage', article: '112129', name: 'Hot Cappucino' },
  { id: 'nso_pm_bev_112120_hot_vanilla_latte', category: 'Beverage', article: '112120', name: 'Hot Vanilla Latte' },
  { id: 'nso_pm_bev_112119_hot_dolce_latte', category: 'Beverage', article: '112119', name: 'Hot Dolce Latte' },
  { id: 'nso_pm_bev_114110_hot_kopi_susu_keluarga', category: 'Beverage', article: '114110', name: 'Hot Kopi Susu Keluarga' },
  { id: 'nso_pm_bev_121770_hot_caramel_macchiato', category: 'Beverage', article: '121770', name: 'Hot Caramel Macchiato' },
  { id: 'nso_pm_bev_121773_hot_tea', category: 'Beverage', article: '121773', name: 'Hot Tea' },
  { id: 'nso_pm_bev_112583_hot_matcha_latte', category: 'Beverage', article: '112583', name: 'Hot Matcha Latte' },
  { id: 'nso_pm_bev_114894_hot_premium_chocolate', category: 'Beverage', article: '114894', name: 'Hot Premium Chocolate' },
  { id: 'nso_pm_bev_126901_ice_choco_sea_salt', category: 'Beverage', article: '126901', name: 'Ice Choco Sea Salt' },
  { id: 'nso_pm_bev_123128_ice_americano_large', category: 'Beverage', article: '123128', name: 'Ice Americano Large' },
  { id: 'nso_pm_bev_126236_ice_orange_americano_large', category: 'Beverage', article: '126236', name: 'Ice Orange Americano Large' },
  { id: 'nso_pm_bev_126245_ice_vanilla_americano_large', category: 'Beverage', article: '126245', name: 'Ice Vanilla Americano Large' },
  { id: 'nso_pm_bev_126241_ice_peach_americano_large', category: 'Beverage', article: '126241', name: 'Ice Peach Americano Large' },
  { id: 'nso_pm_bev_126653_ice_cranberry_americano_large', category: 'Beverage', article: '126653', name: 'Ice Cranberry Americano Large' },
  { id: 'nso_pm_bev_123090_ice_caf_latte_large', category: 'Beverage', article: '123090', name: 'Ice Café Latte Large' },
  { id: 'nso_pm_bev_123091_ice_cappucino_large', category: 'Beverage', article: '123091', name: 'Ice Cappucino Large' },
  { id: 'nso_pm_bev_123101_ice_vanilla_latte_large', category: 'Beverage', article: '123101', name: 'Ice Vanilla Latte Large' },
  { id: 'nso_pm_bev_123092_ice_dolce_latte_large', category: 'Beverage', article: '123092', name: 'Ice Dolce Latte Large' },
  { id: 'nso_pm_bev_126120_ice_coconut_latte_large', category: 'Beverage', article: '126120', name: 'Ice Coconut Latte Large' },
  { id: 'nso_pm_bev_123097_ice_kopi_susu_keluarga_large', category: 'Beverage', article: '123097', name: 'Ice Kopi Susu Keluarga Large' },
  { id: 'nso_pm_bev_123129_ice_caramel_macchiato_large', category: 'Beverage', article: '123129', name: 'Ice Caramel Macchiato Large' },
  { id: 'nso_pm_bev_124490_ice_black_sea_salt_latte_regular', category: 'Beverage', article: '124490', name: 'Ice Black Sea Salt Latte Regular' },
  { id: 'nso_pm_bev_124491_ice_butterscotch_sea_salt_latte_larg', category: 'Beverage', article: '124491', name: 'Ice Butterscotch Sea Salt Latte Large' },
  { id: 'nso_pm_bev_123607_ice_coffee_jelly_latte_large', category: 'Beverage', article: '123607', name: 'Ice Coffee Jelly Latte Large' },
  { id: 'nso_pm_bev_123096_ice_tea_large', category: 'Beverage', article: '123096', name: 'Ice Tea Large' },
  { id: 'nso_pm_bev_123093_ice_matcha_latte_large', category: 'Beverage', article: '123093', name: 'Ice Matcha Latte Large' },
  { id: 'nso_pm_bev_123094_ice_premium_chocolate_large', category: 'Beverage', article: '123094', name: 'Ice Premium Chocolate Large' },
  { id: 'nso_pm_bev_123492_ice_greentea_yakult_large', category: 'Beverage', article: '123492', name: 'Ice Greentea Yakult Large' },
  { id: 'nso_pm_bev_123089_ice_brown_sugar_fresh_milk_bubble_la', category: 'Beverage', article: '123089', name: 'Ice Brown Sugar Fresh Milk Bubble Large' },
  { id: 'nso_pm_bev_123098_ice_brown_sugar_milk_tea_bubble_larg', category: 'Beverage', article: '123098', name: 'Ice Brown Sugar Milk Tea Bubble Large' },
  { id: 'nso_pm_bev_121499_fami_ice_belgian_chocolate_peanut_co', category: 'Beverage', article: '121499', name: 'Fami Ice Belgian Chocolate Peanut - Cone' },
  { id: 'nso_pm_bev_123080_fami_ice_belgian_chocolate_crunchy_c', category: 'Beverage', article: '123080', name: 'Fami Ice Belgian Chocolate Crunchy Choco - Cone' },
  { id: 'nso_pm_bev_122049_fami_ice_chocolate_espresso_cup', category: 'Beverage', article: '122049', name: 'Fami Ice Chocolate Espresso - Cup' },
  { id: 'nso_pm_bev_122050_fami_ice_triple_chocolate_cup', category: 'Beverage', article: '122050', name: 'Fami Ice Triple Chocolate - Cup' },
  { id: 'nso_pm_bev_122051_fami_ice_double_chocolate_cup', category: 'Beverage', article: '122051', name: 'Fami Ice Double Chocolate - Cup' },
  { id: 'nso_pm_bev_121768_fami_ice_double_chocolate_peanut_cup', category: 'Beverage', article: '121768', name: 'Fami Ice Double Chocolate Peanut - Cup' },
  { id: 'nso_pm_bev_123142_fami_ice_double_chocolate_sundae', category: 'Beverage', article: '123142', name: 'Fami Ice Double Chocolate - Sundae' },
  { id: 'nso_pm_bev_123143_fami_ice_sugar_bubble_choco_sundae', category: 'Beverage', article: '123143', name: 'Fami Ice Sugar Bubble Choco - Sundae' },
  { id: 'nso_pm_bev_116532_add_on_brown_sugar_sauce', category: 'Beverage', article: '116532', name: 'Add on Brown Sugar Sauce' },
  { id: 'nso_pm_bev_112121_add_on_espresso', category: 'Beverage', article: '112121', name: 'Add on Espresso' },
  { id: 'nso_pm_bev_112122_add_on_vanilla_syrup', category: 'Beverage', article: '112122', name: 'Add on Vanilla Syrup' },
  { id: 'nso_pm_bev_121055_add_on_dolce_sauce', category: 'Beverage', article: '121055', name: 'Add on Dolce Sauce' },
  { id: 'nso_pm_bev_119719_add_on_coffee_jelly', category: 'Beverage', article: '119719', name: 'Add on Coffee Jelly' },
  { id: 'nso_pm_bev_123528_add_on_boba_jelly', category: 'Beverage', article: '123528', name: 'Add on Boba Jelly' },
  { id: 'nso_pm_bev_124584_add_on_seasalt_foam', category: 'Beverage', article: '124584', name: 'Add on Seasalt Foam' },
  { id: 'nso_pm_bev_123169_add_on_fami_ice', category: 'Beverage', article: '123169', name: 'Add on Fami Ice' },
  { id: 'nso_pm_bev_501441_sfg_ksk_mix', category: 'Beverage', article: '501441', name: 'SFG - KSK MIX' },
  { id: 'nso_pm_bev_501000_cimory_fresh_milk_950ml', category: 'Beverage', article: '501000', name: 'Cimory Fresh Milk 950ml' },
  { id: 'nso_pm_bev_501454_oatside_milk_200ml', category: 'Beverage', article: '501454', name: 'Oatside Milk 200ml' },
  { id: 'nso_pm_bev_607206_high_fructose_corn_syrup_7kg', category: 'Beverage', article: '607206', name: 'High Fructose Corn Syrup 7kg' },
  { id: 'nso_pm_bev_500551_vanilla_syrup', category: 'Beverage', article: '500551', name: 'Vanilla Syrup' },
  { id: 'nso_pm_bev_605962_sauce_tray_35ml', category: 'Beverage', article: '605962', name: 'Sauce Tray 35ml' },
  { id: 'nso_pm_kit_100081_steam_rice', category: 'Kitchen', article: '100081', name: 'Steam Rice' },
  { id: 'nso_pm_kit_104124_crispy_chicken_dada_tulang', category: 'Kitchen', article: '104124', name: 'Crispy Chicken Dada Tulang' },
  { id: 'nso_pm_kit_116709_crispy_chicken_paha_atas', category: 'Kitchen', article: '116709', name: 'Crispy Chicken Paha Atas' },
  { id: 'nso_pm_kit_116710_crispy_chicken_paha_bawah', category: 'Kitchen', article: '116710', name: 'Crispy Chicken Paha Bawah' },
  { id: 'nso_pm_kit_125835_crispy_chicken_dada_mentok', category: 'Kitchen', article: '125835', name: 'Crispy Chicken Dada Mentok' },
  { id: 'nso_pm_kit_124854_crispy_winger_original_1_porsi_2_pcs', category: 'Kitchen', article: '124854', name: 'Crispy Winger Original 1 Porsi (2 Pcs)' },
  { id: 'nso_pm_kit_126339_crispy_winger_buldak_1_porsi_2_pcs', category: 'Kitchen', article: '126339', name: 'Crispy Winger Buldak 1 Porsi (2 Pcs)' },
  { id: 'nso_pm_kit_124853_crispy_winger_bbq_1_porsi_2_pcs', category: 'Kitchen', article: '124853', name: 'Crispy Winger BBQ 1 Porsi (2 Pcs)' },
  { id: 'nso_pm_kit_126364_crispy_winger_original_2_porsi_2_pcs', category: 'Kitchen', article: '126364', name: 'Crispy Winger Original 2 Porsi (2 Pcs)' },
  { id: 'nso_pm_kit_126365_crispy_winger_buldak_2_porsi_2_pcs', category: 'Kitchen', article: '126365', name: 'Crispy Winger Buldak 2 Porsi (2 Pcs)' },
  { id: 'nso_pm_kit_126366_crispy_winger_bbq_2_porsi_2_pcs', category: 'Kitchen', article: '126366', name: 'Crispy Winger BBQ 2 Porsi (2 Pcs)' },
  { id: 'nso_pm_kit_124615_combo_winger_original_1_porsi_2_pcs', category: 'Kitchen', article: '124615', name: 'Combo Winger Original 1 Porsi (2 Pcs)' },
  { id: 'nso_pm_kit_124839_combo_winger_buldak_1_porsi_2_pcs', category: 'Kitchen', article: '124839', name: 'Combo Winger Buldak 1 Porsi (2 Pcs)' },
  { id: 'nso_pm_kit_124651_combo_winger_bbq_1_porsi_2_pcs', category: 'Kitchen', article: '124651', name: 'Combo Winger BBQ 1 Porsi (2 Pcs)' },
  { id: 'nso_pm_kit_126362_combo_winger_original_2_porsi_2_pcs', category: 'Kitchen', article: '126362', name: 'Combo Winger Original 2 Porsi (2 Pcs)' },
  { id: 'nso_pm_kit_126358_combo_winger_buldak_2_porsi_2_pcs', category: 'Kitchen', article: '126358', name: 'Combo Winger Buldak 2 Porsi (2 Pcs)' },
  { id: 'nso_pm_kit_126360_combo_winger_bbq_2_porsi_2_pcs', category: 'Kitchen', article: '126360', name: 'Combo Winger BBQ 2 Porsi (2 Pcs)' },
  { id: 'nso_pm_kit_118657_combo_hebat_a_paha_bawah_dada_mentok', category: 'Kitchen', article: '118657', name: 'Combo Hebat A (Paha Bawah/Dada Mentok)' },
  { id: 'nso_pm_kit_118658_combo_hebat_b_dada_tulang_paha_atas', category: 'Kitchen', article: '118658', name: 'Combo Hebat B (Dada Tulang/Paha Atas)' },
  { id: 'nso_pm_kit_119207_paket_nasi_cc_sambal_ijo_kecil_paha_', category: 'Kitchen', article: '119207', name: 'Paket Nasi CC Sambal Ijo Kecil (Paha Bawah/Winger/Dada Mentok)' },
  { id: 'nso_pm_kit_113026_paket_nasi_cc_sambal_ijo_besar_dada_', category: 'Kitchen', article: '113026', name: 'Paket Nasi CC Sambal Ijo Besar (Dada Tulang/Paha Atas)' },
  { id: 'nso_pm_kit_125654_paket_nasi_cc_sambal_cobek_kecil_pah', category: 'Kitchen', article: '125654', name: 'Paket Nasi CC Sambal Cobek Kecil (Paha Bawah/Winger/Dada Mentok)' },
  { id: 'nso_pm_kit_125535_paket_nasi_cc_sambal_cobek_besar_dad', category: 'Kitchen', article: '125535', name: 'Paket Nasi CC Sambal Cobek Besar (Dada Tulang/Paha Atas)' },
  { id: 'nso_pm_kit_125741_paket_nasi_cc_sambal_geprek_kecil_pa', category: 'Kitchen', article: '125741', name: 'Paket Nasi CC Sambal Geprek Kecil (Paha Bawah/Winger/Dada Mentok)' },
  { id: 'nso_pm_kit_125743_paket_nasi_cc_sambal_geprek_besar_da', category: 'Kitchen', article: '125743', name: 'Paket Nasi CC Sambal Geprek Besar (Dada Tulang/Paha Atas)' },
  { id: 'nso_pm_kit_122213_crispy_chicken_korean_buldak_dada_al', category: 'Kitchen', article: '122213', name: 'Crispy Chicken Korean Buldak Dada (Alacarte)' },
  { id: 'nso_pm_kit_122214_crispy_chicken_korean_buldak_dada_tu', category: 'Kitchen', article: '122214', name: 'Crispy Chicken Korean Buldak Dada Tulang (Alacarte)' },
  { id: 'nso_pm_kit_122215_crispy_chicken_korean_buldak_paha_at', category: 'Kitchen', article: '122215', name: 'Crispy Chicken Korean Buldak Paha Atas (Alacarte)' },
  { id: 'nso_pm_kit_122216_crispy_chicken_korean_buldak_paha_ba', category: 'Kitchen', article: '122216', name: 'Crispy Chicken Korean Buldak Paha Bawah (Alacarte)' },
  { id: 'nso_pm_kit_122211_paket_crispy_chicken_korean_buldak_k', category: 'Kitchen', article: '122211', name: 'Paket Crispy Chicken Korean Buldak Kecil (Paha Bawah/Dada Mentok)' },
  { id: 'nso_pm_kit_122208_paket_crispy_chicken_korean_buldak_b', category: 'Kitchen', article: '122208', name: 'Paket Crispy Chicken Korean Buldak Besar (Dada Tulang/Paha Atas)' },
  { id: 'nso_pm_kit_125503_paket_nasi_cc_buldak_cheese_kecil_pa', category: 'Kitchen', article: '125503', name: 'Paket Nasi CC Buldak Cheese Kecil (Paha Bawah/Dada Mentok)' },
  { id: 'nso_pm_kit_125338_paket_nasi_cc_buldak_cheese_besar_da', category: 'Kitchen', article: '125338', name: 'Paket Nasi CC Buldak Cheese Besar (Dada Tulang/Paha Atas)' },
  { id: 'nso_pm_kit_125639_paket_nasi_cc_saus_cheese_kecil_paha', category: 'Kitchen', article: '125639', name: 'Paket Nasi CC Saus Cheese Kecil (Paha Bawah/Winger/Dada Mentok)' },
  { id: 'nso_pm_kit_125641_paket_nasi_cc_saus_cheese_besar_dada', category: 'Kitchen', article: '125641', name: 'Paket Nasi CC Saus Cheese Besar (Dada Tulang/Paha Atas)' },
  { id: 'nso_pm_kit_125536_paket_nasi_cc_saus_gulai_kecil_paha_', category: 'Kitchen', article: '125536', name: 'Paket Nasi CC Saus Gulai Kecil (Paha Bawah/Winger/Dada Mentok)' },
  { id: 'nso_pm_kit_125648_paket_nasi_cc_saus_gulai_besar_dada_', category: 'Kitchen', article: '125648', name: 'Paket Nasi CC Saus Gulai Besar (Dada Tulang/Paha Atas)' },
  { id: 'nso_pm_kit_123494_chicken_nugget_3pcs_thai_chili_sauce', category: 'Kitchen', article: '123494', name: 'Chicken Nugget 3PCS Thai Chili Sauce' },
  { id: 'nso_pm_kit_123496_chicken_nugget_3pcs_cheddar_sauce', category: 'Kitchen', article: '123496', name: 'Chicken Nugget 3PCS Cheddar Sauce' },
  { id: 'nso_pm_kit_123144_chicken_nugget_3pcs_bbq_mayo', category: 'Kitchen', article: '123144', name: 'Chicken Nugget 3PCS BBQ Mayo' },
  { id: 'nso_pm_kit_123495_chicken_nugget_5pcs_thai_chili_sauce', category: 'Kitchen', article: '123495', name: 'Chicken Nugget 5PCS Thai Chili Sauce' },
  { id: 'nso_pm_kit_123498_chicken_nugget_5pcs_cheddar_sauce', category: 'Kitchen', article: '123498', name: 'Chicken Nugget 5PCS Cheddar Sauce' },
  { id: 'nso_pm_kit_123145_chicken_nugget_5pcs_bbq_mayo', category: 'Kitchen', article: '123145', name: 'Chicken Nugget 5PCS BBQ Mayo' },
  { id: 'nso_pm_kit_123404_nasi_chicken_nugget_3pcs_thai_chili_', category: 'Kitchen', article: '123404', name: 'Nasi Chicken Nugget 3PCS Thai Chili Sauce' },
  { id: 'nso_pm_kit_123406_nasi_chicken_nugget_3pcs_cheddar_sau', category: 'Kitchen', article: '123406', name: 'Nasi Chicken Nugget 3PCS Cheddar Sauce' },
  { id: 'nso_pm_kit_123147_nasi_chicken_nugget_3pcs_bbq_mayo', category: 'Kitchen', article: '123147', name: 'Nasi Chicken Nugget 3PCS BBQ Mayo' },
  { id: 'nso_pm_kit_123405_nasi_chicken_nugget_5pcs_thai_chili_', category: 'Kitchen', article: '123405', name: 'Nasi Chicken Nugget 5PCS Thai Chili Sauce' },
  { id: 'nso_pm_kit_123407_nasi_chicken_nugget_5pcs_cheddar_sau', category: 'Kitchen', article: '123407', name: 'Nasi Chicken Nugget 5PCS Cheddar Sauce' },
  { id: 'nso_pm_kit_123146_nasi_chicken_nugget_5pcs_bbq_mayo', category: 'Kitchen', article: '123146', name: 'Nasi Chicken Nugget 5PCS BBQ Mayo' },
  { id: 'nso_pm_kit_124840_bento_set_a', category: 'Kitchen', article: '124840', name: 'Bento Set A' },
  { id: 'nso_pm_kit_124843_bento_set_b', category: 'Kitchen', article: '124843', name: 'Bento Set B' },
  { id: 'nso_pm_kit_126562_bento_set_c', category: 'Kitchen', article: '126562', name: 'Bento Set C' },
  { id: 'nso_pm_kit_124845_bento_set_katsu', category: 'Kitchen', article: '124845', name: 'Bento Set Katsu' },
  { id: 'nso_pm_kit_126561_big_chicken_katsu_set', category: 'Kitchen', article: '126561', name: 'Big Chicken Katsu Set' },
  { id: 'nso_pm_kit_124849_egg_ball_ala_carte_3pcs', category: 'Kitchen', article: '124849', name: 'Egg Ball Ala Carte - 3PCS' },
  { id: 'nso_pm_kit_124851_egg_roll_ala_carte_3pcs', category: 'Kitchen', article: '124851', name: 'Egg Roll Ala Carte - 3PCS' },
  { id: 'nso_pm_kit_124847_shrimp_roll_ala_carte_3pcs', category: 'Kitchen', article: '124847', name: 'Shrimp Roll Ala Carte - 3PCS' },
  { id: 'nso_pm_kit_126599_ebi_furai_ala_carte_3_pcs', category: 'Kitchen', article: '126599', name: 'Ebi Furai Ala Carte - 3 PCS' },
  { id: 'nso_pm_kit_124857_chicken_katsu_ala_carte_1pcs', category: 'Kitchen', article: '124857', name: 'Chicken Katsu Ala Carte - 1PCS' },
  { id: 'nso_pm_kit_119211_chicken_karaage_3pcs', category: 'Kitchen', article: '119211', name: 'Chicken Karaage 3PCS' },
  { id: 'nso_pm_kit_122130_chicken_karaage_spicy_buldak', category: 'Kitchen', article: '122130', name: 'Chicken Karaage Spicy Buldak' },
  { id: 'nso_pm_kit_122129_chicken_karaage_smoky_bbq', category: 'Kitchen', article: '122129', name: 'Chicken Karaage Smoky BBQ' },
  { id: 'nso_pm_kit_119245_paket_nasi_karaage_spicy_mayo', category: 'Kitchen', article: '119245', name: 'Paket Nasi Karaage Spicy Mayo' },
  { id: 'nso_pm_kit_119256_paket_nasi_karaage_sambal_geprek', category: 'Kitchen', article: '119256', name: 'Paket Nasi Karaage Sambal Geprek' },
  { id: 'nso_pm_kit_122128_paket_nasi_karaage_spicy_buldak', category: 'Kitchen', article: '122128', name: 'Paket Nasi Karaage Spicy Buldak' },
  { id: 'nso_pm_kit_122127_paket_nasi_karaage_smoky_bbq', category: 'Kitchen', article: '122127', name: 'Paket Nasi Karaage Smoky BBQ' },
  { id: 'nso_pm_kit_121505_boneless_crispy_chicken_ala_carte', category: 'Kitchen', article: '121505', name: 'Boneless Crispy Chicken Ala Carte' },
  { id: 'nso_pm_kit_124541_boneless_crispy_chicken_bbq', category: 'Kitchen', article: '124541', name: 'Boneless Crispy Chicken BBQ' },
  { id: 'nso_pm_kit_124544_boneless_crispy_chicken_seaweed', category: 'Kitchen', article: '124544', name: 'Boneless Crispy Chicken Seaweed' },
  { id: 'nso_pm_kit_125677_paket_boneless_crispy_chicken', category: 'Kitchen', article: '125677', name: 'Paket Boneless Crispy Chicken' },
  { id: 'nso_pm_kit_125678_paket_boneless_crispy_chicken_bbq', category: 'Kitchen', article: '125678', name: 'Paket Boneless Crispy Chicken BBQ' },
  { id: 'nso_pm_kit_125909_paket_boneless_crispy_chicken_seawee', category: 'Kitchen', article: '125909', name: 'Paket Boneless Crispy Chicken Seaweed' },
  { id: 'nso_pm_kit_123330_roti_goreng_baso_sapi', category: 'Kitchen', article: '123330', name: 'Roti Goreng Baso Sapi' },
  { id: 'nso_pm_kit_123331_roti_goreng_spicy_bulgogi', category: 'Kitchen', article: '123331', name: 'Roti Goreng Spicy Bulgogi' },
  { id: 'nso_pm_kit_109474_tahu_pedas', category: 'Kitchen', article: '109474', name: 'Tahu Pedas' },
  { id: 'nso_pm_kit_109480_risoles_smoked', category: 'Kitchen', article: '109480', name: 'Risoles Smoked' },
  { id: 'nso_pm_kit_122028_korean_corn_sausage', category: 'Kitchen', article: '122028', name: 'Korean Corn Sausage' },
  { id: 'nso_pm_kit_122017_korean_corn_sausage_cheese_buldak', category: 'Kitchen', article: '122017', name: 'Korean Corn Sausage Cheese Buldak' },
  { id: 'nso_pm_kit_122019_korean_corn_sausage_bbq_mayo', category: 'Kitchen', article: '122019', name: 'Korean Corn Sausage BBQ Mayo' },
  { id: 'nso_pm_kit_122029_korean_corn_mozza', category: 'Kitchen', article: '122029', name: 'Korean Corn Mozza' },
  { id: 'nso_pm_kit_122020_korean_corn_mozza_cheese_buldak', category: 'Kitchen', article: '122020', name: 'Korean Corn Mozza Cheese Buldak' },
  { id: 'nso_pm_kit_122022_korean_corn_mozza_bbq_mayo', category: 'Kitchen', article: '122022', name: 'Korean Corn Mozza BBQ Mayo' },
  { id: 'nso_pm_kit_126567_siomay_ayam_udang_goreng_2_pcs', category: 'Kitchen', article: '126567', name: 'Siomay Ayam Udang Goreng - 2 PCS' },
  { id: 'nso_pm_kit_126568_siomay_ayam_udang_steam_2_pcs', category: 'Kitchen', article: '126568', name: 'Siomay Ayam Udang Steam - 2 PCS' },
  { id: 'nso_pm_kit_124483_siomay_ikan_bandung_2_pcs', category: 'Kitchen', article: '124483', name: 'Siomay Ikan Bandung - 2 PCS' },
  { id: 'nso_pm_kit_126706_paket_2_siomay_ikan_1_telur_rebus', category: 'Kitchen', article: '126706', name: 'Paket 2 Siomay Ikan + 1 Telur Rebus' },
  { id: 'nso_pm_kit_126433_telur_rebus', category: 'Kitchen', article: '126433', name: 'Telur Rebus' },
  { id: 'nso_pm_kit_114054_pao_salted_egg', category: 'Kitchen', article: '114054', name: 'Pao Salted Egg' },
  { id: 'nso_pm_kit_112066_pao_ayam_bbq', category: 'Kitchen', article: '112066', name: 'Pao Ayam BBQ' },
  { id: 'nso_pm_kit_121718_pao_klepon', category: 'Kitchen', article: '121718', name: 'Pao Klepon' },
  { id: 'nso_pm_kit_123328_pao_taro', category: 'Kitchen', article: '123328', name: 'Pao Taro' },
  { id: 'nso_pm_kit_118043_pao_ayam_kecap_besar', category: 'Kitchen', article: '118043', name: 'Pao Ayam Kecap Besar' },
  { id: 'nso_pm_kit_123329_pao_cokelat_besar', category: 'Kitchen', article: '123329', name: 'Pao Cokelat Besar' },
  { id: 'nso_pm_kit_102551_sosis_guling_beef_chili_mayo', category: 'Kitchen', article: '102551', name: 'Sosis Guling Beef Chili Mayo' },
  { id: 'nso_pm_kit_102553_sosis_guling_beef_bbq_mayo', category: 'Kitchen', article: '102553', name: 'Sosis Guling Beef BBQ Mayo' },
  { id: 'nso_pm_kit_122165_sosis_guling_beef_cheese_buldak', category: 'Kitchen', article: '122165', name: 'Sosis Guling Beef Cheese Buldak' },
  { id: 'nso_pm_kit_124483_ubi_cilembu', category: 'Kitchen', article: '124483', name: 'Ubi Cilembu' },
  { id: 'nso_pm_kit_126706_ubi_cheeselembu', category: 'Kitchen', article: '126706', name: 'Ubi Cheeselembu' },
  { id: 'nso_pm_kit_122343_paket_oden_combo_1', category: 'Kitchen', article: '122343', name: 'Paket Oden Combo 1' },
  { id: 'nso_pm_kit_122344_paket_oden_combo_2', category: 'Kitchen', article: '122344', name: 'Paket Oden Combo 2' },
  { id: 'nso_pm_kit_122345_paket_oden_combo_3', category: 'Kitchen', article: '122345', name: 'Paket Oden Combo 3' },
  { id: 'nso_pm_kit_126205_paket_oden_value_1', category: 'Kitchen', article: '126205', name: 'Paket Oden Value 1' },
  { id: 'nso_pm_kit_126206_paket_oden_value_2', category: 'Kitchen', article: '126206', name: 'Paket Oden Value 2' },
  { id: 'nso_pm_kit_121195_odeng', category: 'Kitchen', article: '121195', name: 'Odeng' },
  { id: 'nso_pm_kit_122628_spicy_odeng', category: 'Kitchen', article: '122628', name: 'Spicy Odeng' },
  { id: 'nso_pm_kit_121197_premium_sausage_roll', category: 'Kitchen', article: '121197', name: 'Premium Sausage Roll' },
  { id: 'nso_pm_kit_121187_chikuwa', category: 'Kitchen', article: '121187', name: 'Chikuwa' },
  { id: 'nso_pm_kit_121188_fried_fish_cake', category: 'Kitchen', article: '121188', name: 'Fried Fish Cake' },
  { id: 'nso_pm_kit_121193_spicy_satsumage', category: 'Kitchen', article: '121193', name: 'Spicy Satsumage' },
  { id: 'nso_pm_kit_121189_chicken_dumpling', category: 'Kitchen', article: '121189', name: 'Chicken Dumpling' },
  { id: 'nso_pm_kit_121190_lobster_ball', category: 'Kitchen', article: '121190', name: 'Lobster Ball' },
  { id: 'nso_pm_kit_121192_salmon_fish_cake', category: 'Kitchen', article: '121192', name: 'Salmon Fish Cake' },
  { id: 'nso_pm_kit_121194_baso_ikan', category: 'Kitchen', article: '121194', name: 'Baso Ikan' },
  { id: 'nso_pm_kit_121199_cheese_dumpling', category: 'Kitchen', article: '121199', name: 'Cheese Dumpling' },
  { id: 'nso_pm_kit_124005_udon_kuah_original', category: 'Kitchen', article: '124005', name: 'Udon Kuah Original' },
  { id: 'nso_pm_kit_124007_udon_kuah_spicy_laksa', category: 'Kitchen', article: '124007', name: 'Udon Kuah Spicy Laksa' },
  { id: 'nso_pm_kit_122453_tteokbokki', category: 'Kitchen', article: '122453', name: 'Tteokbokki' },
  { id: 'nso_pm_kit_122454_cheesebokki', category: 'Kitchen', article: '122454', name: 'Cheesebokki' },
  { id: 'nso_pm_kit_122455_rabokki', category: 'Kitchen', article: '122455', name: 'Rabokki' },
  { id: 'nso_pm_kit_116257_add_on_sambal_ijo', category: 'Kitchen', article: '116257', name: 'Add on Sambal Ijo' },
  { id: 'nso_pm_kit_121204_add_on_sambal_cobek', category: 'Kitchen', article: '121204', name: 'Add on Sambal Cobek' },
  { id: 'nso_pm_kit_123436_add_on_thai_sweet_chili', category: 'Kitchen', article: '123436', name: 'Add on Thai Sweet Chili' },
  { id: 'nso_pm_kit_122023_add_on_cheese_sauce', category: 'Kitchen', article: '122023', name: 'Add on Cheese Sauce' },
  { id: 'nso_pm_kit_125424_add_on_sambal_geprek', category: 'Kitchen', article: '125424', name: 'Add on Sambal Geprek' },
  { id: 'nso_pm_kit_122026_add_on_bbq_sauce', category: 'Kitchen', article: '122026', name: 'Add on BBQ Sauce' },
  { id: 'nso_pm_kit_123489_add_on_gulai_sauce', category: 'Kitchen', article: '123489', name: 'Add On Gulai Sauce' },
  { id: 'nso_pm_kit_122025_add_on_buldak_sauce', category: 'Kitchen', article: '122025', name: 'Add On Buldak Sauce' },
  { id: 'nso_pm_kit_501456_sfg_saus_gulai_gr', category: 'Kitchen', article: '501456', name: 'SFG - Saus Gulai (Gr)' },
  { id: 'nso_pm_kit_501145_sfg_sambal_ijo_gr', category: 'Kitchen', article: '501145', name: 'SFG - Sambal Ijo (Gr)' },
  { id: 'nso_pm_kit_501200_sfg_sambal_cobek_gr', category: 'Kitchen', article: '501200', name: 'SFG - Sambal Cobek (Gr)' },
  { id: 'nso_pm_kit_501146_sfg_sambal_geprek_gr', category: 'Kitchen', article: '501146', name: 'SFG - Sambal Geprek (Gr)' },
  { id: 'nso_pm_kit_605728_sfg_saus_aku_pcs', category: 'Kitchen', article: '605728', name: 'SFG - Saus aku (PCS)' },
  { id: 'nso_pm_kit_501410_sfg_thai_chili_sauce_gr', category: 'Kitchen', article: '501410', name: 'SFG - Thai Chili Sauce (Gr)' },
  { id: 'nso_pm_kit_501330_sfg_saus_cheese_gr', category: 'Kitchen', article: '501330', name: 'SFG - Saus Cheese (Gr)' },
  { id: 'nso_pm_kit_605226_sfg_saus_bbq_gr', category: 'Kitchen', article: '605226', name: 'SFG - Saus BBQ (Gr)' },
  { id: 'nso_pm_kit_501257_sfg_saus_buldak_gr', category: 'Kitchen', article: '501257', name: 'SFG - Saus Buldak (Gr)' },
  { id: 'nso_pm_kit_501345_sfg_saus_oden_pcs', category: 'Kitchen', article: '501345', name: 'SFG - Saus Oden (PCS)' },
  { id: 'nso_pm_kit_501492_sfg_saus_tteokbokki_pcs', category: 'Kitchen', article: '501492', name: 'SFG - Saus Tteokbokki (PCS)' },
  { id: 'nso_pm_kit_605962_sauce_tray_35ml', category: 'Kitchen', article: '605962', name: 'Sauce Tray 35ml' },
  { id: 'nso_pm_gro_000000_grocery_wings', category: 'Grocery', article: '000000', name: 'Grocery Wings' },
];

export function findProductMaster(master: ProductMasterItem[] | undefined, productName: string) {
  const normalized = normalizeProductName(productName);
  if (!normalized) return undefined;
  return (master ?? DEFAULT_PRODUCT_MASTER).find(
    (item) => normalizeProductName(item.name) === normalized
  );
}
