/**
 * Apollo Leads Pipeline - Data Contracts & Schemas
 * 
 * [PROPRIETARY & CONFIDENTIAL - SHOWCASE EDITION]
 * Copyright (c) 2026 Kartik. All rights reserved.
 */

export interface LeadEntity {
  id: string;
  first_name: string;
  last_name: string;
  name: string;
  title: string;
  company: string;
  email: string;
  email_status: 'verified' | 'unlocked' | 'extrapolated' | 'unavailable';
  linkedin: string;
  location: string;
  city: string;
  state: string;
  country: string;
  employees: string | number;
  website: string;
  phone?: string;
  capturedAt: string;
}

export interface InterceptorMessage {
  type: 'APOLLO_API_LEADS_CAPTURED';
  source: 'apollo-main-world';
  leads: LeadEntity[];
  meta: {
    pageNumber?: number;
    totalAvailable?: number;
  };
}
