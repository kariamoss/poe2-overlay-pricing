# Cheatsheet — PoE2 Local Pricecheck

Mémo des commandes PowerShell, raccourcis en jeu et fichiers clés du projet.

---

## 1. Lancer l'overlay en jeu

```powershell
# Démarrer l'overlay en mode développement (Tauri v2 + Vite)
npm run dev:overlay

# Compiler uniquement le frontend overlay
npm run build:overlay
```

> **Rappel :** L'overlay démarre masqué dans le **System Tray** (zone de notification Windows près de l'horloge). PoE2 doit être en mode **Windowed Fullscreen** pour que la fenêtre transparente s'affiche par-dessus le jeu.

### Raccourcis & contrôles en jeu
- **`Alt + E`** : Price-check l'item sous le curseur (capture `Ctrl+Alt+C` avec restauration du presse-papiers).
- **`Esc`** : Ferme l'overlay et rend immédiatement le focus à PoE2 (même si épinglé).
- **`Entrée`** : Relance la recherche après modification manuelle de filtres / bornes `min` / `max`.
- **Bouton `Pin`** : Empêche la fermeture automatique lors d'un clic hors de la fenêtre.
- **System Tray** : *Afficher / Tester le presse-papiers*, *Rafraîchir caches (Sync)*, *Quitter*.

---

## 2. Authentification `POESESSID` (Quotas GGG & `weight2`)

Définir la variable dans le **même terminal PowerShell** avant de lancer la CLI (`price` ou `meta-sync`) :

```powershell
$env:POE_SESSID = "votre_cookie_de_32_caracteres"
```

- **Où le trouver :** `pathofexile.com` connecté → `F12` → **Application / Stockage** → **Cookies** → `https://www.pathofexile.com` → valeur de `POESESSID`.
- **Dans l'overlay :** `⚙ Réglages` → champ masqué `POESESSID` (stocké uniquement en local).
- **Sécurité :** Ne jamais partager ni committer ce cookie.

---

## 3. Commandes CLI (`price`, `parse`, `sync`)

> **Astuce PowerShell :** Utilise de préférence `npx tsx --conditions=development apps/cli/src/index.ts ...` (ou protège le séparateur avec `"--"`) pour éviter que PowerShell/npm n'interceptent des flags comme `--force` ou ne découpent les virgules.

```powershell
# Synchroniser les caches Trade2 (/api/trade2/data/*) et taux poe.ninja
npm run cli "--" sync

# Parser un fichier d'item réel (Ctrl+Alt+C)
npm run cli "--" parse --file tests_objets_reels/1.txt

# Lancer un price-check live sur un fichier d'item
npm run cli "--" price --file tests_objets_reels/1.txt

# Price-check sur une ligue précise
npm run cli "--" price --file tests_objets_reels/1.txt --league "Conquerors of Wraeclast"
```

---

## 4. Calibration méta (`meta-sync`)

```powershell
# Scan complet de tous les slots (reprise incrémentale automatique si interrompu)
npx tsx --conditions=development apps/cli/src/index.ts meta-sync

# Forcer le rafraîchissement de certains slots précis (entre guillemets pour la virgule)
npx tsx --conditions=development apps/cli/src/index.ts meta-sync --slots "weapon.crossbow,accessory.amulet" --refresh

# Recalculer meta-weights.json + meta-report.md HORS LIGNE depuis un snapshot existant (0 appel GGG)
npx tsx --conditions=development apps/cli/src/index.ts meta-sync --from-snapshot ".cache/meta-sync-snapshot-conquerors-of-wraeclast.json"

# Fusionner plusieurs snapshots pris sur plusieurs jours (hors ligne)
npx tsx --conditions=development apps/cli/src/index.ts meta-sync --merge-snapshots "snap1.json,snap2.json"
```

