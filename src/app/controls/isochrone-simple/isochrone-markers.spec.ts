import Feature from 'ol/Feature';
import OlMap from 'ol/Map';
import View from 'ol/View';
import OlEvent from 'ol/events/Event';
import Point from 'ol/geom/Point';
import Polygon from 'ol/geom/Polygon';
import VectorLayer from 'ol/layer/Vector';
import { fromLonLat } from 'ol/proj';
import VectorSource from 'ol/source/Vector';
import { Icon, Style } from 'ol/style';
import { IsochroneMarkers } from './isochrone-markers';
import { SELECTED_SERVICE_PUBLIC_STYLE } from '../spwfsfilter/service-public-markers';

describe('IsochroneMarkers', () => {
  let map: OlMap;
  let wfsLayer: VectorLayer<VectorSource>;
  let markers: IsochroneMarkers;

  function addIsochrone(properties: Record<string, unknown> = {}) {
    const layer = new VectorLayer({
      source: new VectorSource({
        features: [new Feature({
          sp_id: 'SERV_PUB1',
          x: '6.6491347432285',
          y: '44.385099689048',
          thematique: 'Social',
          type_structure: 'Implantation',
          ...properties,
        })],
      }),
    });
    map.addLayer(layer);
    markers.add(layer);
    return layer;
  }

  function getMarkerStyle() {
    const feature = markers.layer.getSource()!.getFeatures()[0];
    return markers.layer.getStyleFunction()!(feature, map.getView().getResolution()!);
  }

  function hover(feature?: Feature, layer: VectorLayer<VectorSource> | null = null, dragging = false) {
    vi.spyOn(map, 'forEachFeatureAtPixel').mockImplementation((_pixel, callback) =>
      feature ? callback(feature, layer!, new Point([0, 0])) : undefined
    );
    map.dispatchEvent(Object.assign(new OlEvent('pointermove'), { pixel: [0, 0], dragging }));
  }

  function polygon() {
    return new Polygon([[[0, 0], [100, 0], [100, 100], [0, 0]]]);
  }

  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    });
    wfsLayer = new VectorLayer({
      source: new VectorSource(),
      minZoom: 8,
      style: () => undefined,
    });
    map = new OlMap({
      view: new View({ center: fromLonLat([6.65, 44.38]), zoom: 10 }),
      layers: [wfsLayer],
    });
    markers = new IsochroneMarkers(map, wfsLayer);
  });

  afterEach(() => {
    markers.dispose();
    map.dispose();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it.each([
    ['Social', 'Implantation', 'social/implantation.svg'],
    ['Santé', 'Permanence', 'sante/permanence.svg'],
    ['Administration locale', 'Itinérance', 'administrations-locales/itinérance.svg'],
  ])('projects the origin and uses the %s / %s icon', (thematique, type_structure, path) => {
    addIsochrone({ thematique, type_structure });

    const feature = markers.layer.getSource()!.getFeatures()[0];
    expect(feature.getGeometry()!.getCoordinates()).toEqual(fromLonLat([6.6491347432285, 44.385099689048]));
    const style = getMarkerStyle() as Style;
    expect((style.getImage() as Icon).getSrc()).toBe('assets/images/mapmarker/' + path);
  });

  it('preserves the service name and typology for the marker tooltip', () => {
    addIsochrone({ nom: 'Accueil Caf', typologie: 'Caf' });

    const marker = markers.layer.getSource()!.getFeatures()[0];
    expect(marker.get('nom')).toBe('Accueil Caf');
    expect(marker.get('typologie')).toBe('Caf');
  });

  it('keeps one marker for several isochrones until the last visible owner is removed', () => {
    const first = addIsochrone();
    const second = addIsochrone();
    expect(markers.layer.getSource()!.getFeatures()).toHaveLength(1);

    const revision = markers.layer.getRevision();
    first.setVisible(false);
    expect(markers.layer.getRevision()).toBeGreaterThan(revision);
    expect(getMarkerStyle()).toBeInstanceOf(Style);
    second.setVisible(false);
    expect(getMarkerStyle()).toBeUndefined();
    first.setVisible(true);
    expect(getMarkerStyle()).toBeInstanceOf(Style);

    map.removeLayer(first);
    expect(getMarkerStyle()).toBeUndefined();
    second.setVisible(true);
    expect(getMarkerStyle()).toBeInstanceOf(Style);
    map.removeLayer(second);
    expect(markers.layer.getSource()!.getFeatures()).toHaveLength(0);
  });

  it('defers only to a loaded WFS marker that passes the filters at the current zoom', () => {
    addIsochrone();
    const feature = new Feature({
      geometry: new Point(fromLonLat([6.65, 44.38])),
      cleabs: 'SERV_PUB1',
    });
    const wfsStyle = new Style({ image: new Icon({ src: 'marker.svg' }) });
    wfsLayer.setStyle(wfsStyle);
    expect(getMarkerStyle()).toBeInstanceOf(Style);

    wfsLayer.getSource()!.addFeature(feature);
    expect(getMarkerStyle()).toBeUndefined();
    wfsLayer.setStyle(() => undefined);
    expect(getMarkerStyle()).toBeInstanceOf(Style);
    wfsLayer.setStyle(() => []);
    expect(getMarkerStyle()).toBeInstanceOf(Style);
    wfsLayer.setStyle(wfsStyle);
    expect(getMarkerStyle()).toBeUndefined();

    map.getView().setZoom(7);
    expect(getMarkerStyle()).toBeInstanceOf(Style);
    map.getView().setZoom(10);
    expect(getMarkerStyle()).toBeUndefined();
    const revision = markers.layer.getRevision();
    wfsLayer.setVisible(false);
    expect(markers.layer.getRevision()).toBeGreaterThan(revision);
    expect(getMarkerStyle()).toBeInstanceOf(Style);
    wfsLayer.setVisible(true);
    wfsLayer.getSource()!.clear();
    expect(getMarkerStyle()).toBeInstanceOf(Style);
  });

  it('does not confuse a different establishment at the same coordinates with a duplicate', () => {
    addIsochrone();
    wfsLayer.setStyle(new Style());
    wfsLayer.getSource()!.addFeature(new Feature({
      geometry: new Point(fromLonLat([6.6491347432285, 44.385099689048])),
      cleabs: 'SERV_PUB2',
    }));
    expect(getMarkerStyle()).toBeInstanceOf(Style);
  });

  it('preserves the WFS selection style when its filter is disabled', () => {
    addIsochrone();
    const feature = new Feature({ cleabs: 'SERV_PUB1' });
    wfsLayer.getSource()!.addFeature(feature);
    feature.setStyle(new Style({ image: new Icon({ src: 'selected.svg' }) }));
    expect(getMarkerStyle()).toBeUndefined();
    feature.setStyle(undefined);
    expect(getMarkerStyle()).toBeInstanceOf(Style);
  });

  it('selects an isochrone origin without bypassing visibility or WFS deduplication', () => {
    const layer = addIsochrone();
    const feature = markers.layer.getSource()!.getFeatures()[0];
    expect(feature.get('isochroneMarker')).toBe(true);
    expect(feature.get('cleabs')).toBe('SERV_PUB1');
    feature.set('selected', true);
    expect(getMarkerStyle()).toBe(SELECTED_SERVICE_PUBLIC_STYLE);
    layer.setVisible(false);
    expect(getMarkerStyle()).toBeUndefined();
    layer.setVisible(true);
    wfsLayer.setStyle(SELECTED_SERVICE_PUBLIC_STYLE);
    wfsLayer.getSource()!.addFeature(new Feature({ cleabs: 'SERV_PUB1' }));
    expect(getMarkerStyle()).toBeUndefined();
    wfsLayer.setStyle(() => undefined);
    feature.set('selected', false);
    expect(getMarkerStyle()).not.toBe(SELECTED_SERVICE_PUBLIC_STYLE);
  });

  it('reports invalid marker data instead of placing points at an incorrect position', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    addIsochrone({ x: null });
    addIsochrone({ x: '' });
    addIsochrone({ y: 'invalid' });
    addIsochrone({ y: 120 });
    addIsochrone({ thematique: 'Unknown' });
    addIsochrone({ type_structure: '../unknown' });
    expect(markers.layer.getSource()!.getFeatures()).toHaveLength(0);
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });

  it('highlights only the hovered origin with thicker outlines and a translucent fill in its original color', () => {
    const first = addIsochrone({ geometry: polygon(), color: '#D5706F' });
    addIsochrone({ sp_id: 'SERV_PUB2', geometry: polygon(), color: '#0000ff' });
    const original = first.getSource()!.getFeatures()[0];
    const originalStyle = original.getStyle();
    const feature = markers.layer.getSource()!.getFeatureById('SERV_PUB1')!;
    hover(feature);

    const highlighted = markers.highlightLayer.getSource()!.getFeatures();
    expect(highlighted).toHaveLength(1);
    expect(highlighted[0].getGeometry()).toBe(original.getGeometry());
    const styles = markers.highlightLayer.getStyleFunction()!(highlighted[0], 1);
    const highlightStyles = Array.isArray(styles) ? styles : [styles];
    const fills = highlightStyles.flatMap(style => style?.getFill() ? [style.getFill()!.getColor()] : []);
    expect(fills).toEqual([[213, 112, 111, 0.5]]);
    expect(highlightStyles.map(style => style?.getStroke()?.getWidth())).toEqual([5, 3]);
    expect(original.getStyle()).toBe(originalStyle);

    hover(markers.layer.getSource()!.getFeatureById('SERV_PUB2')!);
    const switched = markers.highlightLayer.getSource()!.getFeatures();
    expect(switched).toHaveLength(1);
    expect(switched[0].get('color')).toBe('#0000ff');
  });

  it('also highlights an origin rendered by the WFS but not an unrelated service', () => {
    addIsochrone({ geometry: polygon() });
    hover(new Feature({ cleabs: 'SERV_PUB1' }), wfsLayer);
    expect(markers.highlightLayer.getSource()!.getFeatures()).toHaveLength(1);
    hover(new Feature({ cleabs: 'SERV_PUB2' }), wfsLayer);
    expect(markers.highlightLayer.getSource()!.getFeatures()).toHaveLength(0);
  });

  it('highlights all visible isochrones of an origin and tracks hiding and removal', () => {
    const first = addIsochrone({ geometry: polygon() });
    const second = addIsochrone({ geometry: polygon() });
    hover(markers.layer.getSource()!.getFeatures()[0]);
    expect(markers.highlightLayer.getSource()!.getFeatures()).toHaveLength(2);
    second.setVisible(false);
    expect(markers.highlightLayer.getSource()!.getFeatures()).toHaveLength(1);
    map.removeLayer(first);
    expect(markers.highlightLayer.getSource()!.getFeatures()).toHaveLength(0);
    second.setVisible(true);
    expect(markers.highlightLayer.getSource()!.getFeatures()).toHaveLength(1);
    map.removeLayer(second);
    expect(markers.highlightLayer.getSource()!.getFeatures()).toHaveLength(0);
  });

  it('clears hover outlines on leaving the point or viewport, dragging, and moving the map', () => {
    addIsochrone({ geometry: polygon() });
    const feature = markers.layer.getSource()!.getFeatures()[0];
    hover(feature);
    hover();
    expect(markers.highlightLayer.getSource()!.getFeatures()).toHaveLength(0);
    hover(feature);
    map.getViewport().dispatchEvent(new Event('pointerleave'));
    expect(markers.highlightLayer.getSource()!.getFeatures()).toHaveLength(0);
    hover(feature);
    hover(feature, null, true);
    expect(markers.highlightLayer.getSource()!.getFeatures()).toHaveLength(0);
    hover(feature);
    map.dispatchEvent('movestart');
    expect(markers.highlightLayer.getSource()!.getFeatures()).toHaveLength(0);
  });

  it('outlines each geometry once when an origin has several parts in the same layer', () => {
    const layer = addIsochrone({ geometry: polygon() });
    const part = layer.getSource()!.getFeatures()[0].clone();
    part.setGeometry(polygon());
    layer.getSource()!.addFeature(part);
    hover(markers.layer.getSource()!.getFeatures()[0]);
    expect(markers.highlightLayer.getSource()!.getFeatures()).toHaveLength(2);
  });
});
