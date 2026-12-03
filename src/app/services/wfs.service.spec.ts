import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { WfsService } from './wfs.service';

describe('WfsService', () => {
  let service: WfsService;
  let http: HttpTestingController;
  const configuration = {
    name: 'IGNF_CARTO-SP_SERVICES-PUBLICS:__infos',
    serviceParams: { serverUrl: { public: 'https://example.test/wfs' } },
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(WfsService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('queries the configured WFS by escaped cleabs and returns the complete record', () => {
    const properties = { cleabs: "SERV'1", nom: 'Accueil Caf', id_position: 'P1' };
    const next = vi.fn();
    service.getServicePublicById("SERV'1", configuration).subscribe(next);
    const request = http.expectOne(req => new URL(req.url).searchParams.get('cql_filter') === "cleabs='SERV''1'");
    const url = new URL(request.request.url);
    expect(url.origin + url.pathname).toBe('https://example.test/wfs');
    expect(url.searchParams.get('TYPENAME')).toBe(configuration.name);
    expect(url.searchParams.has('BBOX')).toBe(false);
    expect(request.request.url).toContain('cql_filter=cleabs%3D%27SERV%27%271%27');
    request.flush({ features: [{ properties }] });
    expect(next).toHaveBeenCalledWith(properties);
  });

  it.each([
    { features: [] },
    { features: [{ properties: { cleabs: 'another-service' } }] },
  ])('rejects a response without the requested service: %j', ({ features }) => {
    const error = vi.fn();
    service.getServicePublicById('SERV1', configuration).subscribe({ error });
    http.expectOne(req => new URL(req.url).pathname === '/wfs').flush({ features });
    expect(error).toHaveBeenCalledWith(expect.any(Error));
  });
});
