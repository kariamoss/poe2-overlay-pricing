# Rapport de calibration méta PoE2 — Conquerors of Wraeclast

- **Généré le** : `2026-12-15T13:02:54.327Z`
- **Paramètres** : `alpha=0.4`, `minSupport=6` (adaptatif `max(5, round(8%))`), `epsilon=0.05`, max 1 item/vendeur
- **Fenêtres prix** : Haut de gamme `3–25 div` vs Bas de gamme `1–5 ex` (`securable`, `mirrored: false`, `1day/3days`, `indexed: desc`, `iLvl >= 78`)
- **Échantillon effectif post-déduplication** : 1520 items haut de gamme, 1520 items bas de gamme (18 slots)

## Vue d’ensemble par slot

| Slot | Échantillon retenu (post-dédup) | minSup | Hits High | Hits Low | Stats | En hausse (↑) | En baisse (↓) |
| --- | --- | ---: | ---: | ---: | ---: | --- | --- |
| `weapon.bow` | 80H / 80L | 6 | 5365 | 1105 | 27 | Companions have #% increased Attack Speed (+2.54) | Targets can be affected by # of your Poisons at the same time (-1.30) |
| `weapon.crossbow` | 80H / 80L | 6 | 4142 | 946 | 33 | # to Level of all Attack Skills (+2.82) | #% increased Cooldown Recovery Rate for Grenade Skills (-1.78) |
| `weapon.wand` | 80H / 80L | 6 | 4053 | 1240 | 28 | # to Level of all Chaos Spell Skills (+1.40) | — |
| `weapon.staff` | 80H / 80L | 6 | 7271 | 1244 | 28 | Gain #% of Elemental Damage as Extra Cold Damage (+1.70) | — |
| `weapon.sceptre` | 80H / 80L | 6 | 3636 | 856 | 21 | # to Level of all Minion Skills (+1.60) | — |
| `armour.chest` | 80H / 80L | 6 | 10000 | 6668 | 29 | #% increased Evasion and Energy Shield (+1.57) | # to # Physical Thorns damage (-1.90) |
| `armour.helmet` | 80H / 80L | 6 | 10000 | 7144 | 26 | # to maximum Energy Shield (Local) (+2.14) | #% increased Armour and Energy Shield (-1.18) |
| `armour.boots` | 80H / 80L | 6 | 10000 | 5064 | 28 | #% increased Evasion and Energy Shield (+1.07) | # Life Regeneration per second (-1.21) |
| `armour.gloves` | 80H / 80L | 6 | 10000 | 4665 | 34 | #% increased Armour (Local) (+1.67) | #% increased Armour and Energy Shield (-0.03) |
| `armour.shield` | 80H / 80L | 6 | 2306 | 209 | 17 | #% of Armour also applies to Elemental Damage (+1.53) | # to # Physical Thorns damage (-0.74) |
| `armour.quiver` | 80H / 80L | 6 | 5864 | 1419 | 19 | # to Level of all Projectile Skills (+1.45) | #% increased Accuracy Rating (-0.52) |
| `accessory.amulet` | 80H / 80L | 6 | 10000 | 3480 | 34 | # to Level of all Projectile Skills (+2.06) | — |
| `accessory.ring` | 80H / 80L | 6 | 10000 | 3360 | 30 | #% to all Elemental Resistances (+1.07) | # Life Regeneration per second (-0.81) |
| `accessory.belt` | 80H / 80L | 6 | 6564 | 1769 | 26 | #% to Chaos Resistance (+1.60) | # Life Regeneration per second (-2.11) |
| `jewel` | 80H / 80L | 6 | 8839 | 4973 | 31 | #% increased Elemental Damage (+1.39) | #% increased Accuracy Rating (-1.30) |
| `map.tablet` | 80H / 80L | 4 | 10000 | 3480 | 17 | Map has #% increased chance to contain Essences (+1.04) | Monsters from Verisium Remnants drop #% increased Verisium (-1.70) |
| `sanctum.relic` | 80H / 80L | 4 | 988 | 3116 | 19 | #% to Honour Resistance (+3.21) | Restore # Honour on killing a Boss (-1.41) |
| `flask.charm` | 80H / 80L | 6 | 925 | 4818 | 23 | Used when you become Frozen (+2.50) | Used when you take Fire damage from a Hit (-1.61) |

## weapon.bow

Échantillon retenu : **80H / 80L** (hits: 5365H / 1105L) — `minSupport=6`, 27 stats éligibles.

### En hausse — Stars de la méta (Top 5, score > 0)

| Stat | Famille | High | Low | Médiane H/L | Score (Lift + Mag) | Prior → Nouveau |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| Companions have #% increased Attack Speed (`stat_666077204`) | Speed, Attack | 25 (31%) | 0 (0%) | — | +2.54 | 0.00 → **0.86** (+0.86) |
| # to Level of all Attack Skills (`stat_3035140377`) | Gem, Attack | 17 (21%) | 0 (0%) | — | +2.13 | 0.00 → **0.88** (+0.88) |
| #% increased Attack Speed (Local) (`stat_210067635`) | Speed, Attack | 48 (60%) | 9 (11%) | 15.0 / 16.0 | +1.78 | 0.00 → **0.48** (+0.48) |
| #% increased Physical Damage (`stat_1509134228`) | Physical, Damage | 60 (75%) | 33 (41%) | 129.0 / 78.0 | +1.17 | 0.00 → **0.33** (+0.33) |
| Adds # to # Physical Damage (`stat_1940865751`) | Physical, Damage | 62 (78%) | 37 (46%) | 27.0 / 20.0 | +0.89 | 0.00 → **0.25** (+0.25) |

### En baisse — Stats dévalorisées (Top 3, score < 0)

| Stat | Famille | High | Low | Médiane H/L | Score | Prior → Nouveau |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| Targets can be affected by # of your Poisons at the same time (`stat_1755296234`) | — | 0 (0%) | 7 (9%) | — | -1.30 | 0.00 → **-0.44** (-0.44) |

### Ajustements `slotTagWeights`

