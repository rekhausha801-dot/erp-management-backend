import { IntegrationStatus } from '@prisma/client';

export const INTEGRATION_CATEGORIES = [
  'Enterprise Core',
  'Operational Unit',
  'Audited Ledger',
  'Finance',
  'HR & Payroll',
  'Inventory',
  'Service Management',
  'Customer Management',
  'External API',
  'Other',
] as const;

export const INTEGRATION_TYPES = [
  'REST API',
  'Webhook',
  'Database Connection',
  'Email Integration',
  'Payment Gateway',
  'Third-party Application',
] as const;

export const VALID_STATUS_TRANSITIONS: Record<IntegrationStatus, IntegrationStatus[]> = {
  PENDING_REVIEW: [IntegrationStatus.APPROVED, IntegrationStatus.ACTIVE, IntegrationStatus.INACTIVE, IntegrationStatus.ARCHIVED],
  APPROVED: [IntegrationStatus.PROCESSING, IntegrationStatus.ACTIVE, IntegrationStatus.INACTIVE, IntegrationStatus.ARCHIVED],
  ACTIVE: [IntegrationStatus.PROCESSING, IntegrationStatus.INACTIVE, IntegrationStatus.ARCHIVED],
  PROCESSING: [IntegrationStatus.COMPLETED, IntegrationStatus.FAILED],
  COMPLETED: [IntegrationStatus.PROCESSING, IntegrationStatus.ACTIVE, IntegrationStatus.INACTIVE, IntegrationStatus.ARCHIVED],
  FAILED: [IntegrationStatus.PROCESSING, IntegrationStatus.PENDING_REVIEW, IntegrationStatus.INACTIVE, IntegrationStatus.ARCHIVED],
  INACTIVE: [IntegrationStatus.ACTIVE, IntegrationStatus.PENDING_REVIEW, IntegrationStatus.ARCHIVED],
  ARCHIVED: [],
};
