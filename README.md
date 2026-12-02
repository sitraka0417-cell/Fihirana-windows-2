# Baiboly sy Fihirana Advantista (Windows)

Novolavolain'i **Sitraka Nambinintsoa** · sitraka0417@gmail.com · 034 80 175 59

Version Windows (Electron + installateur NSIS) misy ny Baiboly 6 dikan-teny, ny fihirana Advantista (malagasy, frantsay, anglisy),
ny fihirana an'ny ankizy ary ny **projection** amin'ny ecran faharoa.

## Fametrahana (olona mampiasa)
Alaivo ny `Baiboly-Fihirana-Setup.exe` (Release « windows ») dia alefaso. Mety ho hita ny hafatra Windows SmartScreen
(satria tsy misy sonia nomerika): tsindrio **Fanazavana fanampiny → Alefaso ihany**.
Ny fanavaozana dia atao fotsiny amin'ny fametrahana ny setup vaovao eo ambonin'ny taloha: **tsy very ny angona** (tiana, hira novana, tetikasa, fanovana…)
satria voatahiry ao amin'ny `%APPDATA%\Baiboly sy Fihirana Advantista`.

## Fanafohezana (touche)
| Touche | Asa |
|---|---|
| `<` / `>` (na ← / →) | Hira : andininy teo aloha / manaraka · Baiboly : andininy teo aloha / manaraka · Tetikasa : pejy |
| `R` | Hira : mampiseho / manala ny refrain (akaiky indrindra) — ny faharoa dia mankany amin'ny andininy manaraka |
| `↑` / `↓` | Baiboly : andininy teo aloha / manaraka |
| `B` | Ecran logo (soratra sy sary fampiantranoana) |
| `+` / `-` (na Ctrl + / Ctrl -) | Haben'ny soratra amin'ny projection |
| `→` / `↓` (na `←` / `↑`) | Fihirana : manaraka / teo aloha. Rehefa tsindrina ny « Projeter » dia **lohateny** (laharana, anarana, mpanoratra, tonalité) no miseho aloha ; `→` na `↓` no mandeha any amin'ny andininy 1 |
| `R` (na bokotra « R auto ») | Fihirana : refrain ; « R auto » dia mampiseho ny refrain aorian'ny andininy tsirairay |
| `Ctrl` + `Espace` | Audio : lalao / pause ny hira na ny toko miseho |
| `Ctrl` + `↑` / `Ctrl` + `↓` | Hanampy / hampihena ny haben'ny soratra amin'ny projection |
| `Échap` | Baiboly : manala ny safidy sy ny menu |
| `/` na `Ctrl+K` | Baiboly : mandeha any amin'ny fitadiavana boky |

## Baiboly
* Sokafy ny **Projeter** (any ambony) → ny andininy tsindrina dia mandeha eo amin'ny projection (andininy iray ihany, mifanolo isaky ny tsindry).
  Tsindrio indray ny **Projeter** hanalana azy. Ny fanovana dikan-teny dia tsy manala ny andininy projeté.
* Fitadiavana boky : soraty ohatra `ton` → ↑ ↓ hisafidy → Entrée → soraty ny laharan'ny toko (ohatra `1` `6` = 16) → Entrée → andininy → Entrée.
* Tsindrio ny andininy → eo ambany ny safidy : Adika, Loko, Tiana ; ary « Hampitaha » any ambony. Tsindrio indray ny andininy voafidy hanala ny safidy ;
  rehefa tsy misy voafidy intsony dia miala ny menu. Tsy miseho ny menu raha tsindrina fotsiny ny andininy (mandeha na tsy mandeha ny projection) ;
  **Ctrl + tsindry** foana no manokatra ny menu (ary avy eo tsy mila Ctrl intsony hanampiana andininy hafa).
* Ao amin'ny dock havanana : fandaharana « Vao avy naseho » (historique) azo averina projeter.

## Fihirana
* Sokajy : Malagasy, Frantsay, Anglisy, Hiran'ny Ankizy + **sokajy manokana** (＋ Sokajy vaovao) misy hira ary laharana.
* **✎ Hanova** : afaka manitsy ny hira rehetra (andininy, refrain, filaharana) ; azo averina ny tany am-boalohany.
* **Projeter** → `<` `>` ary `R`.

## Tetikasa
Pejy maro (lohateny, lohateny kely, votoatiny) misy loko/endrika azo ovaina ao anatin'ny teny iray na maromaro. Voatahiry ho an'ny manaraka.

## Fanovana
Endrika (maizina/mazava), loko, ecran de projection, **fond** ho an'ny Baiboly / Fihirana / Tetikasa (sary na video : png, jpg, gif, mp4, webm ;
**AVI/MKV** dia mety tsy hilalao — ovay MP4), **rognage**, **style de police**, tahiry (sauvegarde).

## Fanamboarana ny installateur (GitHub Actions)
1. Ataovy ao amin'ny repo GitHub (ohatra `Fihirana-windows-2`) ny votoatin'ity dossier ity.
2. Any amin'ny **Actions** : « Windows installer » (mandeha ho azy rehefa push, na *Run workflow*).
3. Rohy mivantana : `https://github.com/sitraka0417-cell/Fihirana-windows-2/releases/download/windows/Baiboly-Fihirana-Setup.exe`

Fanamboarana eo an-toerana : `npm install` ary `npm run dist` (sorona ao `dist/`). Fitsapana : `npm start`.