| Tag | Prior | Mesuré | Final | Delta |
| --- | ---: | ---: | ---: | ---: |
| Speed | 2.00 | 1.71 | **2.85** | +0.85 |
| Gem | 0.00 | 0.74 | **0.37** | +0.37 |
| Physical | 2.00 | 0.66 | **2.33** | +0.33 |
| Attack | 2.00 | 0.50 | **2.25** | +0.25 |
| Damage | 3.00 | 0.40 | **3.20** | +0.20 |
| Elemental | 2.00 | 0.13 | **2.06** | +0.06 |
| Mana | -1.00 | -0.09 | **-1.04** | -0.04 |
| Life | 1.00 | -0.08 | **0.96** | -0.04 |
| Critical | 3.00 | -0.02 | **2.99** | -0.01 |

## weapon.crossbow

Échantillon retenu : **80H / 80L** (hits: 4142H / 946L) — `minSupport=6`, 33 stats éligibles.

### En hausse — Stars de la méta (Top 5, score > 0)

| Stat | Famille | High | Low | Médiane H/L | Score (Lift + Mag) | Prior → Nouveau |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| # to Level of all Attack Skills (`stat_3035140377`) | Gem, Attack | 32 (40%) | 0 (0%) | — | +2.82 | 0.00 → **0.88** (+0.88) |
| Adds # to # Fire Damage (`stat_709508406`) | Elemental, Damage | 47 (59%) | 30 (38%) | 128.5 / 51.8 | +1.37 | 0.00 → **0.36** (+0.36) |
| #% increased Cooldown Recovery Rate (`stat_1004011302`) | — | 17 (21%) | 5 (6%) | 21.0 / 18.0 | +1.23 | 0.00 → **0.42** (+0.42) |
| #% increased Physical Damage (`stat_1509134228`) | Physical, Damage | 44 (55%) | 36 (45%) | 126.5 / 73.5 | +0.74 | 0.00 → **0.33** (+0.33) |
| #% increased Attack Speed (Local) (`stat_210067635`) | Speed, Attack | 17 (21%) | 9 (11%) | 16.0 / 16.0 | +0.61 | 0.00 → **0.48** (+0.48) |

### En baisse — Stats dévalorisées (Top 3, score < 0)

| Stat | Famille | High | Low | Médiane H/L | Score | Prior → Nouveau |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| #% increased Cooldown Recovery Rate for Grenade Skills (`stat_1544773869`) | — | 0 (0%) | 12 (15%) | — | -1.78 | 0.00 → **-0.60** (-0.60) |
| Cannot load or fire Ammunition (`stat_3663551379`) | Elemental | 0 (0%) | 12 (15%) | — | -1.78 | 0.00 → **-0.60** (-0.60) |

### Ajustements `slotTagWeights`

| Tag | Prior | Mesuré | Final | Delta |
| --- | ---: | ---: | ---: | ---: |
| Gem | 0.00 | 1.23 | **0.61** | +0.61 |
| Attack | 2.00 | 0.53 | **2.26** | +0.26 |
| Damage | 3.00 | 0.52 | **3.26** | +0.26 |
| Elemental | 2.00 | 0.51 | **2.25** | +0.25 |
| Physical | 2.00 | 0.47 | **2.23** | +0.23 |
| Mana | -1.00 | -0.38 | **-1.19** | -0.19 |
| Speed | 2.00 | 0.24 | **2.12** | +0.12 |
| Critical | 3.00 | 0.13 | **3.07** | +0.07 |
| Life | 1.00 | -0.04 | **0.98** | -0.02 |

## weapon.wand

Échantillon retenu : **80H / 80L** (hits: 4053H / 1240L) — `minSupport=6`, 28 stats éligibles.

### En hausse — Stars de la méta (Top 5, score > 0)

| Stat | Famille | High | Low | Médiane H/L | Score (Lift + Mag) | Prior → Nouveau |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| # to Level of all Chaos Spell Skills (`stat_4226189338`) | Gem, Caster | 14 (18%) | 6 (8%) | 4.0 / 2.0 | +1.40 | 0.00 → **0.46** (+0.46) |
| Gain #% of Elemental Damage as Extra Cold Damage (`stat_1158842087`) | Elemental, Damage | 6 (8%) | 0 (0%) | — | +1.18 | 0.00 → **0.51** (+0.51) |
| #% increased Elemental Damage (`stat_3141070085`) | Elemental, Damage | 6 (8%) | 0 (0%) | — | +1.18 | 0.00 → **0.46** (+0.46) |
| #% more Spell Damage (`stat_586295982`) | Caster, Damage | 41 (51%) | 27 (34%) | 43.0 / 25.0 | +0.99 | 0.00 → **0.33** (+0.33) |
| # to Level of all Cold Spell Skills (`stat_2254480358`) | Gem, Caster, Elemental | 17 (21%) | 9 (11%) | 4.0 / 3.0 | +0.89 | 0.00 → **0.21** (+0.21) |

_Aucune stat dévalorisée (score < 0)._

### Ajustements `slotTagWeights`

| Tag | Prior | Mesuré | Final | Delta |
| --- | ---: | ---: | ---: | ---: |
| Speed | 0.00 | 0.59 | **0.29** | +0.29 |
| Physical | 0.00 | 0.54 | **0.27** | +0.27 |
| Caster | 3.00 | 0.53 | **3.26** | +0.26 |
| Critical | 3.00 | 0.50 | **3.25** | +0.25 |
| Damage | 0.00 | 0.50 | **0.25** | +0.25 |
| Gem | 0.00 | 0.39 | **0.20** | +0.20 |
| Elemental | 2.00 | 0.30 | **2.15** | +0.15 |
| Life | 1.00 | -0.30 | **0.85** | -0.15 |
| Mana | -1.00 | 0.20 | **-0.90** | +0.10 |

## weapon.staff

Échantillon retenu : **80H / 80L** (hits: 7271H / 1244L) — `minSupport=6`, 28 stats éligibles.

### En hausse — Stars de la méta (Top 5, score > 0)

| Stat | Famille | High | Low | Médiane H/L | Score (Lift + Mag) | Prior → Nouveau |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| Gain #% of Elemental Damage as Extra Cold Damage (`stat_1158842087`) | Elemental, Damage | 11 (14%) | 0 (0%) | — | +1.70 | 0.00 → **0.51** (+0.51) |
| # to Level of all Chaos Spell Skills (`stat_4226189338`) | Gem, Caster | 12 (15%) | 3 (4%) | 5.0 / 4.0 | +1.27 | 0.00 → **0.46** (+0.46) |
| # to Level of all Physical Spell Skills (`stat_1600707273`) | Gem, Caster, Physical | 16 (20%) | 7 (9%) | 5.0 / 3.0 | +1.25 | 0.00 → **0.35** (+0.35) |
| # to Level of all Spell Skills (`stat_124131830`) | Gem, Caster | 18 (23%) | 7 (9%) | 4.0 / 3.0 | +1.16 | 0.00 → **0.34** (+0.34) |
| #% increased Cast Speed (`stat_2891184298`) | Speed, Caster | 52 (65%) | 25 (31%) | 36.0 / 32.0 | +0.95 | 0.00 → **0.22** (+0.22) |

