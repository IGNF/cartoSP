import { TestBed } from '@angular/core/testing';
import { mailContactService } from './mailContact.service';

describe('GeocodageService', () => {
  let service: mailContactService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(mailContactService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});