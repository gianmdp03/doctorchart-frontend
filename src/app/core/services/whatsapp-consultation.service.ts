import { Injectable } from '@angular/core';
import {
  CreateWhatsAppConsultationRequest,
  UpdateWhatsAppConsultationRequest,
  WhatsAppConsultation,
} from '../models/whatsapp-consultation.model';
import { PatientSubresourceService } from './patient-subresource.service';

@Injectable({ providedIn: 'root' })
export class WhatsAppConsultationService extends PatientSubresourceService<
  WhatsAppConsultation,
  CreateWhatsAppConsultationRequest,
  UpdateWhatsAppConsultationRequest
> {
  protected readonly resourcePath = 'whatsapp-consultations';
}
