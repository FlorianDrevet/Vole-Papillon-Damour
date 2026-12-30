# Maquettes — Lien vers le site des livres

- **Canvas Claude Design** : https://claude.ai/artifact/P982kZgYvM9D5JUJEFkG4R (privé), validé et
  exporté le 2026-12-29, version `1798562202-5087`.
- **Aperçus** : `preview/index.html` donne le sommaire. Chaque page montre **un état figé** ; les
  boutons n'y réagissent pas. Le comportement est dans la spec.
- **Sources** : `sources/`. `Main.dc.html` contient tous les états, `decouvrir.css` tous les styles.
  Le markup `<sc-if>` et `{{…}}` est propre à l'outil de maquette : le traduire en Angular.
- **Animations** : `preview/images/demos/{1..4}-{d,m}.webp` et leurs images fixes `-fixe.webp`
  (`d` : 800 × 500, `m` : 624 × 704). Ce sont les fichiers à livrer.

## Lire ces maquettes

- Couleurs et polices : jetons de `src/Website/tailwind.config.js`, jamais d'hexadécimal en dur
  (`docs/bourse-aux-livres/maquettes/catalogue/V2-CONVENTION.md`).
- Le reste de l'accueil (bandeau, héros, agenda) n'est qu'un décor : ne pas le modifier.
- Ordinateur et mobile partagent la même source. Une zone masquée à la largeur de la page existe
  donc dans son HTML ; se fier au tableau.

| Fichier `preview/` | Écran | Zones à regarder | Spec |
|---|---|---|---|
| `Main.html` | E2 étape 1, ordinateur | `E2-visite`, `E2-animation`, `E2-pause`, `E2-fermer`, `E2-plus-tard`, `E2-etapes`, `E2-texte-1`, `E2-cta-1` | RG-05 à RG-11 |
| `E2-Visite-2.html`, `E2-Visite-3.html`, `E2-Visite-4.html` | E2 étapes 2 à 4, ordinateur | `E2-texte-n`, `E2-cta-n` | § 3 E2 |
| `E2-Mobile-1.html` à `E2-Mobile-4.html` | E2, mobile | mêmes zones | § 3 E2 |
| `E1-Accueil.html`, `E1-Accueil-mobile.html` | E1 et E3 | `E1-bouton-livres`, `E1-badge-nouveau`, `E1-lien-livres-mobile`, `E3-*` | RG-01 à RG-04 |
| `E1-Compact.html` | E1 à 1240 px | `E1-bouton-livres` | RG-03 |
| `E1-Indice.html`, `E1-Indice-mobile.html` | E1, indice | `E1-indice`, `E1-indice-mobile` | RG-09 |
| `E1-Menu-mobile.html` | E1, menu ouvert | `E1-menu-mobile`, `E1-carte-menu` | § 3 E1 |