_Aucune stat dévalorisée (score < 0)._

### Ajustements `slotTagWeights`

| Tag | Prior | Mesuré | Final | Delta |
| --- | ---: | ---: | ---: | ---: |
| Physical | 0.00 | 1.06 | **0.53** | +0.53 |
| Speed | 0.00 | 0.81 | **0.41** | +0.41 |
| Caster | 3.00 | 0.63 | **3.31** | +0.32 |
| Gem | 0.00 | 0.63 | **0.31** | +0.31 |
| Damage | 0.00 | 0.34 | **0.17** | +0.17 |
| Life | 1.00 | 0.33 | **1.17** | +0.17 |
| Critical | 3.00 | 0.26 | **3.13** | +0.13 |
| Elemental | 2.00 | 0.18 | **2.09** | +0.09 |
| Mana | -1.00 | -0.04 | **-1.02** | -0.02 |

## weapon.sceptre

Échantillon retenu : **80H / 80L** (hits: 3636H / 856L) — `minSupport=6`, 21 stats éligibles.

### En hausse — Stars de la méta (Top 5, score > 0)

| Stat | Famille | High | Low | Médiane H/L | Score (Lift + Mag) | Prior → Nouveau |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| # to Level of all Minion Skills (`stat_2162097452`) | Gem, Minion | 57 (71%) | 25 (31%) | 4.0 / 2.0 | +1.60 | 0.00 → **0.47** (+0.47) |
| Allies in your Presence deal #% increased Damage (`stat_1798257884`) | Minion, Aura, Damage | 35 (44%) | 15 (19%) | 77.0 / 69.0 | +1.02 | 0.00 → **0.35** (+0.35) |
| Allies in your Presence have #% increased Attack Speed (`stat_1998951374`) | Minion, Aura, Speed, Attack | 21 (26%) | 11 (14%) | 14.0 / 13.0 | +0.72 | 0.00 → **0.25** (+0.25) |
| #% increased Spirit (`stat_3984865854`) | Spirit | 42 (53%) | 33 (41%) | 41.5 / 36.0 | +0.41 | 2.00 → **2.14** (+0.14) |

_Aucune stat dévalorisée (score < 0)._

### Ajustements `slotTagWeights`

| Tag | Prior | Mesuré | Final | Delta |
| --- | ---: | ---: | ---: | ---: |
| Gem | 0.00 | 1.36 | **0.68** | +0.68 |
| Speed | 0.00 | 0.49 | **0.24** | +0.24 |
| Minion | 3.00 | 0.40 | **3.20** | +0.20 |
| Caster | 0.00 | 0.36 | **0.18** | +0.18 |
| Spirit | 0.00 | 0.35 | **0.17** | +0.17 |
| Attribute | 1.00 | 0.25 | **1.13** | +0.13 |
| Damage | 2.00 | 0.22 | **2.11** | +0.11 |
| Aura | 3.00 | 0.20 | **3.10** | +0.10 |
| Attack | -2.00 | 0.09 | **-1.95** | +0.05 |
| Resistance | 2.00 | 0.06 | **2.03** | +0.03 |
| Mana | -1.00 | -0.03 | **-1.01** | -0.01 |

## armour.chest

Échantillon retenu : **80H / 80L** (hits: 10000H / 6668L) — `minSupport=6`, 29 stats éligibles.

### En hausse — Stars de la méta (Top 5, score > 0)

| Stat | Famille | High | Low | Médiane H/L | Score (Lift + Mag) | Prior → Nouveau |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| #% increased Evasion and Energy Shield (`stat_1999113824`) | Defences | 18 (23%) | 10 (13%) | 117.0 / 40.5 | +1.57 | 0.00 → **0.39** (+0.39) |
| #% to Chaos Resistance (`stat_2923486259`) | Resistance | 17 (21%) | 8 (10%) | 22.0 / 18.5 | +0.88 | 0.00 → **0.30** (+0.30) |
| # to maximum Energy Shield (Local) (`stat_4052037485`) | Defences | 40 (50%) | 26 (33%) | 46.5 / 34.0 | +0.79 | 0.50 → **0.89** (+0.39) |
| # to Spirit (`stat_3981240776`) | Spirit | 30 (38%) | 21 (26%) | 50.0 / 44.0 | +0.51 | 3.00 → **3.16** (+0.16) |
| #% increased Armour (Local) (`stat_1062208444`) | Defences | 18 (23%) | 14 (18%) | 91.5 / 73.0 | +0.47 | 0.00 → **0.29** (+0.29) |

### En baisse — Stats dévalorisées (Top 3, score < 0)

| Stat | Famille | High | Low | Médiane H/L | Score | Prior → Nouveau |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| # to # Physical Thorns damage (`stat_2881298780`) | Physical, Damage | 1 (1%) | 18 (23%) | — | -1.90 | 0.00 → **-0.20** (-0.20) |
| #% reduced Ignite Duration on you (`stat_986397080`) | — | 2 (3%) | 9 (11%) | — | -0.99 | 0.00 → **-0.34** (-0.34) |
| # Life Regeneration per second (`stat_3325883026`) | Life | 11 (14%) | 28 (35%) | 25.2 / 17.4 | -0.62 | -2.00 → **-2.29** (-0.29) |

### Ajustements `slotTagWeights`

| Tag | Prior | Mesuré | Final | Delta |
| --- | ---: | ---: | ---: | ---: |
| Physical | 0.00 | -1.61 | **-0.81** | -0.81 |
| Damage | 0.00 | -0.64 | **-0.32** | -0.32 |
| Resistance | 3.00 | 0.57 | **3.28** | +0.28 |
| Speed | 0.00 | -0.56 | **-0.28** | -0.28 |
| Elemental | 0.00 | 0.48 | **0.24** | +0.24 |
| Spirit | 0.00 | 0.44 | **0.22** | +0.22 |
| Defences | 2.00 | 0.43 | **2.22** | +0.22 |
| Life | 2.00 | -0.22 | **1.89** | -0.11 |
| Attribute | 2.00 | 0.12 | **2.06** | +0.06 |

