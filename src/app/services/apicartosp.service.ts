import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class ApicartospService {
    private http = inject(HttpClient);

    public apiUrl = 'https://cartographie-services-publics.modernisation.gouv.fr/api';

    // Get commune infos
    getCommuneInfos(query: string): Observable<any> {
        return this.http.get(this.apiUrl + "/commune/" + query);
    }

    // Get departement infos
    getDepartementInfos(query: string): Observable<any> {
        return this.http.get(this.apiUrl + "/departement/" + query);
    }

    // Get epci info
    getEpciInfos(query: string): Observable<any> {
        return this.http.get(this.apiUrl + "/epci/" + query);
    }

    // Get moyenne by type
    getMoyennesInfo(query: string): Observable<any> {
        return this.http.get(this.apiUrl + "/moyennes/" + query);
    }

    // Get SP type count
    getTypeCount(options: any): Observable<any> {
        return this.http.get(this.apiUrl + "/services_publics/count",{
            params: options
        });
    }

    // Get Implantation by service_code
    getServiceImplantation(query: string): Observable<any> {
        return this.http.get(this.apiUrl + "/implantations/" + query);
    }

    // Get permanences by service_code
    getServicePermanences(query: string): Observable<any> {
        return this.http.get(this.apiUrl + "/permanences/" + query);
    }

    // Get itinerants circuit by service_code
    getCircuitItinerants(query: string): Observable<any> {
        return this.http.get(this.apiUrl + "/itinerants/" + query);
    }

    // Get SP type count
    /*getIsochroneStatistiques(options: any): Observable<any> {
        return this.http.get(this.apiUrl + "/isochrone-statistique",{
            params: options
        });
    }*/

    getIsochroneStatistiques(options: any): Observable<any> {
        return this.http.get(this.apiUrl + "/isochrone-statistique-automated",{
            params: options
        });
    }

    // Get SP statistics by typologie and departement
    getSpStatistiques(options: any): Observable<any> {
        return this.http.get(this.apiUrl + "/services_publics/statistiques",{
            params: options
        });
    }

    // Get SP accessibility by uuid
    getSpAccessibilite(query: any): Observable<any> {
        return this.http.get(this.apiUrl + "/services_publics/accessibilite/" + query);
    }
}
