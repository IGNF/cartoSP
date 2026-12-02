import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { defer, map, Observable } from 'rxjs';

export interface ServicePublicWfsConfiguration {
  name: string;
  serviceParams: {
    serverUrl: Record<string, string>;
  };
}

interface ServicePublicWfsResponse {
  features: { properties: Record<string, unknown> }[];
}

@Injectable({
  providedIn: 'root'
})
export class WfsService {
  private http = inject(HttpClient);

  private apiUrl = 'https://data.geopf.fr/wfs/ows';

  private defaultParams = {
    REQUEST: "GetFeature",
    OUTPUTFORMAT: "application/json",
    SRSNAME: "EPSG:3857",
    VERSION: "2.0.0",
    SERVICE: "WFS"
  };

  getServicePublicById(id: string, configuration: ServicePublicWfsConfiguration): Observable<Record<string, unknown>> {
    return defer(() => {
      const endpoint = Object.entries(configuration.serviceParams.serverUrl)[0];
      if (!id || !endpoint) {
        throw new Error('Missing service public identifier or WFS endpoint.');
      }
      const [key, url] = endpoint;
      const requestUrl = new URL(url);
      // The WFS endpoint requires fully encoded CQL expressions.
      for (const [name, value] of Object.entries({
        ...this.defaultParams,
        TYPENAME: configuration.name,
        COUNT: '1',
        cql_filter: "cleabs='" + id.replace(/'/g, "''") + "'",
        ...(url.includes('/private/') ? { apikey: key } : {}),
      })) {
        requestUrl.searchParams.set(name, value);
      }
      return this.http.get<ServicePublicWfsResponse>(requestUrl.href).pipe(map(response => {
        const properties = response.features?.[0]?.properties;
        if (!properties || properties['cleabs'] !== id) {
          throw new Error('Service public not found in the WFS response.');
        }
        return properties;
      }));
    });
  }

  getCommuneFromBbox(bbox: string): Observable<any> {
    const req = Object.assign({}, this.defaultParams, {
        TYPENAME: "ADMINEXPRESS-COG.LATEST:commune",
        BBOX: bbox + ",EPSG:3857"
    });

    return this.http.get(this.apiUrl,{
      params: req
    });
  }

  // Geometry
  getEpciFromBbox(bbox: string): Observable<any> {
    const req = Object.assign({}, this.defaultParams, {
        TYPENAME: "ADMINEXPRESS-COG.LATEST:epci",
        PROPERTYNAME: "cleabs,nom_officiel,code_siren",
        BBOX: bbox + ",EPSG:3857"
    });

    return this.http.get(this.apiUrl,{
      params: req
    });
  }

  getDepartementFromBbox(bbox: string): Observable<any> {
    const req = Object.assign({}, this.defaultParams, {
        TYPENAME: "ADMINEXPRESS-COG.LATEST:departement",
        PROPERTYNAME: "cleabs,nom_officiel,code_insee,code_insee_de_la_region",
        BBOX: bbox + ",EPSG:3857"
    });

    return this.http.get(this.apiUrl,{
      params: req
    });
  }

  getDepartementFromId(name: string): Observable<any> {
    const req = Object.assign({}, this.defaultParams, {
        TYPENAME: "ADMINEXPRESS-COG.LATEST:departement",
        PROPERTYNAME: "id,nom,insee_dep,geom",
        cql_filter:"name="+name
    });

    return this.http.get(this.apiUrl,{
      params: req
    });
  }
}