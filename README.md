<!-- readme-explicatif-fr -->

# Silo · Une architecture qui évolue dans le temps

Explorer et exporter des compositions architecturales procédurales, avec des styles, une évolution et une scène 3D.

*Version documentée sur la branche `main`, révision `2c1f4349`.*

![Vue 3D de Silo dans la version web.](docs/readme/01-apercu.webp)

*Vue 3D de Silo dans la version web.* [Source](https://github.com/JLG-WOCFR-DEV/silo/blob/2c1f4349b35cfe11fbaafc7a85f00da92702379b/index.html)

## L’idée centrale

Une configuration et une graine alimentent le générateur. La logique d’époque et d’événements détermine l’état à représenter, que le renderer traduit ensuite en volume, coupe ou image.

## Suivre le code

- [`src/architecture/builder.ts`](https://github.com/JLG-WOCFR-DEV/silo/blob/2c1f4349b35cfe11fbaafc7a85f00da92702379b/src/architecture/builder.ts)
- [`src/core/era.ts`](https://github.com/JLG-WOCFR-DEV/silo/blob/2c1f4349b35cfe11fbaafc7a85f00da92702379b/src/core/era.ts)
- [`src/core/rng.ts`](https://github.com/JLG-WOCFR-DEV/silo/blob/2c1f4349b35cfe11fbaafc7a85f00da92702379b/src/core/rng.ts)
- [`src/render/sectionGeometry.ts`](https://github.com/JLG-WOCFR-DEV/silo/blob/2c1f4349b35cfe11fbaafc7a85f00da92702379b/src/render/sectionGeometry.ts)
- [`src/render/waterMirror.ts`](https://github.com/JLG-WOCFR-DEV/silo/blob/2c1f4349b35cfe11fbaafc7a85f00da92702379b/src/render/waterMirror.ts)

## Stack technique

TypeScript, Three.js, Vite, simplex-noise, lil-gui et Electron.

## Essayer

Conserver la graine, faire avancer l’époque et comparer la coupe et la vue extérieure. Exporter une vue ou un modèle pour isoler l’état choisi.

Installer les dépendances verrouillées et lancer le serveur de développement.

```sh
npm ci
npm run dev
```

## Pour aller plus loin

- [Tutoriel Nodevember de yapitw, modèle éditorial](https://github.com/yapitw/nodevember/blob/main/2026/day02-furniture-v3-corner/tutorial/README.md)
