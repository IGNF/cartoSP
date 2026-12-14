import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map, switchMap } from 'rxjs';

export interface DepartementRegion {
  departementCode: string;
  regionCode: string;
  departementNom: string;
  regionNom: string;
  departementSlug: string;
  regionSlug: string;
}

function slugify(value: string): string {
  return value
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

@Injectable({
  providedIn: 'root'
})
export class GeocodageService {
  private http = inject(HttpClient);

  private apiUrl = 'https://data.geopf.fr/geocodage/search';

  private apiExpressUrl = 'https://data.geopf.fr/wfs/ows';

  private defaultParams = {
    REQUEST: "GetFeature",
    OUTPUTFORMAT: "application/json",
    SRSNAME: "EPSG:3857",
    VERSION: "2.0.0",
    SERVICE: "WFS"
  };

  // Search departementsautocomplete
  searchDepartement(query: string): Observable<any> {
    return this.http.get(this.apiUrl, {
      params: {
        q: query,
        limit: 5,
        index:"poi",
        category: "département",
        returntruegeometry: false
      }
    });
  }

  // Geometry
  getSearchTrueGeometry(query: string): Observable<any> {
    return this.http.get(this.apiUrl,{
      params:{
        q: query,
        index: "poi",
        limit: 1,
        returntruegeometry: true
      }
    });
  }

  // Get adminexpress geometry
  getAdminExpressGeometry(query: string, type: string): Observable<any> {
    const escapedQuery = query.replace(/'/g, "''");
    let req;
    if(type === "departement") {
      req = Object.assign({}, this.defaultParams, {
        TYPENAME: "ADMINEXPRESS-COG.LATEST:departement",
        cql_filter:"code_insee='"+escapedQuery+"'"
      });
    } else if(type === "epci") {
      req = Object.assign({}, this.defaultParams, {
        TYPENAME: "ADMINEXPRESS-COG.LATEST:epci",
        cql_filter:"nom_officiel='"+escapedQuery+"'"
      });
    } else if(type === "commune") {
      req = Object.assign({}, this.defaultParams, {
        TYPENAME: "ADMINEXPRESS-COG.LATEST:commune",
        cql_filter:"nom_officiel='"+escapedQuery+"'"
      });
    } else {
      throw new Error("Type non supporté pour la géométrie AdminExpress");
    }

    return this.http.get(this.apiExpressUrl,{
      params: req
    });
  }

  getAdminExpressDepartementGeometry(query: string): Observable<any> {
    const req = Object.assign(this.defaultParams, {
        TYPENAME: "ADMINEXPRESS-COG.LATEST:departement",
        cql_filter:"code_insee='"+query+"'"
    });
    
    return this.http.get(this.apiExpressUrl,{
      params: req
    });
  }

  getCommuneByCodeInsee(codeInsee: string): Observable<any> {
    const params = {
      ...this.defaultParams,
      TYPENAME: 'ADMINEXPRESS-COG.LATEST:commune',
      cql_filter: `code_insee='${codeInsee}'`,
      COUNT: '1',
    };
    return this.http.get(this.apiExpressUrl, { params });
  }

  getDepartementByCode(codeDep: string): Observable<any> {
    const params = {
      ...this.defaultParams,
      TYPENAME: 'ADMINEXPRESS-COG.LATEST:departement',
      cql_filter: `code_insee='${codeDep}'`,
      COUNT: '1',
    };
    return this.http.get(this.apiExpressUrl, { params });
  }

  getRegionByCode(codeRegion: string): Observable<any> {
    const params = {
      ...this.defaultParams,
      TYPENAME: 'ADMINEXPRESS-COG.LATEST:region',
      cql_filter: `code_insee='${codeRegion}'`,
      PROPERTYNAME: 'code_insee,nom_officiel',
      COUNT: '1',
    }
    return this.http.get(this.apiExpressUrl, { params });
  }



  getDepartementEtRegion(codeDep: string): Observable<DepartementRegion> {

    const params = {
    ...this.defaultParams,
    TYPENAME: 'ADMINEXPRESS-COG.LATEST:departement',
    cql_filter: `code_insee='${codeDep}'`,
    PROPERTYNAME: 'code_insee,nom_officiel,code_insee_de_la_region',
    COUNT: '1',
  };

  return this.http.get<any>(this.apiExpressUrl, { params }).pipe(
      map(res => {
        const dep = res.features?.[0]?.properties;
        if (!dep) throw new Error(`Département ${codeDep} introuvable`);
        return dep;
      }),
      switchMap(dep =>
        this.getRegionByCode(dep.code_insee_de_la_region).pipe(
          map(res => {
            const reg = res.features?.[0]?.properties;
            return {
              departementCode: dep.code_insee,
              departementNom: dep.nom_officiel,
              regionCode: reg.code_insee,
              regionNom: reg.nom_officiel,
              departementSlug: slugify(dep.nom_officiel),
              regionSlug: slugify(reg.nom_officiel),
            };
          })
        )
      )
    );

  }

}
