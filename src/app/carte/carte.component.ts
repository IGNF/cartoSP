import { Component, OnDestroy, OnInit, Input, ElementRef, Output, EventEmitter, inject } from '@angular/core';

import OlMap from 'ol/Map';
import { bbox as bboxStrategy } from 'ol/loadingstrategy';
import { LayerWFS as GeoportalLayerWFS, LayerMapBox as GeoportalLayerTMS } from "geopf-extensions-openlayers/src";  
import Overlay from 'ol/Overlay';
import Feature from 'ol/Feature';
import Point from 'ol/geom/Point';
import VectorLayer from 'ol/layer/Vector';
import Cluster from 'ol/source/Cluster';
import { Style } from 'ol/style';
import Icon from 'ol/style/Icon';
import { EventsKey } from 'ol/events';
import { unByKey } from 'ol/Observable';

class ExactCoordinateCluster extends Cluster<Feature> {
  protected override cluster(): void {
    if (!this.source) {
      return;
    }

    const groups = new Map<string, { point: Point; features: Feature[] }>();
    for (const feature of this.source.getFeatures()) {
      const geometry = this.geometryFunction(feature);
      if (!geometry) {
        continue;
      }
      const [x, y] = geometry.getCoordinates();
      const key = `${x}\u0000${y}`;
      const group = groups.get(key);
      if (group) {
        group.features.push(feature);
      } else {
        groups.set(key, { point: geometry, features: [feature] });
      }
    }

    this.features.length = 0;
    for (const { point, features } of groups.values()) {
      this.features.push(new Feature({
        geometry: point,
        features,
        servicePublicCluster: true,
      }));
    }
  }
}

@Component({
    selector: 'app-carte',
    template: '',
    styleUrl: './carte.component.css',
    imports: []
})
export class CarteComponent implements OnInit, OnDestroy {
  private readonly clusterStyles = new Map<string, Style>();
  private readonly themeColors: Readonly<Record<string, string>> = {
    'Administration locale': '#e1000f',
    'Santé': '#0078b4',
    'Social': '#a73c8b',
    'Travail, emploi, formation': '#e67e00',
    'Economie, finances, consommation': '#2e7d32',
    'Droit, justice': '#6a1b9a',
    'Environnement, logement, transports': '#00857a',
    'Sécurité, défense': '#795548',
    'Enseignement': '#d4a500',
    'Services de proximité': '#546e7a',
  };
  private elementRef = inject(ElementRef);

  @Input() map!: OlMap;
  @Output() loadingComplete = new EventEmitter<void>();
  private readonly listeners: EventsKey[] = [];
  private clusterLayer?: VectorLayer<Cluster<Feature>>;
  private clusterOverlay?: Overlay;

  ngOnInit() {
    const wfsLayer = new GeoportalLayerWFS({
      layer: "IGNF_CARTO-SP_SERVICES-PUBLICS:__infos",
      maxFeatures: 3000,
      olParams : {
        minZoom: 8,
        style: function(){
          return undefined;
        },
        sourceParams: {
          strategy: bboxStrategy,
        }
      }
    });

    this.map.setLayers([
      new GeoportalLayerTMS({
        layer: "PLAN.IGN",
        style: "desaturated-ign"
      }, {declutter: true}),
      new GeoportalLayerTMS({
        layer: "ADMIN_EXPRESS",
        style: "simpleadminexpress"
      }),
      wfsLayer
    ]); 

    this.map.setTarget(this.elementRef.nativeElement);
    this.setupServicePublicClusters(wfsLayer);

    // Signal loading complete when map finishes initial render
    /*this.map.once('loadend', () => {
      this.loadingComplete.emit();
    });*/

    const overlay = new Overlay({
      //@ts-expect-error The overlay element is not recognized by TypeScript, but it exists in the DOM.
      element: document.getElementById("tooltip-feature")
    });
    
    // Event pour afficher le tooltip lorsque la souris passe sur un point SP
    this.map.on('pointermove', function (evt) {
      if (evt.dragging) {
        //@ts-expect-error The tooltip element is not recognized by TypeScript, but it exists in the DOM.
        document.getElementById("tooltip-feature").style.visibility = 'hidden';
        evt.map.getTargetElement().style.cursor = '';
        return;
      }

      const hitFeatures = evt.map.getFeaturesAtPixel(evt.pixel);
      const cluster = hitFeatures.find(candidate =>
        candidate instanceof Feature && candidate.get('servicePublicCluster') === true
      ) as Feature | undefined;
      const members = cluster?.get('features') as Feature[] | undefined;

      if (members && members.length > 1) {
        //@ts-expect-error The tooltip element is not recognized by TypeScript, but it exists in the DOM.
        document.getElementById("tooltip-feature").style.visibility = 'hidden';
        evt.map.getTargetElement().style.cursor = 'pointer';
        return;
      }

      const feature = members?.[0] ?? hitFeatures.find(candidate =>
        candidate instanceof Feature && candidate.get('isochroneMarker') === true
      ) as Feature | undefined;
      
      if(feature){
        const coordinate = evt.coordinate;
        //@ts-expect-error The tooltip element is not recognized by TypeScript, but it exists in the DOM.
        document.getElementById("tooltip-feature").textContent = feature.get('nom') ?? feature.get('typologie');
        
        overlay.setPosition(coordinate);
        overlay.setOffset([10,12]);

        //@ts-expect-error The tooltip element is not recognized by TypeScript, but it exists in the DOM.
        document.getElementById("tooltip-feature").style.visibility = 'visible';
        evt.map.getTargetElement().style.cursor = 'pointer';
      }else{
        //@ts-expect-error The tooltip element is not recognized by TypeScript, but it exists in the DOM.
        document.getElementById("tooltip-feature").style.visibility = 'hidden';
        evt.map.getTargetElement().style.cursor = '';
      }
    });

    // event pour cacher le tooltip lorsque la souris quitte le point SP
    this.map.getTargetElement().addEventListener('pointerleave', function () {
      //@ts-expect-error The tooltip element is not recognized by TypeScript, but it exists in the DOM.
      document.getElementById("tooltip-feature").style.visibility = 'hidden';
    });

    this.map.addOverlay(overlay);
  }

