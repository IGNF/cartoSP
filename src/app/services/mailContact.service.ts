import { HttpClient } from "@angular/common/http";
import { Injectable, inject } from "@angular/core";
import { Observable } from "rxjs";

export interface ContactPayload {
    email: string;
    categorie: string;
    message: string;
}

@Injectable({
    providedIn: 'root'
})
export class MailContactService {
    private http = inject(HttpClient);
    private apiUrl = '/api/contact';

  send(payload: ContactPayload): Observable<{ ok: true }> {
    return this.http.post<{ ok: true }>(this.apiUrl, payload);
  }

}