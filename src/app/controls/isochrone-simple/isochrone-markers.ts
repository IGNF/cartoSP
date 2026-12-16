import Feature from 'ol/Feature';
import OlMap from 'ol/Map';
import { unByKey } from 'ol/Observable';
import { EventsKey } from 'ol/events';
import { asArray } from 'ol/color';
import Point from 'ol/geom/Point';
import VectorLayer from 'ol/layer/Vector';
import { fromLonLat } from 'ol/proj';
import VectorSource from 'ol/source/Vector';
import { Fill, Icon, Stroke, Style } from 'ol/style';
import { SELECTED_SERVICE_PUBLIC_STYLE, SERVICE_PUBLIC_MARKER_PATHS } from '../spwfsfilter/service-public-markers';

type IsochroneLayer = VectorLayer<VectorSource>;

export class IsochroneMarkers {
  readonly highlightLayer = new VectorLayer({
    source: new VectorSource(),
    style: feature => {
      const color = feature.get('color') ?? '#ff0000';
      const [red, green, blue] = asArray(color);
      return [
        new Style({
          fill: new Fill({ color: [red, green, blue, 0.5] }),
          stroke: new Stroke({ color: '#ffffff', width: 5 }),
        }),
        new Style({ stroke: new Stroke({ color, width: 3 }) }),
      ];
    },
  });

  readonly layer = new VectorLayer({
    source: new VectorSource<Feature<Point>>(),
    style: (feature, resolution) => {
      const id = String(feature.getId());
      const owners = this.owners.get(id);
      if (!owners?.some(layer => layer.isVisible(this.map.getView()) && layer.getOpacity() > 0)) {
        return undefined;
      }

      const wfsFeature = this.getWfsFeatures().get(id);
      const wfsRenderingLayer = this.wfsLayer.get('clusterLayer') ?? this.wfsLayer;
      if (wfsFeature && wfsRenderingLayer.isVisible(this.map.getView()) && wfsRenderingLayer.getOpacity() > 0) {
        const styleFunction = wfsFeature.getStyleFunction() ?? this.wfsLayer.getStyleFunction();
        const style = styleFunction?.(wfsFeature, resolution);
        if (Array.isArray(style) ? style.length > 0 : !!style) {
          return undefined;
        }
      }
      return feature.get('selected') === true ? SELECTED_SERVICE_PUBLIC_STYLE : this.styles.get(id);
    },
  });

  private readonly isochrones = new Map<IsochroneLayer, EventsKey[]>();
  private readonly owners = new Map<string, IsochroneLayer[]>();
  private readonly styles = new Map<string, Style>();
  private wfsFeatures?: Map<string, Feature>;
  private readonly listeners: EventsKey[];
  private hoveredId?: string;
  private readonly clearHover = () => this.setHoveredId();

  constructor(private map: OlMap, private wfsLayer: IsochroneLayer) {
    // An unmanaged layer stays above the polygons without adding an entry to the layer switcher.
    this.highlightLayer.setMap(map);
    this.layer.setMap(map);
    map.getViewport().addEventListener('pointerleave', this.clearHover);
    this.listeners = [
      map.on('pointermove', event => {
        if (event.dragging) {
          this.clearHover();
          return;
        }
        const id = map.forEachFeatureAtPixel(event.pixel, (feature, layer) => {
          const members = feature.get('features') as Feature[] | undefined;
          if (members?.length === 1) {
            const id: unknown = members[0].get('cleabs');
            return typeof id === 'string' ? id : undefined;
          }
          if (layer === wfsLayer || feature.get('isochroneMarker') === true) {
            const id: unknown = feature.get('cleabs');
            if (typeof id === 'string') {
              return id;
            }
          }
          return undefined;
        });
        this.setHoveredId(id);
      }),
      map.on('movestart', this.clearHover),
      ...wfsLayer.on(['change', 'propertychange'], () => {
        this.wfsFeatures = undefined;
        this.layer.changed();
      }),
      map.getLayers().on('remove', event => {
        if (event.element instanceof VectorLayer) {
          this.remove(event.element);
        }
      }),
    ];
  }