## armour.helmet

Échantillon retenu : **80H / 80L** (hits: 10000H / 7144L) — `minSupport=6`, 26 stats éligibles.

### En hausse — Stars de la méta (Top 5, score > 0)

| Stat | Famille | High | Low | Médiane H/L | Score (Lift + Mag) | Prior → Nouveau |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| # to maximum Energy Shield (Local) (`stat_4052037485`) | Defences | 30 (38%) | 7 (9%) | 54.5 / 26.0 | +2.14 | 0.50 → **0.89** (+0.39) |
| #% increased Energy Shield (`stat_4015621042`) | Defences | 32 (40%) | 9 (11%) | 82.0 / 36.0 | +2.08 | 0.50 → **0.92** (+0.42) |
| #% increased Armour (Local) (`stat_1062208444`) | Defences | 16 (20%) | 7 (9%) | 97.0 / 54.0 | +1.32 | 0.00 → **0.29** (+0.29) |
| # to Armour (Local) (`stat_3484657501`) | Defences | 19 (24%) | 8 (10%) | 140.0 / 118.5 | +0.99 | 0.00 → **0.32** (+0.32) |
| #% of Armour also applies to Elemental Damage (`stat_3362812763`) | Defences, Elemental, Damage | 14 (18%) | 7 (9%) | 38.5 / 33.0 | +0.78 | 0.00 → **0.33** (+0.33) |

### En baisse — Stats dévalorisées (Top 3, score < 0)

| Stat | Famille | High | Low | Médiane H/L | Score | Prior → Nouveau |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| #% increased Armour and Energy Shield (`stat_3321629045`) | Defences | 2 (3%) | 11 (14%) | — | -1.18 | 0.00 → **-0.20** (-0.20) |
| # Life Regeneration per second (`stat_3325883026`) | Life | 8 (10%) | 22 (28%) | 15.2 / 16.0 | -0.99 | -2.00 → **-2.29** (-0.29) |

### Ajustements `slotTagWeights`

| Tag | Prior | Mesuré | Final | Delta |
| --- | ---: | ---: | ---: | ---: |
| Attack | 0.00 | -0.86 | **-0.43** | -0.43 |
| Defences | 2.00 | 0.79 | **2.40** | +0.40 |
| Critical | -1.00 | 0.76 | **-0.62** | +0.38 |
| Damage | 0.00 | 0.66 | **0.33** | +0.33 |
| Elemental | 0.00 | 0.47 | **0.23** | +0.23 |
| Resistance | 3.00 | 0.45 | **3.23** | +0.23 |
| Rarity | 0.00 | 0.42 | **0.21** | +0.21 |
| Life | 2.00 | -0.26 | **1.87** | -0.13 |
| Minion | -2.00 | 0.22 | **-1.89** | +0.11 |
| Mana | -1.00 | -0.09 | **-1.04** | -0.04 |
| Attribute | 2.00 | 0.08 | **2.04** | +0.04 |

## armour.boots

Échantillon retenu : **80H / 80L** (hits: 10000H / 5064L) — `minSupport=6`, 28 stats éligibles.

### En hausse — Stars de la méta (Top 5, score > 0)

| Stat | Famille | High | Low | Médiane H/L | Score (Lift + Mag) | Prior → Nouveau |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| #% increased Evasion and Energy Shield (`stat_1999113824`) | Defences | 8 (10%) | 6 (8%) | 78.5 / 32.0 | +1.07 | 0.00 → **0.39** (+0.39) |
| #% increased Armour (Local) (`stat_1062208444`) | Defences | 16 (20%) | 8 (10%) | 73.0 / 59.0 | +0.85 | 0.00 → **0.29** (+0.29) |
| #% increased Energy Shield (`stat_4015621042`) | Defences | 17 (21%) | 11 (14%) | 83.0 / 53.0 | +0.85 | 0.50 → **0.92** (+0.42) |
| #% to Chaos Resistance (`stat_2923486259`) | Resistance | 16 (20%) | 8 (10%) | 21.0 / 18.5 | +0.77 | 0.00 → **0.30** (+0.30) |
| # to maximum Energy Shield (Local) (`stat_4052037485`) | Defences | 18 (23%) | 11 (14%) | 30.5 / 23.0 | +0.76 | 0.50 → **0.89** (+0.39) |

### En baisse — Stats dévalorisées (Top 3, score < 0)

| Stat | Famille | High | Low | Médiane H/L | Score | Prior → Nouveau |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| # Life Regeneration per second (`stat_3325883026`) | Life | 3 (4%) | 14 (18%) | 12.7 / 17.9 | -1.21 | -2.00 → **-2.29** (-0.29) |
| #% increased Armour and Energy Shield (`stat_3321629045`) | Defences | 2 (3%) | 11 (14%) | — | -1.18 | 0.00 → **-0.20** (-0.20) |
| #% reduced Shock duration on you (`stat_99927264`) | — | 2 (3%) | 8 (10%) | — | -0.89 | 0.00 → **-0.30** (-0.30) |

### Ajustements `slotTagWeights`

| Tag | Prior | Mesuré | Final | Delta |
| --- | ---: | ---: | ---: | ---: |
| Resistance | 2.00 | 0.62 | **2.31** | +0.31 |
| Elemental | 0.00 | 0.62 | **0.31** | +0.31 |
| Damage | 0.00 | 0.61 | **0.31** | +0.31 |
| Attribute | 1.00 | -0.45 | **0.77** | -0.23 |
| Speed | 3.00 | 0.30 | **3.15** | +0.15 |
| Mana | -1.00 | -0.23 | **-1.12** | -0.12 |
| Defences | 2.00 | 0.20 | **2.10** | +0.10 |
| Life | 2.00 | 0.00 | **2.00** | +0.00 |

## armour.gloves

Échantillon retenu : **80H / 80L** (hits: 10000H / 4665L) — `minSupport=6`, 34 stats éligibles.

### En hausse — Stars de la méta (Top 5, score > 0)

