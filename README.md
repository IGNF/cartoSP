# cartoSP

## Présentation du projet

Ce projet vise à développer un outil de cartographie des accueils de services publics et d'aide à la décision.

### Participants 

- Agence nationale de la cohésion des territoires (ANCT)
- Direction interministérielle de la Transformation publique (DITP)
- Direction de l'information légale et administrative (DILA)
- Institut national de l'information géographique et forestière (IGN)
- Institut national de la statistique et des études économiques (INSEE)

### Accès rapides

- __Discussions__ : [accès aux discussions](https://github.com/IGNF/cartoSP/discussions) 
- __Propositions de fonctionnalités + retours sur les développements__ : [accès aux issues](https://github.com/IGNF/cartoSP/issues)  
- __Roadmap + backlog__ : [accès au projet](https://github.com/IGNF/cartoSP/projects?query=is%3Aopen)

$~$

## informations techniques

Le projet utilise [Angular CLI](https://github.com/angular/angular-cli) version 17.3.6.

Exemple d'utilisation de openlayers sur angular :

> **https://dev.to/camptocamp-geo/openlayers-in-an-angular-application-mn1**

### Installer le projet

- Lancez la commande `npm install` pour installer les dépendences.

### Lancer le serveur de développement

- Lancez la commande `ng serve` pour lancer le serveur de dévelopmment. 

- Naviguez sur la page `http://localhost:4200/`. L'application se rechargera automatiquement à chaque modification d'un fichier source. 

### Code scaffolding

- Lancez `ng generate component component-name` pour générer un nouveau composant. 
- Il existe également d'autres commandes `ng generate directive|pipe|service|class|guard|interface|enum|module`.

### Build

- Lancez `ng build` pour compiler le projet. Le build sera ensuite accessible sur le dossier `dist/` .

### Marqueurs des isochrones

Les résultats de l'API isochrone doivent fournir `sp_id`, `x`, `y` (EPSG:4326), `thematique` et `type_structure` dans les propriétés de chaque surface. Le champ `nom` est affiché au survol du point, avec la typologie en repli s'il est absent. Les points de départ utilisent les mêmes icônes que le filtre WFS et sont dédupliqués par `sp_id` entre les isochrones visibles. Si le WFS affiche déjà l'établissement (`cleabs` côté WFS), son marqueur est prioritaire pour conserver les interactions existantes. Masquer ou supprimer un isochrone retire ses points, sauf s'ils restent utilisés par un autre isochrone visible ou affichés par le WFS.

Un clic sur un point de départ ouvre la même fiche de service public que le WFS. Les informations sont réutilisées depuis les points WFS déjà chargés ou récupérées à la demande par `cleabs`, même si le filtre WFS est désactivé ou si le niveau de zoom ne charge pas encore ces points.

Au survol d'un point, les contours de ses isochrones visibles sont accentués avec un fin liseré blanc et leur fond est renforcé par un remplissage supplémentaire de même couleur, à 50 % d'opacité, y compris si le marqueur est affiché par le WFS. La surbrillance disparaît en quittant le point ou la carte, ou en déplaçant la carte, et le remplissage initial est alors retrouvé.

### CSP et Matomo

La configuration `security.autoCsp` reste activée : Angular génère une politique CSP à base de hachages dans le HTML compilé. L'initialisation Matomo est chargée depuis `src/assets/matomo-init.js` avec le nonce dynamique injecté par Nginx, sans script Matomo inline. Le module d'opposition est chargé dynamiquement par le composant de la page « Données personnelles », une fois son conteneur affiché.

La politique Nginx s'applique également. Elle doit autoriser les scripts locaux et `matomo.ign.fr`. La substitution de `random_nonce_value` dans le HTML doit être conservée pour autoriser le chargeur Angular et transmettre le nonce aux styles Angular et au script du module d'opposition. Ne pas ajouter de scripts inline dans les templates Angular ni modifier manuellement les hachages du HTML compilé.

### Tests unitaires

- Lancez `ng test` pour executer les tests unitaires via  [Karma](https://karma-runner.github.io).

### Tests end-to-end 

- Lancez `ng e2e` pour exécuter les tests end-to-end via la platforme choisie. 
(TODO: To use this command, you need to first add a package that implements end-to-end testing capabilities.)

$~$

## Plus d'aide

Pour obtenir plus d'aide sur Angular CLI utilisez `ng help` ou consultez la page [Angular CLI Overview and Command Reference](https://angular.io/cli) .
