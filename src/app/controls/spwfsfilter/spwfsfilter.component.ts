import { Component, OnInit, Input, ElementRef, inject } from '@angular/core';

import Map from 'ol/Map';
import Control from 'ol/control/Control';
import { WfsFilter } from "geopf-extensions-openlayers/src";
import { SERVICE_PUBLIC_MARKER_PATHS } from './service-public-markers';

@Component({
    selector: 'app-spwfsfilter',
    imports: [],
    template: '',
    styles: []
})
export class SpwfsfilterComponent implements OnInit {
  private elementRef = inject(ElementRef);

  @Input() map!: Map;
  control!: Control;

  ngOnInit() {

    const ThemesInfo = {
        "Administration locale": {
            markerPath: SERVICE_PUBLIC_MARKER_PATHS['Administration locale'],
            topologies: [
                "Conseil départemental",
                "France services",
                "Mairie",
                "Point d'accueil numérique (Préfecture et Sous-préfecture)",
                "Préfecture",
                "Sous-préfecture"
            ]
        },
        "Santé" : {
            markerPath: SERVICE_PUBLIC_MARKER_PATHS['Santé'],
            topologies: [
                "Centre de Santé",
                "Centre hospitalier (CH)",
                "Centre hospitalier régional (CHR)",
                "Centre hospitalier universitaire (CHU)",
                "France Santé",
                "Maison de santé"        
            ]
        },
        "Social" : {
            markerPath: SERVICE_PUBLIC_MARKER_PATHS['Social'],
            topologies: [
                "Caisse d'allocations familiales (Caf)",
                "Caisse d'assurance retraite et de la santé au travail (Carsat)",
                "Caisse primaire d’assurance maladie (CPAM)",
                "Centre communal d'action sociale (CCAS)",
                "Centre local information coordination P.A (Clic)",
                "Centre social",
                "Maison départementale des personnes handicapées (MDPH)",
                "Maison départementale des solidarités (MDS)",
                "Mutualité sociale agricole (MSA)",
                "Union de recouvrement des cotisations de sécurité sociale et d’allocations familiales (Urssaf)"        
            ]
        },
        "Travail, emploi, formation": {
            markerPath: SERVICE_PUBLIC_MARKER_PATHS['Travail, emploi, formation'],
            topologies: [
                "France Travail",
                "Mission locale pour l'insertion professionnelle et sociale des jeunes (16-25 ans)"
            ]
        },
        "Economie, finances, consommation" : {
            markerPath: SERVICE_PUBLIC_MARKER_PATHS['Economie, finances, consommation'],
            topologies: [
                "Service de gestion comptable ou trésorerie",
                "Service départemental des impôts foncier (SDIF)",
                "Service des impôts des entreprises (SIE)",
                "Service des impôts des particuliers (SIP)"
            ]
        },
        "Droit, justice": {
            markerPath: SERVICE_PUBLIC_MARKER_PATHS['Droit, justice'],
            topologies: [
                "Bureau d'aide aux victimes du tribunal judiciaire",
                "Maison de justice",
                "Point-justice",
                "Tribunal de proximité",
                "Tribunal judiciaire"

            ]
        },
        "Environnement, logement, transports":  {
            markerPath: SERVICE_PUBLIC_MARKER_PATHS['Environnement, logement, transports'],
            topologies: [
                "Agence départementale d'information sur le logement (Adil)",
                "Agence nationale de l'habitat (ANAH) - réseau local",
                "Espace conseil France rénov'"
            ]
        },
        "Sécurité, défense":  {
            markerPath: SERVICE_PUBLIC_MARKER_PATHS['Sécurité, défense'],
            topologies: [
                "Brigade de gendarmerie",
                "Commissariat de police"
            ]
        },
        "Enseignement": {
            markerPath: SERVICE_PUBLIC_MARKER_PATHS['Enseignement'],
            topologies: [
                "Collège",
                "Direction de services départementaux de l'Éducation nationale (Dsden) ",
                "École maternelle",
                "École primaire",
                "Lycée",
                "Rectorat"
            ]
        },
        "Services de proximité": {
            markerPath: SERVICE_PUBLIC_MARKER_PATHS['Services de proximité'],
            topologies: [
                "Bureau de poste",
                "Agence postale",
                "La Poste relais"
            ]
        }
    };

    const options = {
            position: "top-left",
            panel: true,
            cartospLayerName: "IGNF_CARTO-SP_SERVICES-PUBLICS:__infos",
            cartospThemesInfo: ThemesInfo,
            collapsed: false,
    };
    
    if (typeof window !== 'undefined' && window.innerWidth < 825) {
        options.collapsed = true;
    }

    this.control = new WfsFilter(options);

    this.map.addControl(this.control);
  }
}