  ngOnDestroy(): void {
    unByKey(this.listeners);
    if (this.clusterOverlay) {
      this.map.removeOverlay(this.clusterOverlay);
      this.clusterOverlay = undefined;
    }
    if (this.clusterLayer) {
      this.clusterLayer.setMap(null);
      const source = this.clusterLayer.getSource();
      source?.setSource(null);
      this.clusterLayer.dispose();
      this.clusterLayer = undefined;
    }
    this.clusterStyles.clear();
  }


  private setupServicePublicClusters(wfsLayer: GeoportalLayerWFS): void {
    const source = wfsLayer.getSource();
    if (!source) {
      throw new Error('Services publics WFS layer source is required for clustering.');
    }

    const clusterSource = new ExactCoordinateCluster({
      source,
      geometryFunction: feature => {
        if (!this.isFeatureRendered(wfsLayer, feature as Feature)) {
          return null;
        }
        const geometry = feature.getGeometry();
        return geometry?.getType() === 'Point' ? geometry as Point : null;
      },
    });
    const clusterLayer = new VectorLayer({
      source: clusterSource,
      minZoom: 8,
      style: (cluster, resolution) => this.clusterStyle(wfsLayer, cluster as Feature, resolution),
    });

    wfsLayer.set('clusterLayer', clusterLayer);
    wfsLayer.setOpacity(0);
    clusterLayer.setVisible(wfsLayer.getVisible());
    clusterLayer.setMap(this.map);
    this.clusterLayer = clusterLayer;

    let changingVisibility = false;
    this.listeners.push(
      wfsLayer.on('change:visible', () => {
        if (!changingVisibility) {
          changingVisibility = true;
          clusterLayer.setVisible(wfsLayer.getVisible());
          changingVisibility = false;
        }
      }),
      wfsLayer.on('change', () => clusterSource.refresh()),
    );

    const popupElement = this.createClusterPopup();
    this.clusterOverlay = new Overlay({
      element: popupElement,
      positioning: 'bottom-center',
      offset: [0, -24],
      stopEvent: true,
    });
    this.map.addOverlay(this.clusterOverlay);

    this.listeners.push(this.map.on('click', event => {
      const cluster = this.map.forEachFeatureAtPixel(event.pixel, feature => {
        const members = feature.get('features') as Feature[] | undefined;
        return feature.get('servicePublicCluster') === true && members && members.length > 1
          ? feature
          : undefined;
      });
      if (!cluster) {
        popupElement.hidden = true;
        this.clusterOverlay?.setPosition(undefined);
        return;
      }

      const members = cluster.get('features') as Feature[];
      this.showClusterPopup(popupElement, members);
      this.clusterOverlay?.setPosition((cluster.getGeometry() as Point).getCoordinates());
    }));
  }