| Stat | Famille | High | Low | Médiane H/L | Score (Lift + Mag) | Prior → Nouveau |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| #% increased Armour (Local) (`stat_1062208444`) | Defences | 8 (10%) | 4 (5%) | 99.0 / 29.0 | +1.67 | 0.00 → **0.29** (+0.29) |
| # to Level of all Melee Skills (`stat_9187492`) | Gem, Attack | 13 (16%) | 2 (3%) | — | +1.34 | 3.00 → **3.55** (+0.55) |
| #% to Chaos Resistance (`stat_2923486259`) | Resistance | 16 (20%) | 4 (5%) | 21.5 / 20.5 | +1.22 | 0.00 → **0.30** (+0.30) |
| # to maximum Energy Shield (Local) (`stat_4052037485`) | Defences | 11 (14%) | 6 (8%) | 36.0 / 18.0 | +1.17 | 0.50 → **0.89** (+0.39) |
| #% increased Energy Shield (`stat_4015621042`) | Defences | 9 (11%) | 7 (9%) | 92.0 / 39.0 | +1.02 | 0.50 → **0.92** (+0.42) |

### En baisse — Stats dévalorisées (Top 3, score < 0)

| Stat | Famille | High | Low | Médiane H/L | Score | Prior → Nouveau |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| #% increased Armour and Energy Shield (`stat_3321629045`) | Defences | 4 (5%) | 6 (8%) | 68.0 / 51.5 | -0.03 | 0.00 → **-0.20** (-0.20) |

### Ajustements `slotTagWeights`

| Tag | Prior | Mesuré | Final | Delta |
| --- | ---: | ---: | ---: | ---: |
| Gem | 0.00 | 1.14 | **0.57** | +0.57 |
| Speed | 2.00 | 0.81 | **2.41** | +0.41 |
| Defences | 1.00 | 0.65 | **1.32** | +0.32 |
| Rarity | 0.00 | 0.63 | **0.32** | +0.32 |
| Attack | 3.00 | 0.43 | **3.22** | +0.22 |
| Damage | 3.00 | 0.41 | **3.21** | +0.21 |
| Physical | 0.00 | 0.39 | **0.19** | +0.19 |
| Mana | -1.00 | -0.27 | **-1.13** | -0.13 |
| Elemental | 2.00 | 0.26 | **2.13** | +0.13 |
| Resistance | 1.00 | 0.22 | **1.11** | +0.11 |
| Life | 1.00 | 0.19 | **1.09** | +0.10 |
| Critical | 2.00 | -0.07 | **1.97** | -0.04 |

## armour.shield

Échantillon retenu : **80H / 80L** (hits: 2306H / 209L) — `minSupport=6`, 17 stats éligibles.

### En hausse — Stars de la méta (Top 5, score > 0)

| Stat | Famille | High | Low | Médiane H/L | Score (Lift + Mag) | Prior → Nouveau |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| #% of Armour also applies to Elemental Damage (`stat_3362812763`) | Defences, Elemental, Damage | 49 (61%) | 14 (18%) | 42.0 / 36.0 | +1.53 | 0.00 → **0.33** (+0.33) |
| # to Armour (Local) (`stat_3484657501`) | Defences | 71 (89%) | 34 (43%) | 241.0 / 155.0 | +1.29 | 0.00 → **0.32** (+0.32) |
| #% to Chaos Resistance (`stat_2923486259`) | Resistance | 9 (11%) | 2 (3%) | — | +0.99 | 0.00 → **0.30** (+0.30) |
| #% increased Armour (Local) (`stat_1062208444`) | Defences | 77 (96%) | 48 (60%) | 95.0 / 74.5 | +0.80 | 0.00 → **0.29** (+0.29) |

### En baisse — Stats dévalorisées (Top 3, score < 0)

| Stat | Famille | High | Low | Médiane H/L | Score | Prior → Nouveau |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| # to # Physical Thorns damage (`stat_2881298780`) | Physical, Damage | 5 (6%) | 24 (30%) | 140.5 / 65.5 | -0.74 | 0.00 → **-0.20** (-0.20) |

### Ajustements `slotTagWeights`

| Tag | Prior | Mesuré | Final | Delta |
| --- | ---: | ---: | ---: | ---: |
| Defences | 3.00 | 0.74 | **3.37** | +0.37 |
| Damage | 0.00 | 0.57 | **0.28** | +0.28 |
| Elemental | 0.00 | 0.52 | **0.26** | +0.26 |
| Resistance | 3.00 | 0.29 | **3.15** | +0.15 |
| Life | 2.00 | -0.13 | **1.93** | -0.07 |
| Attribute | 2.00 | -0.03 | **1.99** | -0.01 |

## armour.quiver

Échantillon retenu : **80H / 80L** (hits: 5864H / 1419L) — `minSupport=6`, 19 stats éligibles.

### En hausse — Stars de la méta (Top 5, score > 0)

| Stat | Famille | High | Low | Médiane H/L | Score (Lift + Mag) | Prior → Nouveau |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| # to Level of all Projectile Skills (`stat_1202301673`) | Gem, Attack | 30 (38%) | 7 (9%) | 1.0 / 1.0 | +1.45 | 3.00 → **3.31** (+0.31) |
| #% increased Attack Speed (`stat_681332047`) | Speed, Attack | 51 (64%) | 23 (29%) | 14.0 / 9.0 | +1.33 | 0.00 → **0.41** (+0.41) |
| #% increased Damage with Bow Skills (`stat_1241625305`) | Attack, Damage | 42 (53%) | 15 (19%) | 38.0 / 32.0 | +1.29 | 0.00 → **0.44** (+0.44) |

### En baisse — Stats dévalorisées (Top 3, score < 0)

| Stat | Famille | High | Low | Médiane H/L | Score | Prior → Nouveau |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| #% increased Accuracy Rating (`stat_624954515`) | Attack | 2 (3%) | 5 (6%) | — | -0.52 | 0.00 → **-0.31** (-0.31) |

### Ajustements `slotTagWeights`

| Tag | Prior | Mesuré | Final | Delta |
| --- | ---: | ---: | ---: | ---: |
| Gem | 0.00 | 1.23 | **0.61** | +0.61 |
| Speed | 2.00 | 1.13 | **2.56** | +0.56 |
| Life | 2.00 | -0.39 | **1.80** | -0.20 |
| Attack | 2.00 | 0.35 | **2.17** | +0.17 |
| Damage | 3.00 | 0.31 | **3.15** | +0.15 |
| Mana | -1.00 | -0.21 | **-1.11** | -0.11 |
| Critical | 3.00 | 0.15 | **3.08** | +0.08 |
| Elemental | 2.00 | 0.12 | **2.06** | +0.06 |

