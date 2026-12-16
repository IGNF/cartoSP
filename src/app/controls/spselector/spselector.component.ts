import { Component, Input, OnInit, OnDestroy, inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';

import Map from 'ol/Map';
import { StyleLike } from 'ol/style/Style';
import { unByKey } from 'ol/Observable';
import { EventsKey } from 'ol/events';
import { Feature } from 'ol';
import { LayerWFS } from 'geopf-extensions-openlayers/src';
import { Subscription } from 'rxjs';

import { RightpanelService } from '../../rightpanel/rightpanel.service';
import { ServicePublicComponent } from '../../rightpanel/content/service-public/service-public.component';
import { WfsService } from '../../services/wfs.service';
import { SELECTED_SERVICE_PUBLIC_STYLE } from '../spwfsfilter/service-public-markers';

@Component({
    selector: 'app-spselector',
    imports: [],
    template: `
      @if (errorMessage) {
        <div class="fr-alert fr-alert--error" role="alert">
          <p>{{ errorMessage }}</p>
        </div>
      }
    `,
    styles: [':host { position: absolute; bottom: 1rem; left: 1rem; z-index: 1000; max-width: min(28rem, calc(100% - 2rem)); }']
})
export class SpselectorComponent implements OnInit, OnDestroy {
  private rightpanelService = inject(RightpanelService);
  private wfsService = inject(WfsService);

  @Input() map!: Map;
  errorMessage = '';
  private selectedFeature?: Feature;
  private selectedStyle?: StyleLike;
  private clickListener?: EventsKey;
  private detailsSubscription?: Subscription;

  ngOnInit() {
    const splayer = this.map.getAllLayers().find((layer): layer is LayerWFS =>
      layer instanceof LayerWFS && layer.name === 'IGNF_CARTO-SP_SERVICES-PUBLICS:__infos'
    );
    if (!splayer) {
      throw new Error('Services publics WFS layer is required for service selection.');
    }

    this.clickListener = this.map.on('click', evt => {
      this.resetSelection();
      this.errorMessage = '';
      const feature = this.map.forEachFeatureAtPixel(evt.pixel, (hit, layer) => {
        if (!(hit instanceof Feature)) {
          return undefined;
        }
        const feature = hit;
        const clusteredFeatures = feature.get('features') as Feature[] | undefined;
        if (clusteredFeatures) {
          return clusteredFeatures.length === 1 ? clusteredFeatures[0] : feature;
        }
        if (feature instanceof Feature && (
          layer === splayer ||
          feature.get('isochroneMarker') === true ||
          feature.get('spiderMember') === true
        )) {
          return feature;
        }
        return undefined;
      });

      const hitMembers = feature?.get('features') as Feature[] | undefined;
      if (!feature || (hitMembers && hitMembers.length > 1)) {
        return;
      }
      this.selectedFeature = feature;
      this.selectedStyle = feature.getStyle();
      if (feature.get('isochroneMarker') !== true) {
        feature.setStyle(SELECTED_SERVICE_PUBLIC_STYLE);
        this.showServicePublic(feature.getProperties());
        return;
      }

      feature.set('selected', true);
      const id: string = feature.get('cleabs');
      const wfsFeature = splayer.getSource()?.getFeatures().find(candidate => candidate.get('cleabs') === id);
      if (wfsFeature) {
        this.showServicePublic(wfsFeature.getProperties());
        return;
      }
      this.detailsSubscription = this.wfsService.getServicePublicById(id, splayer.getConfiguration()).subscribe({
        next: properties => this.showServicePublic(properties),
        error: (error: unknown) => {
          console.error('Error fetching service public details:', error instanceof HttpErrorResponse ? error.status : error);
          this.resetSelection();
          this.errorMessage = "Impossible de charger les informations de ce service public. Veuillez réessayer.";
        },
      });
    });
  }

  ngOnDestroy(): void {
    if (this.clickListener) {
      unByKey(this.clickListener);
    }
    this.resetSelection();
  }

  private resetSelection(): void {
    this.detailsSubscription?.unsubscribe();
    if (this.selectedFeature?.get('isochroneMarker') === true) {
      this.selectedFeature.set('selected', false);
    } else {
      this.selectedFeature?.setStyle(this.selectedStyle);
    }
    this.selectedFeature = undefined;
    this.selectedStyle = undefined;
  }

  private showServicePublic(properties: Record<string, unknown>): void {
    if (!this.rightpanelService.isExpanded) {
      this.rightpanelService.toggleRightpanel();
    }
    this.rightpanelService.setContent(ServicePublicComponent, { selectedSP: properties, map: this.map }, 'spinfos');
  }
}
