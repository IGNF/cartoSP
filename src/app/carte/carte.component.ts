import { Component, OnDestroy, OnInit, Input, ElementRef, Output, EventEmitter, inject } from '@angular/core';

import OlMap from 'ol/Map';
import { bbox as bboxStrategy } from 'ol/loadingstrategy';
import { LayerWFS as GeoportalLayerWFS, LayerMapBox as GeoportalLayerTMS } from "geopf-extensions-openlayers/src";  
import Overlay from 'ol/Overlay';
import Feature from 'ol/Feature';
import Point from 'ol/geom/Point';
import LineString from 'ol/geom/LineString';
import VectorLayer from 'ol/layer/Vector';
import VectorSource from 'ol/source/Vector';
import Cluster from 'ol/source/Cluster';
import { Circle, Fill, Stroke, Style } from 'ol/style';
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
        servicePublicClusterKey: `${point.getCoordinates()[0]}\u0000${point.getCoordinates()[1]}`,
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
  private spiderLayer?: VectorLayer<VectorSource>;
  private expandedCluster?: Feature;
  private expandedClusterKey?: string;
  private spiderAnimation?: number;
  private spiderClosing = false;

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
        candidate instanceof Feature &&
          (candidate.get('isochroneMarker') === true || candidate.get('spiderMember') === true)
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
    if (this.clusterLayer) {
      this.clusterLayer.setMap(null);
      const source = this.clusterLayer.getSource();
      source?.setSource(null);
      this.clusterLayer.dispose();
      this.clusterLayer = undefined;
    }
    if (this.spiderAnimation !== undefined) {
      cancelAnimationFrame(this.spiderAnimation);
    }
    if (this.spiderLayer) {
      this.spiderLayer.setMap(null);
      this.spiderLayer.dispose();
      this.spiderLayer = undefined;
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

    this.spiderLayer = new VectorLayer({
      source: new VectorSource(),
      style: feature => this.spiderStyle(wfsLayer, feature as Feature),
    });
    this.spiderLayer.setMap(this.map);

    this.listeners.push(this.map.on('click', event => {
      const hitSpiderMember = this.map.forEachFeatureAtPixel(event.pixel, feature =>
        feature.get('spiderMember') === true ? feature : undefined
      );
      if (hitSpiderMember) {
        return;
      }
      if (this.expandedCluster) {
        this.closeSpider();
        return;
      }
      const cluster = this.map.forEachFeatureAtPixel(event.pixel, feature => {
        const members = feature.get('features') as Feature[] | undefined;
        return feature.get('servicePublicCluster') === true && members && members.length > 1
          ? feature
          : undefined;
      });
      if (!cluster) {
        this.closeSpider();
        return;
      }

      const members = cluster.get('features') as Feature[];
      this.openSpider(wfsLayer, cluster as Feature, members);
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

  private spiderStyle(wfsLayer: GeoportalLayerWFS, feature: Feature): Style | Style[] {
    if (feature.get('spiderOrigin') === true) {
      return new Style({
        image: new Circle({
          radius: 5,
          fill: new Fill({ color: '#ffffff' }),
          stroke: new Stroke({ color: '#000091', width: 2 }),
        }),
        zIndex: 3,
      });
    }
    if (feature.get('spiderLink') === true) {
      return new Style({
        stroke: new Stroke({
          color: 'rgba(22, 22, 22, 0.65)',
          width: 2.5,
          lineDash: [4, 4],
        }),
        zIndex: 1,
      });
    }

    const original = feature.get('spiderOriginal') as Feature | undefined;
    if (!original) {
      return [];
    }
    const resolution = this.map.getView().getResolution() ?? 1;
    const styleFunction = original.getStyleFunction() ?? wfsLayer.getStyleFunction();
    const pointStyle = styleFunction?.(original, resolution);
    if (pointStyle) {
      const styles = Array.isArray(pointStyle) ? pointStyle : [pointStyle];
      styles.forEach(style => style.setZIndex(4));
      return styles;
    }
    return new Style({
      image: new Circle({
        radius: 7,
        fill: new Fill({ color: '#000091' }),
        stroke: new Stroke({ color: '#ffffff', width: 2 }),
      }),
      zIndex: 2,
    });
  }

  private openSpider(
    wfsLayer: GeoportalLayerWFS,
    cluster: Feature,
    members: Feature[],
  ): void {
    this.closeSpider();
    this.expandedCluster = cluster;
    this.expandedClusterKey = cluster.get('servicePublicClusterKey');
    this.clusterLayer?.getSource()?.removeFeature(cluster);

    const source = this.spiderLayer?.getSource();
    const geometry = cluster.getGeometry();
    if (!source || !(geometry instanceof Point)) {
      return;
    }

    const origin = geometry.getCoordinates();
    const originPixel = this.map.getPixelFromCoordinate(origin);
    const radius = Math.min(110, Math.max(52, 20 + members.length * 11));
    const links: Feature<LineString>[] = [];
    const markers: Feature<Point>[] = [];
    const originMarker = new Feature<Point>({
      geometry: new Point(origin),
      spiderOrigin: true,
    });

    members.forEach((member, index) => {
      const angle = (index / members.length) * Math.PI * 2;
      const destination = this.map.getCoordinateFromPixel([
        originPixel[0] + Math.cos(angle) * radius,
        originPixel[1] + Math.sin(angle) * radius,
      ]);
      const marker = new Feature<Point>({
        ...member.getProperties(),
        geometry: new Point(origin),
        spiderMember: true,
        spiderOriginal: member,
        spiderDestination: destination,
      });
      const link = new Feature<LineString>({
        geometry: new LineString([origin, origin]),
        spiderLink: true,
        spiderMarker: marker,
      });
      links.push(link);
      markers.push(marker);
    });
    source.addFeatures([originMarker, ...links, ...markers]);

    const duration = 420;
    const start = performance.now();
    const animate = (time: number) => {
      const progress = Math.min(1, (time - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      markers.forEach((marker, index) => {
        const destination = marker.get('spiderDestination') as number[];
        const position = [
          origin[0] + (destination[0] - origin[0]) * eased,
          origin[1] + (destination[1] - origin[1]) * eased,
        ];
        marker.getGeometry()?.setCoordinates(position);
        links[index]?.getGeometry()?.setCoordinates([origin, position]);
      });
      if (progress < 1) {
        this.spiderAnimation = requestAnimationFrame(animate);
      } else {
        this.spiderAnimation = undefined;
      }
    };
    this.spiderAnimation = requestAnimationFrame(animate);
    this.map.once('movestart', () => this.closeSpider());
  }

  private closeSpider(): void {
    if (this.spiderAnimation !== undefined) {
      cancelAnimationFrame(this.spiderAnimation);
      this.spiderAnimation = undefined;
    }
    if (!this.expandedCluster || this.spiderClosing) {
      this.restoreSpiderCluster();
      return;
    }

    this.spiderClosing = true;
    const source = this.spiderLayer?.getSource();
    const clusterGeometry = this.expandedCluster.getGeometry();
    if (!source || !(clusterGeometry instanceof Point)) {
      this.restoreSpiderCluster();
      return;
    }

    const origin = clusterGeometry.getCoordinates();
    const markers = source.getFeatures().filter(feature =>
      feature.get('spiderMember') === true
    ) as Feature<Point>[];
    const starts = markers.map(marker => marker.getGeometry()?.getCoordinates() ?? origin);
    const links = markers.map(marker =>
      source.getFeatures().find(feature => feature.get('spiderMarker') === marker) as Feature<LineString> | undefined
    );
    const duration = 320;
    const start = performance.now();
    const animate = (time: number) => {
      const progress = Math.min(1, (time - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      markers.forEach((marker, index) => {
        const from = starts[index];
        const position = [
          from[0] + (origin[0] - from[0]) * eased,
          from[1] + (origin[1] - from[1]) * eased,
        ];
        marker.getGeometry()?.setCoordinates(position);
        links[index]?.getGeometry()?.setCoordinates([origin, position]);
      });
      if (progress < 1) {
        this.spiderAnimation = requestAnimationFrame(animate);
      } else {
        this.spiderAnimation = undefined;
        this.restoreSpiderCluster();
      }
    };
    this.spiderAnimation = requestAnimationFrame(animate);
  }

  private restoreSpiderCluster(): void {
    this.spiderLayer?.setVisible(false);
    this.spiderLayer?.getSource()?.clear();
    const clusterSource = this.clusterLayer?.getSource();
    if (this.expandedCluster && clusterSource && !clusterSource.hasFeature(this.expandedCluster)) {
      clusterSource.addFeature(this.expandedCluster);
    }
    this.expandedCluster = undefined;
    this.expandedClusterKey = undefined;
    this.spiderClosing = false;
    this.spiderLayer?.changed();
    clusterSource?.changed();
    this.map.renderSync();
    this.spiderLayer?.setVisible(true);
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

}