## accessory.amulet

Échantillon retenu : **80H / 80L** (hits: 10000H / 3480L) — `minSupport=6`, 34 stats éligibles.

### En hausse — Stars de la méta (Top 5, score > 0)

| Stat | Famille | High | Low | Médiane H/L | Score (Lift + Mag) | Prior → Nouveau |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| # to Level of all Projectile Skills (`stat_1202301673`) | Gem, Attack | 21 (26%) | 1 (1%) | — | +2.06 | 3.00 → **3.31** (+0.31) |
| # to Level of all Melee Skills (`stat_9187492`) | Gem, Attack | 17 (21%) | 1 (1%) | — | +1.84 | 3.00 → **3.55** (+0.55) |
| # to Level of all Spell Skills (`stat_124131830`) | Gem, Caster | 17 (21%) | 1 (1%) | — | +1.84 | 0.00 → **0.34** (+0.34) |
| #% increased Global Armour, Evasion and Energy Shield (`stat_1177404658`) | Defences | 6 (8%) | 0 (0%) | — | +1.18 | 0.00 → **0.40** (+0.40) |
| #% to all Elemental Resistances (`stat_2901986750`) | Resistance, Elemental | 14 (18%) | 9 (11%) | 14.5 / 7.0 | +1.10 | 0.00 → **0.37** (+0.37) |

_Aucune stat dévalorisée (score < 0)._

### Ajustements `slotTagWeights`

| Tag | Prior | Mesuré | Final | Delta |
| --- | ---: | ---: | ---: | ---: |
| Gem | 3.00 | 1.32 | **3.66** | +0.66 |
| Attack | 0.00 | 1.04 | **0.52** | +0.52 |
| Minion | 0.00 | 0.88 | **0.44** | +0.44 |
| Rarity | 0.00 | 0.40 | **0.20** | +0.20 |
| Spirit | 0.00 | 0.38 | **0.19** | +0.19 |
| Damage | 3.00 | -0.35 | **2.83** | -0.17 |
| Defences | 2.00 | 0.32 | **2.16** | +0.16 |
| Resistance | 2.00 | 0.21 | **2.10** | +0.10 |
| Critical | 2.00 | -0.21 | **1.90** | -0.10 |
| Mana | -1.00 | -0.16 | **-1.08** | -0.08 |
| Attribute | 1.00 | -0.04 | **0.98** | -0.02 |

## accessory.ring

Échantillon retenu : **80H / 80L** (hits: 10000H / 3360L) — `minSupport=6`, 30 stats éligibles.

### En hausse — Stars de la méta (Top 5, score > 0)

| Stat | Famille | High | Low | Médiane H/L | Score (Lift + Mag) | Prior → Nouveau |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| #% to all Elemental Resistances (`stat_2901986750`) | Resistance, Elemental | 27 (34%) | 16 (20%) | 12.0 / 7.0 | +1.07 | 0.00 → **0.37** (+0.37) |
| #% increased Rarity of Items found (`stat_3917489142`) | Rarity | 41 (51%) | 24 (30%) | 16.0 / 12.0 | +0.88 | 2.00 → **2.20** (+0.20) |
| #% to Chaos Resistance (`stat_2923486259`) | Resistance | 21 (26%) | 19 (24%) | 13.0 / 10.0 | +0.35 | 0.00 → **0.30** (+0.30) |
| #% increased Cast Speed (`stat_2891184298`) | Speed, Caster | 16 (20%) | 18 (23%) | 17.5 / 11.5 | +0.27 | 0.00 → **0.22** (+0.22) |

### En baisse — Stats dévalorisées (Top 3, score < 0)

| Stat | Famille | High | Low | Médiane H/L | Score | Prior → Nouveau |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| # Life Regeneration per second (`stat_3325883026`) | Life | 4 (5%) | 11 (14%) | 7.8 / 9.3 | -0.81 | -2.00 → **-2.29** (-0.29) |

### Ajustements `slotTagWeights`

| Tag | Prior | Mesuré | Final | Delta |
| --- | ---: | ---: | ---: | ---: |
| Rarity | 0.00 | 0.75 | **0.37** | +0.37 |
| Resistance | 3.00 | 0.66 | **3.33** | +0.33 |
| Elemental | 0.00 | 0.64 | **0.32** | +0.32 |
| Attack | 0.00 | 0.46 | **0.23** | +0.23 |
| Damage | 2.00 | 0.45 | **2.23** | +0.23 |
| Defences | 0.00 | -0.40 | **-0.20** | -0.20 |
| Physical | 0.00 | 0.37 | **0.18** | +0.18 |
| Life | 3.00 | 0.30 | **3.15** | +0.15 |
| Speed | 1.00 | 0.23 | **1.11** | +0.12 |
| Mana | -1.00 | -0.14 | **-1.07** | -0.07 |
| Attribute | 2.00 | -0.06 | **1.97** | -0.03 |

## accessory.belt

Échantillon retenu : **80H / 80L** (hits: 6564H / 1769L) — `minSupport=6`, 26 stats éligibles.

### En hausse — Stars de la méta (Top 5, score > 0)

| Stat | Famille | High | Low | Médiane H/L | Score (Lift + Mag) | Prior → Nouveau |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| #% to Chaos Resistance (`stat_2923486259`) | Resistance | 25 (31%) | 5 (6%) | 19.0 / 17.0 | +1.60 | 0.00 → **0.30** (+0.30) |
| #% to Lightning and Chaos Resistances (`stat_3465022881`) | Resistance, Elemental | 8 (10%) | 0 (0%) | — | +1.41 | 0.00 → **0.48** (+0.48) |
| #% increased Explicit Resistance Modifier magnitudes (`stat_1972391381`) | Resistance | 8 (10%) | 0 (0%) | — | +1.41 | 0.00 → **0.48** (+0.48) |
| # to Armour (`stat_809229260`) | Defences | 44 (55%) | 27 (34%) | 206.5 / 189.0 | +0.64 | 0.00 → **0.22** (+0.22) |
| #% increased Charm Charges gained (`stat_3585532255`) | Charm | 18 (23%) | 17 (21%) | 28.0 / 24.0 | +0.20 | 2.00 → **2.07** (+0.07) |

### En baisse — Stats dévalorisées (Top 3, score < 0)

