# meteo-overlay

Effets météo animés **par-dessus** un tableau de bord Home Assistant : soleil, étoiles, nuages, brouillard, pluie, neige, grêle et éclairs. Les clics passent au travers.

*Animated weather effects on top of your Home Assistant dashboard (clicks go through). Card type: `custom:meteo-overlay`.*

![Aperçu des effets](apercu.gif)

## Installation avec HACS

1. HACS → menu ⋮ → Dépôts personnalisés
2. Coller l'adresse de ce dépôt, type **Tableau de bord**
3. Installer, puis recharger la page

## Installation à la main

1. Copier `meteo-overlay.js` dans `/config/www/`
2. Paramètres → Tableaux de bord → Ressources → ajouter `/local/meteo-overlay.js` (module JavaScript)

## Utilisation

Ajouter la carte une fois sur la vue voulue :

```yaml
type: custom:meteo-overlay
entity: weather.ma_ville
intensite: 1
```

| Option | Rôle |
| --- | --- |
| `entity` | Entité météo. Sans elle, la carte en choisit une (Météo-France en priorité). |
| `intensite` | Force de l'effet, `1` par défaut. |
| `test` | Force un temps pour essayer : `sunny`, `clear-night`, `partlycloudy`, `cloudy`, `windy`, `windy-variant`, `fog`, `rainy`, `pouring`, `snowy`, `snowy-rainy`, `hail`, `lightning`, `lightning-rainy`. |

La nuit (d'après `sun.sun`), le soleil est remplacé par des étoiles. L'animation est limitée à 30 images par seconde et s'arrête quand la page est masquée.

## Licence

MIT
