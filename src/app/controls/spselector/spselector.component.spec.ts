import { ComponentFixture, TestBed } from '@angular/core/testing';
import Feature from 'ol/Feature';
import OlMap from 'ol/Map';
import View from 'ol/View';
import Point from 'ol/geom/Point';
import Style from 'ol/style/Style';
import { LayerWFS } from 'geopf-extensions-openlayers/src';
import { Subject } from 'rxjs';
import { RightpanelService } from '../../rightpanel/rightpanel.service';
import { ServicePublicComponent } from '../../rightpanel/content/service-public/service-public.component';
import { WfsService } from '../../services/wfs.service';
import { SELECTED_SERVICE_PUBLIC_STYLE } from '../spwfsfilter/service-public-markers';
import { SpselectorComponent } from './spselector.component';

describe('SpselectorComponent', () => {
  let fixture: ComponentFixture<SpselectorComponent>;
  let map: OlMap;
  let wfsLayer: LayerWFS;
  let hitFeature: Feature | undefined;
  let hitLayer: LayerWFS | null;
  const panel = { isExpanded: false, toggleRightpanel: vi.fn(), setContent: vi.fn() };
  const wfs = { getServicePublicById: vi.fn() };
  const configuration = {
    name: 'IGNF_CARTO-SP_SERVICES-PUBLICS:__infos',
    params: { url: 'https://example.test/wfs' },
    serviceParams: { serverUrl: { public: 'https://example.test/wfs' } },
  };

  function click(feature?: Feature, layer: LayerWFS | null = null) {
    hitFeature = feature;
    hitLayer = layer;
    map.dispatchEvent('click');
  }

  function origin() {
    return new Feature({
      geometry: new Point([0, 0]),
      isochroneMarker: true,
      cleabs: 'SERV_PUB1',
    });
  }

  beforeEach(async () => {
    vi.clearAllMocks();
    vi.stubGlobal('ResizeObserver', class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    });
    wfsLayer = new LayerWFS({
      layer: configuration.name,
      configuration,
      olParams: { sourceParams: {} },
    });
    map = new OlMap({ view: new View({ center: [0, 0], zoom: 6 }), layers: [wfsLayer] });
    vi.spyOn(map, 'forEachFeatureAtPixel').mockImplementation((_pixel, callback) =>
      hitFeature ? callback(hitFeature, hitLayer!, new Point([0, 0])) : undefined
    );
    await TestBed.configureTestingModule({
      imports: [SpselectorComponent],
      providers: [
        { provide: RightpanelService, useValue: panel },
        { provide: WfsService, useValue: wfs },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(SpselectorComponent);
    fixture.componentRef.setInput('map', map);
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    map.dispose();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('preserves WFS selection and restores its previous style on an empty click', () => {
    const feature = new Feature({ nom: 'Service WFS' });
    const style = new Style();
    feature.setStyle(style);
    click(feature, wfsLayer);
    expect(feature.getStyle()).toBe(SELECTED_SERVICE_PUBLIC_STYLE);
    expect(panel.setContent).toHaveBeenCalledWith(
      ServicePublicComponent, { selectedSP: feature.getProperties(), map }, 'spinfos'
    );
    expect(panel.toggleRightpanel).toHaveBeenCalled();
    click();
    expect(feature.getStyle()).toBe(style);
  });

  it('selects the original point when a cluster contains one visible service', () => {
    const feature = new Feature({ nom: 'Service dans un cluster' });
    click(new Feature({ features: [feature] }));
    expect(feature.getStyle()).toBe(SELECTED_SERVICE_PUBLIC_STYLE);
    expect(panel.setContent).toHaveBeenCalledWith(
      ServicePublicComponent, { selectedSP: feature.getProperties(), map }, 'spinfos'
    );
  });

  it('leaves multi-point clusters to the cluster interaction', () => {
    const first = new Feature({ nom: 'Premier service' });
    const second = new Feature({ nom: 'Second service' });
    click(new Feature({ features: [first, second] }));
    expect(first.getStyle()).toBeFalsy();
    expect(second.getStyle()).toBeFalsy();
    expect(panel.setContent).not.toHaveBeenCalled();
  });

  it('opens the full cached WFS record for an unmanaged isochrone marker', () => {
    const details = new Feature({ cleabs: 'SERV_PUB1', nom: 'Accueil Caf', id_position: 'P1' });
    wfsLayer.getSource()!.addFeature(details);
    const feature = origin();
    click(feature);
    expect(feature.get('selected')).toBe(true);
    expect(feature.getStyle()).toBeFalsy();
    expect(wfs.getServicePublicById).not.toHaveBeenCalled();
    expect(panel.setContent).toHaveBeenCalledWith(
      ServicePublicComponent, { selectedSP: details.getProperties(), map }, 'spinfos'
    );
    click();
    expect(feature.get('selected')).toBe(false);
  });

  it('loads the full record when the WFS has not loaded the establishment', () => {
    const response = new Subject<Record<string, unknown>>();
    wfs.getServicePublicById.mockReturnValue(response);
    click(origin());
    expect(wfs.getServicePublicById).toHaveBeenCalledWith('SERV_PUB1', configuration);
    expect(panel.setContent).not.toHaveBeenCalled();
    const properties = { cleabs: 'SERV_PUB1', nom: 'Accueil Caf', id_position: 'P1', adresse: 'Adresse' };
    response.next(properties);
    expect(panel.setContent).toHaveBeenCalledWith(
      ServicePublicComponent, { selectedSP: properties, map }, 'spinfos'
    );
  });

  it('cancels a pending lookup when another service is selected', () => {
    const response = new Subject<Record<string, unknown>>();
    wfs.getServicePublicById.mockReturnValue(response);
    const first = origin();
    click(first);
    const second = new Feature({ nom: 'Autre service' });
    click(second, wfsLayer);
    response.next({ cleabs: 'SERV_PUB1', nom: 'Ancien service' });
    expect(response.observed).toBe(false);
    expect(first.get('selected')).toBe(false);
    expect(panel.setContent).toHaveBeenCalledTimes(1);
    expect(panel.setContent).toHaveBeenLastCalledWith(
      ServicePublicComponent, { selectedSP: second.getProperties(), map }, 'spinfos'
    );
  });

  it('reports lookup failures without opening an incomplete service record', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const response = new Subject<Record<string, unknown>>();
    wfs.getServicePublicById.mockReturnValue(response);
    const feature = origin();
    click(feature);
    response.error(new Error('Service not found'));
    fixture.detectChanges();
    expect(feature.get('selected')).toBe(false);
    expect(panel.setContent).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('Impossible de charger');
    expect(error).toHaveBeenCalled();
  });

  it('stops handling clicks and cancels pending details when destroyed', () => {
    const response = new Subject<Record<string, unknown>>();
    wfs.getServicePublicById.mockReturnValue(response);
    const feature = origin();
    click(feature);
    fixture.destroy();
    expect(response.observed).toBe(false);
    expect(feature.get('selected')).toBe(false);
    click(new Feature({ nom: 'Service WFS' }), wfsLayer);
    expect(panel.setContent).not.toHaveBeenCalled();
  });
});