| Stat | Famille | High | Low | Médiane H/L | Score | Prior → Nouveau |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| # Life Regeneration per second (`stat_3325883026`) | Life | 1 (1%) | 22 (28%) | — | -2.11 | -2.00 → **-2.29** (-0.29) |
| #% reduced Flask Charges used (`stat_644456512`) | — | 4 (5%) | 18 (23%) | 14.0 / 15.5 | -1.30 | 0.00 → **-0.44** (-0.44) |
| #% increased Mana Recovery from Flasks (`stat_2222186378`) | Mana | 1 (1%) | 7 (9%) | — | -1.01 | 0.00 → **-0.34** (-0.34) |

### Ajustements `slotTagWeights`

| Tag | Prior | Mesuré | Final | Delta |
| --- | ---: | ---: | ---: | ---: |
| Resistance | 3.00 | 0.80 | **3.40** | +0.40 |
| Elemental | 0.00 | 0.72 | **0.36** | +0.36 |
| Defences | 2.00 | -0.11 | **1.94** | -0.06 |
| Attribute | 2.00 | 0.06 | **2.03** | +0.03 |
| Life | 2.00 | 0.04 | **2.02** | +0.02 |
| Mana | -1.00 | 0.03 | **-0.98** | +0.02 |

## jewel

Échantillon retenu : **80H / 80L** (hits: 8839H / 4973L) — `minSupport=6`, 31 stats éligibles.

### En hausse — Stars de la méta (Top 5, score > 0)

| Stat | Famille | High | Low | Médiane H/L | Score (Lift + Mag) | Prior → Nouveau |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| #% increased Elemental Damage (`stat_3141070085`) | Elemental, Damage | 19 (24%) | 5 (6%) | 11.0 / 9.0 | +1.39 | 0.00 → **0.46** (+0.46) |
| Recover #% of maximum Mana on Kill (Jewel) (`stat_1604736568`) | Mana | 9 (11%) | 1 (1%) | — | +1.23 | 0.00 → **0.42** (+0.42) |
| #% increased Attack Damage (`stat_2843214518`) | Attack, Damage | 10 (13%) | 2 (3%) | — | +1.09 | 0.00 → **0.37** (+0.37) |
| #% increased Cast Speed (`stat_2891184298`) | Speed, Caster | 7 (9%) | 3 (4%) | 4.0 / 3.0 | +0.85 | 0.00 → **0.22** (+0.22) |
| #% increased Attack Speed (`stat_681332047`) | Speed, Attack | 8 (10%) | 4 (5%) | 3.5 / 2.5 | +0.83 | 0.00 → **0.41** (+0.41) |

### En baisse — Stats dévalorisées (Top 3, score < 0)

| Stat | Famille | High | Low | Médiane H/L | Score | Prior → Nouveau |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| #% increased Accuracy Rating (`stat_624954515`) | Attack | 0 (0%) | 7 (9%) | — | -1.30 | 0.00 → **-0.31** (-0.31) |
| Fragment Skills deal #% increased Damage (`stat_3127297696`) | Damage | 1 (1%) | 6 (8%) | — | -0.89 | 0.00 → **-0.30** (-0.30) |
| #% increased Sand Disk Travel Distance (`stat_2745872050`) | — | 1 (1%) | 6 (8%) | — | -0.89 | 0.00 → **-0.30** (-0.30) |

### Ajustements `slotTagWeights`

| Tag | Prior | Mesuré | Final | Delta |
| --- | ---: | ---: | ---: | ---: |
| Charm | 0.00 | -1.00 | **-0.50** | -0.50 |
| Elemental | 0.00 | 0.71 | **0.35** | +0.35 |
| Mana | -1.00 | 0.67 | **-0.66** | +0.34 |
| Aura | 0.00 | 0.64 | **0.32** | +0.32 |
| Speed | 1.00 | 0.58 | **1.29** | +0.29 |
| Life | 2.00 | -0.57 | **1.71** | -0.29 |
| Caster | 0.00 | 0.54 | **0.27** | +0.27 |
| Critical | 3.00 | 0.53 | **3.27** | +0.27 |
| Damage | 3.00 | 0.53 | **3.26** | +0.26 |
| Attack | 1.00 | 0.34 | **1.17** | +0.17 |
| Minion | -1.00 | 0.15 | **-0.93** | +0.07 |

## map.tablet

Échantillon retenu : **80H / 80L** (hits: 10000H / 3480L) — `minSupport=4`, 17 stats éligibles.

### En hausse — Stars de la méta (Top 5, score > 0)

| Stat | Famille | High | Low | Médiane H/L | Score (Lift + Mag) | Prior → Nouveau |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| Map has #% increased chance to contain Essences (`stat_1825943485`) | — | 5 (6%) | 0 (0%) | — | +1.04 | 0.00 → **0.35** (+0.35) |
| Monsters have #% increased Effectiveness (`stat_2065500219`) | — | 15 (19%) | 6 (8%) | 13.0 / 12.0 | +0.90 | 0.00 → **0.30** (+0.30) |
| #% increased Quantity of Waystones found in Map (`stat_2777224821`) | Drop, Quantity | 6 (8%) | 1 (1%) | — | +0.89 | 0.00 → **0.30** (+0.30) |
| Favours Deferred at Ritual Altars in Map reappear #% sooner (`stat_28208665`) | Ritual | 4 (5%) | 0 (0%) | — | +0.89 | 0.00 → **0.30** (+0.30) |
| Rerolling Favours at Ritual Altars in Map costs #% increased Tribute (`stat_2282052746`) | Ritual | 4 (5%) | 0 (0%) | — | +0.89 | 0.00 → **0.30** (+0.30) |

### En baisse — Stats dévalorisées (Top 3, score < 0)

| Stat | Famille | High | Low | Médiane H/L | Score | Prior → Nouveau |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| Monsters from Verisium Remnants drop #% increased Verisium (`stat_3520418269`) | — | 0 (0%) | 11 (14%) | — | -1.70 | 0.00 → **-0.58** (-0.58) |
| Map contains #% increased number of Runic Monster Markers (`stat_1640965354`) | Expedition | 0 (0%) | 11 (14%) | — | -1.70 | 0.00 → **-0.58** (-0.58) |
| #% increased Expedition Explosive Area of Effect in Map (`stat_3039133122`) | Expedition | 0 (0%) | 9 (11%) | — | -1.51 | 0.00 → **-0.51** (-0.51) |

### Ajustements `slotTagWeights`

