export type ConstitutionType =
  | 'PROPRIETORSHIP'
  | 'PARTNERSHIP'
  | 'LLP'
  | 'PRIVATE_LIMITED'
  | 'PUBLIC_LIMITED'
  | 'TRUST'
  | 'SOCIETY'
  | 'OTHER';

export type CustomerVisibleStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'ACTION_REQUIRED'
  | 'ON_HOLD'
  | 'APPROVED'
  | 'REJECTED'
  | 'COMPLETED';

export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  mobile: string;
  emailVerified: boolean;
  mobileVerified: boolean;
}

export interface DocumentRequirement {
  categoryCode: string;
  label: string;
  description: string;
  required: boolean;
  allowedFormats: Array<'PDF' | 'JPG' | 'PNG'>;
  maxSizeMb: number;
}

export interface ConstitutionRule {
  type: ConstitutionType;
  label: string;
  description: string;
  peopleLabel: string;
  minPeople: number;
  maxPeople: number;
  requiresCin: boolean;
  requiresLlpin: boolean;
  requiresGst: boolean;
  requiresOwnershipTotal100: boolean;
  requiresBeneficialOwnerDisclosure: boolean;
  documents: DocumentRequirement[];
}

export interface PortalConfig {
  constitutions: ConstitutionRule[];
  turnoverBands: string[];
  indianStates: string[];
  declaration: {
    version: string;
    items: Array<{ id: string; text: string }>;
  };
  support: {
    email: string;
    phone: string;
  };
}

export interface AddressData {
  line1: string;
  line2?: string;
  city: string;
  state: string;
  pinCode: string;
  country: string;
}

export interface BusinessData {
  legalName?: string;
  tradeName?: string;
  constitutionType?: ConstitutionType;
  pan?: string;
  gstin?: string;
  cin?: string;
  llpin?: string;
  incorporationDate?: string;
  businessActivity?: string;
  industry?: string;
  turnoverBand?: string;
  employeeCount?: number;
  website?: string;
  registeredAddress?: AddressData;
  communicationSameAsRegistered: boolean;
  communicationAddress?: AddressData;
  hasDifferentOperatingAddress: boolean;
  operatingAddress?: AddressData;
}

export interface BusinessPersonItem {
  _id?: string;
  fullName: string;
  designation: string;
  roleType: 'DIRECTOR' | 'PROMOTER' | 'PARTNER' | 'PROPRIETOR' | 'TRUSTEE' | 'MEMBER';
  dateOfBirth?: string;
  pan?: string;
  dinOrDpin?: string;
  email: string;
  mobile: string;
  ownershipPercentage?: number;
  residentialAddress?: string;
}

export interface SignatoryItem {
  _id?: string;
  fullName: string;
  designation: string;
  email: string;
  mobile: string;
  pan?: string;
  authorizationType:
    | 'BOARD_RESOLUTION'
    | 'POWER_OF_ATTORNEY'
    | 'PARTNERSHIP_AUTHORIZATION'
    | 'PROPRIETOR_SELF'
    | 'TRUST_RESOLUTION';
  isPrimaryDeclarationSignatory: boolean;
}

export interface OwnershipItem {
  _id?: string;
  ownerName: string;
  ownerType: 'INDIVIDUAL' | 'ENTITY';
  ownershipPercentage: number;
  isBeneficialOwner: boolean;
  panOrId?: string;
  nationality?: string;
}

export interface UploadedDocMeta {
  id: string;
  categoryCode: string;
  categoryLabel: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  version: number;
  customerStatus: 'UPLOADED' | 'ACCEPTED' | 'ACTION_REQUIRED' | 'REPLACED';
  resubmissionInstruction?: string;
  uploadedAt: string;
}

export interface ChecklistItem extends DocumentRequirement {
  uploadedDocument: UploadedDocMeta | null;
}

export interface ApplicationReview {
  readyToSubmit: boolean;
  issues: Array<{ step: number; section: string; message: string }>;
  missingDocuments: Array<{ categoryCode: string; label: string }>;
  ownershipTotal: number;
  completedSections: number[];
}

export interface ApplicationDetailResponse {
  application: {
    id: string;
    referenceNumber: string;
    status: CustomerVisibleStatus;
    statusLabel: string;
    statusDescription: string;
    currentStep: number;
    completedSteps: number[];
    submittedAt?: string;
    createdAt: string;
    updatedAt: string;
  };
  business: BusinessData | null;
  people: BusinessPersonItem[];
  signatories: SignatoryItem[];
  ownerships: OwnershipItem[];
  documents: UploadedDocMeta[];
  review: ApplicationReview;
}

export interface ApplicationListItem {
  id: string;
  referenceNumber: string;
  status: CustomerVisibleStatus;
  statusLabel: string;
  currentStep: number;
  completedSteps: number[];
  businessName: string;
  constitutionType: ConstitutionType | null;
  constitutionLabel: string | null;
  submittedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TrackingResponse {
  application: {
    id: string;
    referenceNumber: string;
    status: CustomerVisibleStatus;
    statusLabel: string;
    statusDescription: string;
    submittedAt?: string;
    createdAt: string;
    updatedAt: string;
    businessName: string;
    constitutionType: ConstitutionType | null;
    statusHistory: Array<{
      status: CustomerVisibleStatus;
      label: string;
      message: string;
      occurredAt: string;
    }>;
  };
  consent: {
    declarationVersion: string;
    signatoryName: string;
    acceptedAt: string;
  } | null;
  requests: Array<{
    id: string;
    title: string;
    description: string;
    requestType: 'DOCUMENT' | 'INFO_CORRECTION';
    targetDocumentCategory?: string;
    status: 'OPEN' | 'RESPONDED' | 'RESOLVED';
    customerResponse?: string;
    respondedAt?: string;
    createdAt: string;
  }>;
  notifications: Array<{
    channel: 'EMAIL' | 'SMS';
    eventType: string;
    subject: string;
    bodyPreview: string;
    sentAt: string;
  }>;
}