### Options utiles de `meta-sync`
| Option | Défaut | Rôle |
| --- | --- | --- |
| `--league <nom>` | Ligue active | Ligue Trade2 ciblée |
| `--slots <liste>` | 19 slots | Liste de catégories séparées par des virgules |
| `--sample-size <n>` | `80` | Nombre d'items par tranche (`high` / `low`, max `100`) |
| `--high-min-div <n>` | `3` | Plancher haut de gamme en Divines |
| `--high-max-div <n>` | `25` | Plafond haut de gamme (filtre les prix trolls) |
| `--low-max-ex <n>` | `5` | Plafond bas de gamme en Exalted |
| `--min-ilvl <n>` | `78` | Niveau d'objet minimum (armes/armures/bijoux) |
| `--delay-ms <n>` | `2500` | Délai poli entre requêtes |
| `--min-slots <n>` | `15` | Nombre minimal de slots complets requis pour écrire `meta-weights.json` |
| `--ci` | `false` | Mode CI : échoue proprement sur HTTP 403 (Cloudflare) sans écraser la sortie |
| `--refresh` / `--force` | `false` | Ignore les slots déjà présents dans le snapshot |

### Publication manuelle sur la branche `meta-data` (secours si Cloudflare bloque le runner CI)

```powershell
# 1. Calibrer et valider localement
npx tsx --conditions=development apps/cli/src/index.ts meta-sync --min-slots 15
npm run meta:validate

# 2. Pousser uniquement meta-weights.json et meta-report.md sur la branche dédiée meta-data
git worktree add ../poe2-meta-data meta-data 2>$null; if ($LASTEXITCODE -ne 0) {
  git worktree add --orphan -b meta-data ../poe2-meta-data
}
Copy-Item meta-weights.json, meta-report.md -Destination ../poe2-meta-data -Force
Push-Location ../poe2-meta-data
git add -f meta-weights.json meta-report.md
git commit -m "chore(meta): sync manual [skip ci]"
git push origin meta-data
Pop-Location
git worktree remove ../poe2-meta-data
```

---

## 5. Vérifications, Build Release & Publication GitHub

```powershell
# Valider meta-weights.json (schéma v1 + couverture >= 15 slots)
npm run meta:validate

# Vérification TypeScript complète (workspace + core pur sans Node/DOM + overlay)
npm run typecheck

# Lancer tous les tests unitaires Vitest
npm test

# Vérifier / tester la couche Rust Win32 (depuis apps/overlay/src-tauri/)
cd apps/overlay/src-tauri
cargo check
cargo test

# Build release complet (core + frontend + installeur Windows .exe NSIS)
# Sortie générée dans : apps/overlay/src-tauri/target/release/bundle/nsis/
npm run build:release
```

### Publier une GitHub Release Windows (.exe NSIS + SHA-256)

```powershell
# Synchroniser la version dans package.json, apps/overlay/package.json,
# apps/overlay/src-tauri/Cargo.toml et apps/overlay/src-tauri/tauri.conf.json, puis :
git tag v0.2.0
git push origin v0.2.0
```

> **Note GitHub Actions :**
> - `.github/workflows/release.yml` compile sur `windows-latest`, exécute `meta:validate`, `typecheck`, `npm test`, `cargo test` et publie l'installeur `.exe` NSIS + `SHA256SUMS.txt` dans la Release.
> - `.github/workflows/meta-sync.yml` tourne chaque lundi à 04h00 UTC (ou manuellement via *Actions → Meta-Sync (Weekly) → Run workflow*) avec le secret `POE_SESSID` optionnel dans *Settings → Secrets and variables → Actions*.

---

## 6. Fichiers clés du projet

- **`meta-weights.json`** : Poids de méta générés (embarqués comme fallback hors ligne dans l'overlay, et servis via `https://raw.githubusercontent.com/kariamoss/poe2-overlay-pricing/meta-data/meta-weights.json`).
- **`meta-report.md`** : Rapport détaillé des stats en hausse (`↑`), en baisse (`↓`) et des ajustements de tags par slot.
- **`.cache/meta-sync-snapshot-<ligue>.json`** : Snapshot brut sauvegardé incrémentalement pour reprendre ou recalibrer hors ligne.
- **`.cache/rate-limit-state.json`** : Persistance des fenêtres glissantes GGG côté CLI.
- **`.github/workflows/`** : Workflows `meta-sync.yml` (hebdomadaire) et `release.yml` (tags `v*`).
- **`docs/STATE.md`** : État complet de l'architecture et historique des jalons.