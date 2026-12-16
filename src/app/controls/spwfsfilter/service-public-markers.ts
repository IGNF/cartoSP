import { Icon, Style } from 'ol/style';

export const SELECTED_SERVICE_PUBLIC_STYLE = new Style({
  zIndex: 5,
  image: new Icon({
    anchor: [0.5, 37],
    anchorXUnits: 'fraction',
    anchorYUnits: 'pixels',
    src: 'assets/images/mapmarker/pin.svg',
  }),
});

export const SERVICE_PUBLIC_MARKER_PATHS: Readonly<Record<string, string>> = {
  'Administration locale': 'assets/images/mapmarker/administrations-locales/',
  'Santé': 'assets/images/mapmarker/sante/',
  'Social': 'assets/images/mapmarker/social/',
  'Travail, emploi, formation': 'assets/images/mapmarker/emploi-formation/',
  'Economie, finances, consommation': 'assets/images/mapmarker/finance/',
  'Droit, justice': 'assets/images/mapmarker/droit-justice/',
  'Environnement, logement, transports': 'assets/images/mapmarker/environnement/',
  'Sécurité, défense': 'assets/images/mapmarker/securite/',
  'Enseignement': 'assets/images/mapmarker/enseignement/',
  'Services de proximité': 'assets/images/mapmarker/services-proximite/',
};
