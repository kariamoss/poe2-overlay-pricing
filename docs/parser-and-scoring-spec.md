# Spécification Parser, Scoring & Pseudo-Mods (PoE Overlay II `v1.76.0`)

> Extrait de `6584.bundle.js` (modules `61465` et `64012`, dépendances `57341`, `81020`, `29924`, `18894`) et `3629.bundle.js` (`./stats-en.json`, module `73308` via chunk `57502`).

---

## 1. Règles exactes de `modRanking` (`61465` `e5` & `e3` + sélection `64012` `K`)

### 1.1 Périmètre d'exécution
- Exécuté par l'enrichisseur `type = "modRanking"` (`class e5`) lors de `tr(item)` (`61465.r`).
- **Exclusions immédiates** :
  - `item.extended?.mods` absent
  - objet Unique / Foil / RunicUnique / RunicFoil (`ej.s(frameTypeId) === true`)
  - catégorie commençant par `"map"` (`item.category.startsWith(eV.m.Map)`)
- **Sections scorées (`e4`)** : uniquement `explicit`, `desecrated`, `crafted` (et non `implicit`, `enchant`, `rune`, `fractured`, `skill`, `utility`, `mutated`). Les `pseudoMods` peuvent ensuite propager le meilleur `ranking` de leurs mods sources vers eux-mêmes ou vers une propriété cible (`syncPropertyRanking`).

### 1.2 Table des poids par catégorie d'item (`e3`)