  add(layer: IsochroneLayer): void {
    if (this.isochrones.has(layer)) {
      return;
    }
    this.isochrones.set(layer, [
      ...layer.on(['change', 'propertychange'], () => {
        this.layer.changed();
        this.updateHighlight();
      }),
      layer.getSource()!.on('change', () => this.rebuild()),
    ]);
    this.rebuild();
  }

  remove(layer: IsochroneLayer): void {
    const listeners = this.isochrones.get(layer);
    if (!listeners) {
      return;
    }
    unByKey(listeners);
    this.isochrones.delete(layer);
    this.rebuild();
  }

  dispose(): void {
    unByKey(this.listeners);
    this.map.getViewport().removeEventListener('pointerleave', this.clearHover);
    for (const listeners of this.isochrones.values()) {
      unByKey(listeners);
    }
    this.isochrones.clear();
    this.owners.clear();
    this.styles.clear();
    this.highlightLayer.setMap(null);
    this.highlightLayer.dispose();
    this.layer.setMap(null);
    this.layer.dispose();
  }

  private setHoveredId(id?: string): void {
    if (this.hoveredId === id) {
      return;
    }
    this.hoveredId = id;
    this.updateHighlight();
  }

  private updateHighlight(): void {
    const source = this.highlightLayer.getSource()!;
    source.clear();
    if (!this.hoveredId) {
      return;
    }
    for (const layer of this.owners.get(this.hoveredId) ?? []) {
      if (!layer.isVisible(this.map.getView()) || layer.getOpacity() === 0) {
        continue;
      }
      for (const feature of layer.getSource()!.getFeatures()) {
        const geometry = feature.getGeometry();
        if (feature.get('sp_id') === this.hoveredId &&
            (geometry?.getType() === 'Polygon' || geometry?.getType() === 'MultiPolygon')) {
          source.addFeature(new Feature({ geometry, color: feature.get('color') }));
        }
      }
    }
  }

  private getWfsFeatures(): Map<string, Feature> {
    if (!this.wfsFeatures) {
      this.wfsFeatures = new Map();
      for (const feature of this.wfsLayer.getSource()!.getFeatures()) {
        this.wfsFeatures.set(feature.get('cleabs'), feature);
      }
    }
    return this.wfsFeatures;
  }

  private rebuild(): void {
    const source = this.layer.getSource()!;
    source.clear();
    this.owners.clear();
    this.styles.clear();

    for (const layer of this.isochrones.keys()) {
      for (const feature of layer.getSource()!.getFeatures()) {
        const id: unknown = feature.get('sp_id');
        const x: unknown = feature.get('x');
        const y: unknown = feature.get('y');
        const theme: unknown = feature.get('thematique');
        const structure: unknown = feature.get('type_structure');
        if (typeof id !== 'string' || !id ||
            (typeof x !== 'string' && typeof x !== 'number') || String(x).trim() === '' ||
            (typeof y !== 'string' && typeof y !== 'number') || String(y).trim() === '' ||
            !Number.isFinite(Number(x)) || Math.abs(Number(x)) > 180 ||
            !Number.isFinite(Number(y)) || Math.abs(Number(y)) > 90 ||
            typeof theme !== 'string' || !Object.hasOwn(SERVICE_PUBLIC_MARKER_PATHS, theme) ||
            typeof structure !== 'string' || !['implantation', 'permanence', 'itinérance'].includes(structure.toLowerCase())) {
          console.error('Invalid isochrone marker properties:', feature.getProperties());
          continue;
        }

        const owners = this.owners.get(id);
        if (owners) {
          if (!owners.includes(layer)) {
            owners.push(layer);
          }
          continue;
        }
        this.owners.set(id, [layer]);
        const marker = new Feature(new Point(fromLonLat([Number(x), Number(y)], this.map.getView().getProjection())));
        marker.setId(id);
        marker.setProperties({
          isochroneMarker: true,
          cleabs: id,
          nom: feature.get('nom'),
          typologie: feature.get('typologie'),
          thematique: theme,
          type_structure: structure,
        });
        source.addFeature(marker);
        this.styles.set(id, new Style({
          image: new Icon({
            anchor: [0.5, 37],
            anchorXUnits: 'fraction',
            anchorYUnits: 'pixels',
            src: SERVICE_PUBLIC_MARKER_PATHS[theme] + structure.toLowerCase() + '.svg',
          }),
        }));
      }
    }
    this.updateHighlight();
  }
}