| Tag | Prior | Mesuré | Final | Delta |
| --- | ---: | ---: | ---: | ---: |
| Expedition | 2.00 | -1.37 | **1.31** | -0.69 |
| Drop | 3.00 | 0.76 | **3.38** | +0.38 |
| Quantity | 3.00 | 0.76 | **3.38** | +0.38 |
| Ritual | 2.00 | 0.76 | **2.38** | +0.38 |
| Spirit | 0.00 | -0.76 | **-0.38** | -0.38 |
| Rarity | 3.00 | -0.45 | **2.77** | -0.23 |

## sanctum.relic

Échantillon retenu : **80H / 80L** (hits: 988H / 3116L) — `minSupport=4`, 19 stats éligibles.

### En hausse — Stars de la méta (Top 5, score > 0)

| Stat | Famille | High | Low | Médiane H/L | Score (Lift + Mag) | Prior → Nouveau |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| #% to Honour Resistance (`stat_2287831219`) | Sanctum, Resistance | 45 (56%) | 0 (0%) | — | +3.21 | 2.50 → **3.59** (+1.09) |
| #% increased maximum Honour (`stat_3970123360`) | Sanctum, Life | 13 (16%) | 8 (10%) | 24.0 / 10.0 | +1.27 | 1.50 → **1.93** (+0.43) |

### En baisse — Stats dévalorisées (Top 3, score < 0)

| Stat | Famille | High | Low | Médiane H/L | Score | Prior → Nouveau |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| Restore # Honour on killing a Boss (`stat_3865020351`) | Sanctum | 1 (1%) | 11 (14%) | — | -1.41 | 0.00 → **-0.48** (-0.48) |
| #% increased quantity of Relics dropped by Monsters (`stat_1680962389`) | — | 1 (1%) | 10 (13%) | — | -1.32 | 0.00 → **-0.45** (-0.45) |
| Fountains have #% chance to grant double Sacred Water (`stat_2363402715`) | Sanctum | 3 (4%) | 12 (15%) | 6.0 / 6.0 | -1.06 | 0.00 → **-0.36** (-0.36) |

### Ajustements `slotTagWeights`

| Tag | Prior | Mesuré | Final | Delta |
| --- | ---: | ---: | ---: | ---: |
| Resistance | 3.00 | 2.73 | **4.00** | +1.00 |
| Sanctum | 3.00 | 0.69 | **3.34** | +0.34 |
| Life | 2.00 | 0.68 | **2.34** | +0.34 |
| Defences | 2.00 | 0.19 | **2.10** | +0.10 |
| Speed | 2.00 | -0.15 | **1.93** | -0.07 |

## flask.charm

Échantillon retenu : **80H / 80L** (hits: 925H / 4818L) — `minSupport=6`, 23 stats éligibles.

### En hausse — Stars de la méta (Top 5, score > 0)

| Stat | Famille | High | Low | Médiane H/L | Score (Lift + Mag) | Prior → Nouveau |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| Used when you become Frozen (`stat_1691862754`) | — | 24 (30%) | 0 (0%) | — | +2.50 | 0.00 → **0.85** (+0.85) |
| Also grants # Guard (`stat_2676834156`) | — | 22 (28%) | 5 (6%) | 254.0 / 92.0 | +2.31 | 0.00 → **0.79** (+0.79) |
| Used when you become Ignited (`stat_585126960`) | — | 18 (23%) | 0 (0%) | — | +2.19 | 0.00 → **0.74** (+0.74) |
| Recover # Mana when Used (`stat_1120862500`) | Mana | 12 (15%) | 12 (15%) | 197.5 / 48.5 | +1.32 | 0.00 → **0.45** (+0.45) |
| #% Chance to gain a charge when you kill an enemy (`stat_828533480`) | — | 12 (15%) | 5 (6%) | 31.0 / 27.0 | +0.87 | 0.00 → **0.29** (+0.29) |

### En baisse — Stats dévalorisées (Top 3, score < 0)

| Stat | Famille | High | Low | Médiane H/L | Score | Prior → Nouveau |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| Used when you take Fire damage from a Hit (`stat_3854901951`) | Elemental | 0 (0%) | 10 (13%) | — | -1.61 | 0.00 → **-0.55** (-0.55) |
| Used when you become Poisoned (`stat_1412682799`) | — | 1 (1%) | 12 (15%) | — | -1.49 | 0.00 → **-0.51** (-0.51) |
| Your speed is unaffected by Slows (`stat_50721145`) | — | 7 (9%) | 18 (23%) | — | -0.89 | 0.00 → **-0.30** (-0.30) |

### Ajustements `slotTagWeights`

| Tag | Prior | Mesuré | Final | Delta |
| --- | ---: | ---: | ---: | ---: |
| Mana | 1.00 | 1.12 | **1.56** | +0.56 |
| Resistance | 2.00 | -1.09 | **1.45** | -0.55 |
| Elemental | 0.00 | -1.09 | **-0.55** | -0.55 |
| Rarity | 3.00 | 0.44 | **3.22** | +0.22 |
| Life | 2.00 | 0.15 | **2.08** | +0.08 |
| Charm | 3.00 | 0.03 | **3.02** | +0.01 |

## Waystones T15–T16 (`map.waystone`)

Échantillon : **80** high-tier (2411 hits) vs **80** low-tier (2737 hits).

| Propriété Waystone | Moy. High | Moy. Low | Présence High | Présence Low | Lift | Poids calibré |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Corrupted | 80% | 14% | 80% | 14% | +1.42 | **0.64** |
| Rare Monsters / Monster Rarity % | 32.5 | 25.9 | 68% | 45% | +0.45 | **0.20** |
| Item Rarity % | 29.3 | 22.0 | 85% | 60% | +0.43 | **0.19** |
| Pack Size % | 19.0 | 13.4 | 86% | 66% | +0.37 | **0.17** |
| Monster Effectiveness % | 20.6 | 16.3 | 70% | 53% | +0.34 | **0.15** |
| Waystone Drop Chance % | 97.2 | 59.1 | 95% | 86% | +0.32 | **0.14** |
| Monster Level | 79.3 | 79.0 | 100% | 86% | +0.13 | **0.06** |
| Item Quantity % | 0.0 | 0.0 | 0% | 0% | +0.00 | **0.00** |
| Delirium % | 0.0 | 0.0 | 0% | 0% | +0.00 | **0.00** |
| Revives Available | 0.4 | 2.1 | 100% | 86% | -1.13 | **-0.51** |