Groupes mutualisés :
- **`eZ` (Armes d'attaque)** : `Damage: 3`, `Critical: 3`, `Attack: 2`, `Elemental: 2`, `Physical: 2`, `Caster: 2`, `Speed: 2`, `Life: 1`, `Mana: -1`, `Defences: -1`, `Minion: -2`
- **`e0` (Armes & Focus Caster)** : `Caster: 3`, `Critical: 3`, `Elemental: 2`, `Life: 1`, `Defences: 1`, `Mana: -1`, `Attack: -2`, `Minion: -2`
- **`e1` (Boucliers)** : `Defences: 3`, `Resistance: 3`, `Life: 2`, `Attribute: 2`, `Mana: 1`, `Critical: -1`, `Attack: -1`, `Minion: -2`
- **`e2` (Armures génériques, Ceintures, Flacons)** : `Resistance: 3`, `Attribute: 2`, `Life: 2`, `Defences: 2`, `Mana: -1`, `Critical: -1`, `Minion: -2`

Mapping complet `e3[category]` :

| Catégories (`3884/57341`) | Poids des tags (`tags`) |
|---|---|
| `weapon.bow`, `weapon.claw`, `weapon.crossbow`, `weapon.flail`, `weapon.oneaxe`, `weapon.onemace`, `weapon.onesword`, `weapon.spear`, `weapon.twoaxe`, `weapon.twomace`, `weapon.twosword`, `weapon.talisman` | **`eZ`** |
| `weapon.dagger`, `weapon.rod`, `weapon.staff`, `weapon.wand`, `weapon.warstaff`, `armour.focus` | **`e0`** |
| `weapon.sceptre` | `Minion: 3, Aura: 3, Damage: 2, Resistance: 2, Attribute: 1, Mana: -1, Attack: -2` |
| `armour.shield`, `armour.buckler` | **`e1`** |
| `armour.chest`, `armour.helmet`, `accessory.belt`, `flask` | **`e2`** |
| `armour.boots` | `Speed: 3, Resistance: 2, Life: 2, Defences: 2, Attribute: 1, Mana: -1, Minion: -2, Caster: -2` |
| `armour.gloves` | `Damage: 3, Attack: 3, Elemental: 2, Critical: 2, Speed: 2, Life: 1, Resistance: 1, Defences: 1, Mana: -1, Minion: -2` |
| `armour.quiver` | `Damage: 3, Critical: 3, Attack: 2, Elemental: 2, Speed: 2, Life: 2, Resistance: 1, Mana: -1, Minion: -2` |
| `accessory.amulet` | `Gem: 3, Damage: 3, Critical: 2, Resistance: 2, Defences: 2, Attribute: 1, Mana: -1` |
| `accessory.ring` | `Resistance: 3, Life: 3, Attribute: 2, Critical: 2, Damage: 2, Speed: 1, Mana: -1, Minion: -2` |
| `jewel` | `Damage: 3, Critical: 3, Resistance: 2, Life: 2, Attribute: 2, Attack: 1, Speed: 1, Mana: -1, Minion: -1` |
| `currency`, `currency.omen`, `gem.activegem`, `gem.supportgem`, `heistequipment`, `heistmission.contract`, `heistmission.blueprint`, `map*`, `memoryline`, `sanctum.relic` | `undefined` → fallback `{ tags: {} }` |

### 1.3 Formule de score d'un mod (`getModRanking`)

Si `mod.enriched` est absent, `score = 0`. Sinon, `score` est la somme de **4 composantes** :

1. **Tier (`enriched.tier`) — max `2.0`** :
   - Si `tier.count > 0` et `tier.max > 0` (avec `current = 1` pour meilleur tier, `count` pour pire tier) :
     $$\text{score}_{\text{tier}} = \frac{\text{count} - \text{current} + 1}{\text{count} - \text{max} + 1} \times 2$$
   - Sinon (`non-tier`, ex. pas de décorateurs `Ctrl+Alt+C` ou tier inconnu) : **`+1.0`**.

2. **Tags (`enriched.tags`) — `computeTagsExplanation`** :
   - Note : en PoE Overlay II, `enriched.tags` n'est peuplé que lorsque le texte copié inclut les décorateurs avancés `{ ... }` (`Ctrl+Alt+C`, parsés par `tL.parse` depuis la liste `eK.o` et `"Crafted"`).
   - Associe `weight = categoryTags[tag] ?? 0` à chaque tag du mod, trie par `weight` décroissant, puis applique les facteurs **`[0.75, 0.5, 0.25]`** aux 3 premiers tags :
     $$\text{score}_{\text{tags}} = \sum_{i=0}^{\min(2, n-1)} w_i \cdot [0.75,\; 0.5,\; 0.25]_i$$
   - **Bonus mono-tag** : si le mod possède exactement **1 tag** et `weight >= 2`, ajoute **`+0.5`** (`tags[0].score += 0.5`). Un tag unique de poids `3` atteint donc `3 * 0.75 + 0.5 = 2.75`.

3. **Roll (`enriched.roll`) — max `0.5`** :
   - `roll.percentage` est la moyenne des rolls normalisés `(value - min) / (max - min)` sur les magnitudes numériques.
   - Si `roll.min !== roll.max` : **`+0.5 * roll.percentage`** (`type: "roll"`).
   - Si `roll.min === roll.max` : **`+0.25`** (`type: "non-roll"`).

4. **Bonus / malus statiques par `magnitude.id` (`split(" ")[0]`)** :
   - Pour chaque entrée dans `mod.magnitudes` :
     - **`+3.0`** : `melee_skill_gem_level_+`, `projectile_skill_gem_level_+`, `trap_skill_gem_level_+`, `local_spirit`
     - **`+2.0`** : `local_spirit_+%`, `local_jewel_display_radius_change`, `base_item_found_rarity_+%`
     - **`+0.5`** : `local_energy_shield`, `local_energy_shield_+%`
     - **`-2.0`** : `base_life_regeneration_rate_per_minute`

5. **Normalisation & sélection automatique dans les requêtes (`64012` `K`)** :
   - Normalisation relative : `mod.enriched.ranking.normalized = score / Math.max(...allScores, 1)`.
   - Sélection pour `selectRanked: true` (profil *Quick Price* `nomods`, ou propriétés si `props.selectRanked`) :
     1. Collecte toutes les propriétés (`properties`, `requirements`, `additionalProperties`) ayant `enriched.ranking` et tous les mods non cachés (`!enriched.hidden`) de `extended.mods` ayant `enriched.ranking`.
     2. Filtre **`score >= 3`** et trie par `score` décroissant.
     3. Retient au maximum **4 éléments** au total, en limitant à **2 maximum** les mods marqués `enriched.weightedSum === true`.

---

## 2. `pseudoMods` locaux (`61465` `e6` / `tt`) & groupes `weight2` (`64012` `R`)

### 2.1 Règles d'agrégation (`e6` & `pseudoMods` enricher)
- **Extraction (`e6(mods, hash, indices)`)** :
  - Parcourt les mods d'une section ayant `magnitude.hash === hash`, applique la correction de valeur `ej.Z` (`negate`: `-v`, `negate_flipped`: garde signe / inverse bornes `[max, min]`, `flipped`: `-v` et inverse bornes, `multiply_by_ten`: `v / 10`), ignore les stats `e9` (corrupted blood barrier) et compte les occurrences `mages_legacy_index` (`e7`).
  - Sur `pseudo.*`, agrège plusieurs lignes identiques par `v >= 0 ? Math.max(acc, v) : Math.min(acc, v)` ; sur les autres types, par somme `acc + v`.
- **Calcul (`applyPseudoModifiers` sur `tt`)** :
  - Exclut la section `fractured` et tout hash `sanctum.*`.
  - Si l'item est Unique/Foil (`ej.s`), ne calcule que les entrées avec `allowsUniqueItems: true`.
  - Champs de contrôle :
    - `type: te.Addition2Every1 (0)` : ajoute `2 * value` (1 attribut → +2 vie/mana en PoE2).
    - `type: te.Multiply (1)` : ajoute `Math.floor(sum(acc) * (value / 100))` (implémenté dans `applyModifierValues`, non utilisé dans `tt`).
    - `required: true` : annule le pseudo-mod si ce modificateur source est absent.
    - `count` : nombre minimal d'occurrences sources cumulées (ex. `count: 2` sur `all_attributes` ou `resist_all_elements`, ou `count: 99` sur `pseudo_increased_*_damage` pour empêcher leur promotion isolée tout en permettant leur réutilisation interne).
    - `weightedSum: true` : si le réglage `enableWeightedSumMods` est faux, le pseudo-mod est marqué `hidden: true`.
    - `property` : au lieu d'être poussé dans `extended.mods.pseudo`, synchronise son meilleur `ranking` sur `properties[property]` (`syncPropertyRanking`).
    - Lorsque le pseudo-mod résultant n'est pas `hidden`, tous ses mods sources sont marqués `enriched.hidden = true` avec `enriched.merged.explanations`.

### 2.2 Catalogue complet des pseudo-mods calculés localement (`tt`, 44 entrées + 5 d'affixes)

#### A. Pseudo-mods de combat, attributs, résistances et dégâts (29 entrées dans `tt`)

| ID (`pseudo.<id>`) | Sources agrégées (`id`) & règles | `allowsUnique` | `hidden` | `weightedSum` | `weight2` (`R`) |
|---|---|:---:|:---:|:---:|:---:|
| `pseudo_total_strength` | `additional_strength`, `additional_strength_and_intelligence`, `additional_strength_and_dexterity`, `additional_all_attributes` (`count:2`) | Oui | Oui | — | — |
| `pseudo_total_dexterity` | `additional_dexterity`, `additional_strength_and_dexterity`, `additional_dexterity_and_intelligence`, `additional_all_attributes` (`count:2`) | Oui | Oui | — | — |
| `pseudo_total_intelligence` | `additional_intelligence`, `additional_strength_and_intelligence`, `additional_dexterity_and_intelligence`, `additional_all_attributes` (`count:2`) | Oui | Oui | — | — |
| `pseudo_total_attributes` | `pseudo_total_strength` + `pseudo_total_dexterity` + `pseudo_total_intelligence` | Oui | — | — | — |
| `pseudo_total_life` | `base_maximum_life` + `pseudo_total_strength` (`Addition2Every1`, `count:2`) | Oui | — | — | — |
| `pseudo_total_mana` | `base_maximum_mana` + `pseudo_total_intelligence` (`Addition2Every1`, `count:2`) | Oui | — | — | — |
| `pseudo_total_fire_resistance` | `base_fire_damage_resistance_%`, `base_resist_all_elements_%` (`count:2`), `fire_and_chaos_damage_resistance_%` | Oui | Oui | — | — |
| `pseudo_total_cold_resistance` | `base_cold_damage_resistance_%`, `base_resist_all_elements_%` (`count:2`), `cold_and_chaos_damage_resistance_%` | Oui | Oui | — | — |
| `pseudo_total_lightning_resistance` | `base_lightning_damage_resistance_%`, `base_resist_all_elements_%` (`count:2`), `lightning_and_chaos_damage_resistance_%` | Oui | Oui | — | — |
| `pseudo_total_elemental_resistance` | `pseudo_total_fire_resistance` + `pseudo_total_lightning_resistance` + `pseudo_total_cold_resistance` | Oui | — | — | — |
| `pseudo_total_chaos_resistance` | `base_chaos_damage_resistance_%`, `fire_and_chaos_damage_resistance_%`, `lightning_and_chaos_damage_resistance_%`, `cold_and_chaos_damage_resistance_%` | Oui | — | — | — |
| `pseudo_increased_movement_speed` | `base_movement_velocity_+%` | — | — | — | — |
| `pseudo_increased_item_found_rarity` | `base_item_found_rarity_+%` | Oui | — | Oui | **Oui** |
| `pseudo_adds_physical_damage_to_attacks` | `attack_minimum_added_physical_damage attack_maximum_added_physical_damage` | — | — | Oui | **Oui** |
| `pseudo_adds_elemental_damage_to_attacks` | `attack_min/max_added_{fire,cold,lightning}_damage` | — | — | Oui | **Oui** |
| `pseudo_adds_damage_to_attacks` | `pseudo_adds_physical_damage_to_attacks`, `pseudo_adds_elemental_damage_to_attacks`, `attack_min/max_added_chaos_damage` (`required`) | — | — | Oui | **Oui** |
| `pseudo_adds_physical_damage_to_allies_in_presence` | `allies_in_presence_attack_minimum_added_physical_damage allies_in_presence_attack_maximum_added_physical_damage` | — | — | Oui | **Oui** |
| `pseudo_adds_elemental_damage_to_allies_in_presence` | `allies_in_presence_attack_min/max_added_{fire,cold,lightning}_damage` | — | — | Oui | **Oui** |
| `pseudo_adds_damage_to_allies_in_presence` | `pseudo_adds_physical_damage_to_allies_in_presence`, `pseudo_adds_elemental_damage_to_allies_in_presence`, `allies_in_presence_attack_min/max_added_chaos_damage` (`required`) | — | — | Oui | **Oui** |
| `pseudo_increased_fire_damage` | `elemental_damage_+%`, `fire_damage_+%` (`required`), `count: 99` | — | — | — | — |
| `pseudo_increased_cold_damage` | `elemental_damage_+%`, `cold_damage_+%` (`required`), `count: 99` | — | — | — | — |
| `pseudo_increased_lightning_damage` | `elemental_damage_+%`, `lightning_damage_+%` (`required`), `count: 99` | — | — | — | — |
| `pseudo_increased_fire_spell_damage` | `pseudo_increased_fire_damage` (`required`), `spell_damage_+%` | — | Oui | Oui | **Oui** |
| `pseudo_increased_cold_spell_damage` | `pseudo_increased_cold_damage` (`required`), `spell_damage_+%` | — | Oui | Oui | **Oui** |
| `pseudo_increased_lightning_spell_damage` | `pseudo_increased_lightning_damage` (`required`), `spell_damage_+%` | — | Oui | Oui | **Oui** |
| `pseudo_increased_elemental_spell_damage` | `pseudo_increased_{fire,cold,lightning}_spell_damage` | — | — | Oui | **Oui** |
| `pseudo_increased_chaos_damage` | `chaos_damage_+%` (`required`), `count: 99` | — | — | — | — |
| `pseudo_increased_chaos_spell_damage` | `pseudo_increased_chaos_damage` (`required`), `spell_damage_+%` | — | — | Oui | **Oui** |
| `pseudo_increased_spell_damage` | `pseudo_increased_elemental_spell_damage` (`required`), `pseudo_increased_chaos_spell_damage` (`required`) | — | Oui | Oui | **Oui** |

#### B. Pseudo-mods rattachés à une propriété d'item (`property: eH.l.*`, 15 entrées dans `tt`)
Ces entrées propagent leur `ranking` vers la propriété cible (et masquent les mods locaux correspondants s'ils contribuent à la statistique d'équipement) :
- `pseudo_increased_local_attack_speed` → `AttacksPerSecond` (`local_attack_speed_+%`)
- `pseudo_total_local_critical_strike_chance` → `CricticalStrikeChance` (`local_critical_strike_chance`)
- `pseudo_total_local_physical_damage` → `PDPS` (`local_minimum_added_physical_damage local_maximum_added_physical_damage`)
- `pseudo_increased_local_physical_damage` → `PDPS` (`local_physical_damage_+% local_weapon_no_physical_damage`)
- `pseudo_total_local_elemental_damage` → `EDPS` (`local_min/max_added_{fire,cold,lightning}_damage`)
- `pseudo_total_local_armour` → `Armour` (`local_base_physical_damage_reduction_rating`)
- `pseudo_increased_local_armour` → `Armour` (`local_physical_damage_reduction_rating_+%`, `local_armour_and_evasion_+%`, `local_armour_and_energy_shield_+%`, `local_armour_and_evasion_and_energy_shield_+%`)
- `pseudo_total_local_evasion` → `EvasionRating` (`local_base_evasion_rating`)
- `pseudo_increased_local_evasion` → `EvasionRating` (`local_evasion_rating_+%`, `local_armour_and_evasion_+%`, `local_evasion_and_energy_shield_+%`, `local_armour_and_evasion_and_energy_shield_+%`)
- `pseudo_total_local_energy_shield` → `EnergyShield` (`local_energy_shield`)
- `pseudo_increased_local_energy_shield` → `EnergyShield` (`local_energy_shield_+%`, `local_armour_and_energy_shield_+%`, `local_evasion_and_energy_shield_+%`, `local_armour_and_evasion_and_energy_shield_+%`)
- `pseudo_total_local_ward` → `Ward` (`base_maximum_ward`)
- `pseudo_increased_local_ward` → `Ward` (`local_ward_+%`)
- `pseudo_total_local_spirit` → `Spirit` (`local_spirit`)
- `pseudo_increased_local_spirit` → `Spirit` (`local_spirit_+%`)

*(Total exact dans `tt` : `15` entrées `property` + `29` entrées de combat/défenses = **44 entrées**, auxquelles s'ajoutent les **5 pseudo-mods d'affixes** générés par `enrichWithAffixes` sur les items identifiés non uniques : `pseudo_number_of_affix_mods`, `pseudo_number_of_crafted_mods`, `pseudo_number_of_empty_suffix_mods`, `pseudo_number_of_empty_prefix_mods`, `pseudo_number_of_empty_affix_mods`, plus `pseudo_number_of_unrevealed_{prefix,suffix,}_mods` générés par le processeur `Desecrated`.)*

### 2.3 Mapping vers les groupes `weight2` (`R` & `V` dans `64012`)

Lors de la sérialisation d'une requête trade (`V(request)` dans `64012`), tout filtre dont l'`id` est clé de `R` est extrait du bloc `stats[0]` (`type: "and"`) et converti en un groupe **`{ type: "weight2", filters: [{ id, value: { weight: 1 }, disabled }], value: { min, max } }`** (tous les poids valent `1`, via `p.K("weight2", R[id], disabled)`).

| Clé `R` (`pseudo.*`) | Hashes trade2 inclus (`weight = 1` chacun) |
|---|---|
| `pseudo.pseudo_adds_physical_damage_to_attacks` | `explicit.stat_3032590688`, `implicit.stat_3032590688` |
| `pseudo.pseudo_adds_elemental_damage_to_attacks` | `explicit.stat_1573130764`, `implicit.stat_1573130764`, `explicit.stat_4067062424`, `explicit.stat_1754445556`, `implicit.stat_1754445556` |
| `pseudo.pseudo_adds_damage_to_attacks` | *[phys + elem ci-dessus]* + `explicit.stat_674553446` |
| `pseudo.pseudo_adds_physical_damage_to_allies_in_presence` | `explicit.stat_1574590649` |
| `pseudo.pseudo_adds_elemental_damage_to_allies_in_presence` | `explicit.stat_849987426`, `explicit.stat_2347036682`, `explicit.stat_2854751904` |
| `pseudo.pseudo_adds_damage_to_allies_in_presence` | *[phys + elem ci-dessus]* + `explicit.stat_262946222` |
| `pseudo.pseudo_increased_fire_spell_damage` | `explicit.stat_3141070085`, `explicit.stat_3962278098`, `explicit.stat_2974417149`, `enchant.stat_2974417149` |
| `pseudo.pseudo_increased_cold_spell_damage` | `explicit.stat_3141070085`, `explicit.stat_3291658075`, `explicit.stat_2974417149`, `enchant.stat_2974417149` |
| `pseudo.pseudo_increased_lightning_spell_damage` | `explicit.stat_3141070085`, `explicit.stat_2231156303`, `implicit.stat_2231156303`, `explicit.stat_2974417149`, `enchant.stat_2974417149` |
| `pseudo.pseudo_increased_elemental_spell_damage` | `explicit.stat_3141070085`, `explicit.stat_3962278098`, `explicit.stat_3291658075`, `explicit.stat_2231156303`, `implicit.stat_2231156303`, `explicit.stat_2974417149`, `enchant.stat_2974417149` |
| `pseudo.pseudo_increased_chaos_spell_damage` | `explicit.stat_736967255`, `implicit.stat_736967255`, `explicit.stat_2974417149`, `enchant.stat_2974417149` |
| `pseudo.pseudo_increased_spell_damage` | *[elemental_spell + chaos_spell ci-dessus]* (`stat_3141070085`, `3962278098`, `3291658075`, `2231156303` [exp/imp], `736967255` [exp/imp], `2974417149` [exp/ench]) |
| `pseudo.pseudo_increased_item_found_rarity` | `explicit.stat_3917489142`, `implicit.stat_3917489142`, `enchant.stat_3917489142` |

---

## 3. Schéma JSON de `stats-en.json` (`3629.bundle.js` / `57502`) & reconstruction depuis `/api/trade2/data/stats`

### 3.1 Structure top-level et catégories (`stats-en.json`)
Objet JSON indexé par **8 catégories de mods** :
- `explicit` (`5091` templates), `desecrated` (`1347`), `crafted` (`1280`), `enchant` (`1172`), `augment` (`881`), `skill` (`414`), `implicit` (`400`), `sanctum` (`109`).
- Correspondance au parsing (`tX.search`) : `fractured`, `mutated`, `explicit_desecrated` et `crafted` interrogent aussi la table `explicit` ; `rune` interroge `augment`.

### 3.2 Schéma exact d'une entrée dans une catégorie

```ts
type StatsLocaleFile = Record<StatCategory, Record<RegexTemplateKey, StatTemplateEntry>>;

interface StatTemplateEntry {
  /** Sous-chaîne fixe discriminante testée via content.includes(literal) avant RegExp.exec() */
  literal: string;
  /** Variantes candidates partageant le même texte d'affichage regex */
  variants: StatVariant[];
}

interface StatVariant {
  desc: {
    /** 1..N IDs internes GGPK séparés par des espaces (corrélés aux captures g{i}i1) */
    id: string;
    values: Array<{
      min: number | null;
      max: number | null;
      negated?: boolean;
      /** Ex. "negate", "flipped", "negate_flipped", "multiply_by_ten", "specific_skill", "mages_legacy_index", ... */
      mod?: string;
      /** Nom interne d'entité cible (ex. "SkillGemCastOnElementalAilment") */
      ref?: string;
    }>;
  };
  /** Clés = hashes trade2 (<prefix>.stat_<id> ou <prefix>.stat_<id>|<optionId>); valeur = "" en PoE2 v1.76 */
  values: Record<string, string>;
  /** Texte de référence pour la désambiguïsation par similarité (compareTwoStrings) */
  text: string;
  /** Libellé contextuel optionnel (ex. "Maps") */
  variant?: string;
}
```

### 3.3 Exemples représentatifs observés dans `stats-en.json`

```json
{
  "(?<g0i1>\\S+)% increased Rarity of Items found\nYour other Modifiers to Rarity of Items found do not apply": {
    "variants": [
      {
        "desc": {
          "id": "unique_body_armour_item_rarity_only_+%",
          "values": [{ "min": 1, "max": null }]
        },
        "values": {
          "explicit.stat_1602191394": "",
          "explicit.stat_2261942307": ""
        },
        "text": "#% increased Rarity of Items found\nYour other Modifiers to Rarity of Items found do not apply"
      }
    ],
    "literal": "Your other Modifiers"
  },
  "Glorifying the defilement of (?<g1i1>\\S+) souls in tribute to Amanamu\\(Amanamu-Ulaman\\)\nPassives in radius are Conquered by the Abyssals\nDesecration makes this item unstable": {
    "variants": [
      {
        "desc": {
          "id": "local_unique_jewel_alternate_tree_version local_unique_jewel_alternate_tree_seed local_unique_jewel_alternate_tree_keystone local_unique_jewel_alternate_tree_internal_revision",
          "values": [
            { "min": 7, "max": 7 },
            { "min": null, "max": null },
            { "min": 1, "max": 1 },
            { "min": null, "max": null }
          ]
        },
        "values": { "explicit.stat_3418580811|24": "" },
        "text": "Glorifying the defilement of # souls in tribute to Amanamu\nPassives in radius are Conquered by the Abyssals\nDesecration makes this item unstable"
      }
    ],
    "literal": "tribute to Amanamu"
  }
}
```

### 3.4 Mécanisme de compilation et comparaison avec `/api/trade2/data/stats`

- **Compilation runtime dans `tX.search`** :
  1. Filtre rapide par `section.content.includes(entry.literal)`.
  2. Transforme la clé `RegexTemplateKey` en `RegExp('^' + key.split('\n').map(trim).join(`(${escapedKeyword})?\n`) + `${escapedKeyword}$`, 'm')`, ce qui permet d'accepter les suffixes `(implicit)`, `(enchant)`, `(desecrated)`, `(rune)` en fin de ligne.
  3. Extrait `groups["g" + i + "i1"]` pour chaque valeur `i` de `desc.values` (regex `(?<value>...)(?<min>...)-(?<max>...)` pour supporter les plages `Ctrl+Alt+C`), applique les éventuels `mod` (`ej.Z`) et associe tous les hashes de `variant.values`.
  4. Lorsque plusieurs lignes produisent plusieurs variantes sous une même clé, `tN.apply` choisit celle maximisant `compareTwoStrings(variant.text, matchedText) + boost[desc.id]`.
- **Ce que fournit `/api/trade2/data/stats` vs ce qui manque pour reconstruire un parser équivalent** :
  - **Directement dérivable de `/api/trade2/data/stats`** :
    - Catégories (`explicit`, `implicit`, `enchant`, `rune`, `desecrated`, `sanctum`, `skill`, `crafted`) et hashes trade2 complets (`<prefix>.stat_<id>`).
    - Transformation de `entry.text` (échappement regex des caractères spéciaux + remplacement des `#` / `[A|B]` par `(?<g{i}i1>\S+)`).
    - Expansion des stats à choix (`entry.option.options[]`) en entrées distinctes `<prefix>.stat_<id>|<option.id>` avec le texte d'option substitué dans la regex.
    - Calcul hors-ligne d'une sous-chaîne fixe optimale `literal` (ex. plus long segment littéral constant entre placeholders).
  - **Absent de `/api/trade2/data/stats` (nécessite GGPK / RePoE ou heuristique propre)** :
    - Les **`desc.id` internes** (`base_maximum_life`, `local_energy_shield`, etc.) utilisés par `modRanking` (`e5`), `modTiering` (`eJ`) et `pseudoMods` (`tt`).
    - Les transformations de signe/échelle **`desc.values[].mod`** (`negate`, `flipped`, `negate_flipped`, `multiply_by_ten`) et les références `specific_skill` (`ref`).
    - Les **templates multi-stats fusionnés** (une ligne en jeu correspondant à plusieurs IDs trade2 dans `variant.values`, ou un stat multi-lignes avec description composée).