  private clusterStyle(
    wfsLayer: GeoportalLayerWFS,
    cluster: Feature,
    resolution: number,
  ): Style | Style[] {
    const members = cluster.get('features') as Feature[] | undefined;
    if (!members?.length) {
      return [];
    }
    if (members.length === 1) {
      const styleFunction = members[0].getStyleFunction() ?? wfsLayer.getStyleFunction();
      return styleFunction?.(members[0], resolution) ?? [];
    }
    const counts = new Map<string, number>();
    members.forEach(member => {
      const theme = String(member.get('thematique') ?? 'Autre');
      counts.set(theme, (counts.get(theme) ?? 0) + 1);
    });
    const size = members.length > 99 ? 48 : members.length > 9 ? 42 : 36;
    const signature = `${size}:${[...counts]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([theme, count]) => `${theme}:${count}`)
      .join('|')}`;
    let style = this.clusterStyles.get(signature);
    if (!style) {
      style = this.createPieClusterStyle(counts, size, members.length);
      this.clusterStyles.set(signature, style);
    }
    return style;
  }

  private createPieClusterStyle(counts: ReadonlyMap<string, number>, size: number, total: number): Style {
    const canvas = document.createElement('canvas');
    const scale = window.devicePixelRatio || 1;
    canvas.width = size * scale;
    canvas.height = size * scale;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Cannot render service public cluster: 2D canvas is unavailable.');
    }
    context.scale(scale, scale);

    const center = size / 2;
    const radius = center - 2;
    let startAngle = -Math.PI / 2;
    const sortedCounts = [...counts].sort(([left], [right]) => left.localeCompare(right));
    for (const [theme, count] of sortedCounts) {
      const endAngle = startAngle + (count / total) * Math.PI * 2;
      context.beginPath();
      context.moveTo(center, center);
      context.arc(center, center, radius, startAngle, endAngle);
      context.closePath();
      context.fillStyle = this.themeColors[theme] ?? '#607d8b';
      context.fill();
      context.strokeStyle = '#ffffff';
      context.lineWidth = 1.5;
      context.stroke();
      startAngle = endAngle;
    }

    context.beginPath();
    context.arc(center, center, Math.max(9, radius * 0.48), 0, Math.PI * 2);
    context.fillStyle = 'rgba(255, 255, 255, 0.94)';
    context.fill();
    context.strokeStyle = 'rgba(0, 0, 0, 0.18)';
    context.lineWidth = 1;
    context.stroke();
    context.fillStyle = '#161616';
    context.font = `700 ${total > 99 ? 11 : 12}px Arial`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(String(total), center, center + 0.5);

    return new Style({
      image: new Icon({
        img: canvas,
        width: size,
        height: size,
      }),
    });
  }

  private isFeatureRendered(wfsLayer: GeoportalLayerWFS, feature: Feature): boolean {
    const resolution = this.map.getView().getResolution();
    if (resolution === undefined) {
      return false;
    }
    const styleFunction = feature.getStyleFunction() ?? wfsLayer.getStyleFunction();
    const style = styleFunction?.(feature, resolution);
    return Array.isArray(style) ? style.length > 0 : style != null;
  }

  private createClusterPopup(): HTMLElement {
    const popup = document.createElement('section');
    popup.className = 'cartosp-cluster-tooltip';
    popup.hidden = true;
    popup.setAttribute('aria-label', 'Services publics du groupe');
    popup.setAttribute('role', 'status');
    return popup;
  }

  private showClusterPopup(popup: HTMLElement, members: Feature[]): void {
    popup.replaceChildren();

    const title = document.createElement('strong');
    title.className = 'cartosp-cluster-tooltip__title';
    title.textContent = `${members.length} services publics`;
    popup.appendChild(title);

    const list = document.createElement('ul');
    list.className = 'cartosp-cluster-tooltip__list';
    members
      .slice()
      .sort((left, right) => this.featureLabel(left).localeCompare(this.featureLabel(right)))
      .forEach(member => {
        const item = document.createElement('li');
        const name = document.createElement('strong');
        name.textContent = this.featureLabel(member);
        item.appendChild(name);
        const typology = member.get('typologie');
        if (typeof typology === 'string' && typology.trim() && typology !== name.textContent) {
          const description = document.createElement('span');
          description.className = 'cartosp-cluster-tooltip__typology';
          description.textContent = typology;
          item.appendChild(description);
        }
        list.appendChild(item);
      });
    popup.appendChild(list);
    popup.hidden = false;
  }

  private featureLabel(feature: Feature): string {
    const label = feature.get('nom') ?? feature.get('typologie');
    return typeof label === 'string' && label.trim() ? label : 'Service public';
  }

}