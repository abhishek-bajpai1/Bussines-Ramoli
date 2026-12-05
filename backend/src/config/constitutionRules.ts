export type ConstitutionType =
  | 'PROPRIETORSHIP'
  | 'PARTNERSHIP'
  | 'LLP'
  | 'PRIVATE_LIMITED'
  | 'PUBLIC_LIMITED'
  | 'TRUST'
  | 'SOCIETY'
  | 'OTHER';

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

const STANDARD_FORMATS: Array<'PDF' | 'JPG' | 'PNG'> = ['PDF', 'JPG', 'PNG'];

const COMMON_DOCS: DocumentRequirement[] = [
  {
    categoryCode: 'ENTITY_PAN',
    label: 'Business / Entity PAN Card',
    description: 'Clear copy of PAN card in the legal name of the entity (or proprietor PAN for sole proprietorship).',
    required: true,
    allowedFormats: STANDARD_FORMATS,
    maxSizeMb: 5,
  },
  {
    categoryCode: 'ADDRESS_PROOF',
    label: 'Registered Office Address Proof',
    description: 'Utility bill (< 3 months old), property tax receipt, or registered rent/lease agreement with NOC.',
    required: true,
    allowedFormats: STANDARD_FORMATS,
    maxSizeMb: 5,
  },
  {
    categoryCode: 'GST_CERTIFICATE',
    label: 'GST Registration Certificate',
    description: 'GST REG-06 certificate if GST registered.',
    required: false,
    allowedFormats: STANDARD_FORMATS,
    maxSizeMb: 5,
  },
  {
    categoryCode: 'SIGNATORY_KYC',
    label: 'Authorized Signatory Identity & Address Proof',
    description: 'PAN and Aadhaar/Passport/Driving License of primary authorized signatory.',
    required: true,
    allowedFormats: STANDARD_FORMATS,
    maxSizeMb: 5,
  },
];

export const CONSTITUTION_RULES: Record<ConstitutionType, ConstitutionRule> = {
  PROPRIETORSHIP: {
    type: 'PROPRIETORSHIP',
    label: 'Sole Proprietorship',
    description: 'Single-owner business operated in the proprietor’s name or trade name.',
    peopleLabel: 'Proprietor',
    minPeople: 1,
    maxPeople: 1,
    requiresCin: false,
    requiresLlpin: false,
    requiresGst: false,
    requiresOwnershipTotal100: false,
    requiresBeneficialOwnerDisclosure: false,
    documents: [
      ...COMMON_DOCS,
      {
        categoryCode: 'SHOP_ESTABLISHMENT_OR_UDYAM',
        label: 'Shop & Establishment / Udyam / Trade License',
        description: 'Any two government-issued business existence proofs (Udyam, Shop & Establishment, Municipal license).',
        required: true,
        allowedFormats: STANDARD_FORMATS,
        maxSizeMb: 5,
      },
    ],
  },
  PARTNERSHIP: {
    type: 'PARTNERSHIP',
    label: 'Partnership Firm',
    description: 'Business owned by two or more partners under a Partnership Deed.',
    peopleLabel: 'Partners',
    minPeople: 2,
    maxPeople: 50,
    requiresCin: false,
    requiresLlpin: false,
    requiresGst: false,
    requiresOwnershipTotal100: true,
    requiresBeneficialOwnerDisclosure: true,
    documents: [
      ...COMMON_DOCS,
      {
        categoryCode: 'PARTNERSHIP_DEED',
        label: 'Partnership Deed',
        description: 'Executed partnership deed signed by all partners (registered copy if registered).',
        required: true,
        allowedFormats: STANDARD_FORMATS,
        maxSizeMb: 5,
      },
      {
        categoryCode: 'AUTHORIZATION_LETTER',
        label: 'Partner Authorization Letter',
        description: 'Letter signed by all partners authorizing the signatory to act for the firm.',
        required: true,
        allowedFormats: STANDARD_FORMATS,
        maxSizeMb: 5,
      },
    ],
  },
  LLP: {
    type: 'LLP',
    label: 'Limited Liability Partnership (LLP)',
    description: 'Incorporated LLP registered with the Ministry of Corporate Affairs (MCA).',
    peopleLabel: 'Designated Partners',
    minPeople: 2,
    maxPeople: 50,
    requiresCin: false,
    requiresLlpin: true,
    requiresGst: false,
    requiresOwnershipTotal100: true,
    requiresBeneficialOwnerDisclosure: true,
    documents: [
      ...COMMON_DOCS,
      {
        categoryCode: 'CERTIFICATE_OF_INCORPORATION',
        label: 'Certificate of Incorporation (LLP)',
        description: 'MCA Certificate of Incorporation showing LLPIN.',
        required: true,
        allowedFormats: STANDARD_FORMATS,
        maxSizeMb: 5,
      },
      {
        categoryCode: 'LLP_AGREEMENT',
        label: 'LLP Agreement',
        description: 'Executed LLP Agreement along with latest Form 3 filing.',
        required: true,
        allowedFormats: STANDARD_FORMATS,
        maxSizeMb: 5,
      },
      {
        categoryCode: 'BOARD_RESOLUTION',
        label: 'LLP Resolution for Authorized Signatory',
        description: 'Resolution signed by designated partners authorizing signatories.',
        required: true,
        allowedFormats: STANDARD_FORMATS,
        maxSizeMb: 5,
      },
    ],
  },
  PRIVATE_LIMITED: {
    type: 'PRIVATE_LIMITED',
    label: 'Private Limited Company',
    description: 'Company incorporated under the Companies Act with private shareholding.',
    peopleLabel: 'Directors',
    minPeople: 2,
    maxPeople: 15,
    requiresCin: true,
    requiresLlpin: false,
    requiresGst: false,
    requiresOwnershipTotal100: true,
    requiresBeneficialOwnerDisclosure: true,
    documents: [
      ...COMMON_DOCS,
      {
        categoryCode: 'CERTIFICATE_OF_INCORPORATION',
        label: 'Certificate of Incorporation (COI)',
        description: 'MCA Certificate of Incorporation bearing the CIN.',
        required: true,
        allowedFormats: STANDARD_FORMATS,
        maxSizeMb: 5,
      },
      {
        categoryCode: 'MOA_AOA',
        label: 'Memorandum & Articles of Association (MOA & AOA)',
        description: 'Complete copy of MCA-filed MOA and AOA.',
        required: true,
        allowedFormats: STANDARD_FORMATS,
        maxSizeMb: 5,
      },
      {
        categoryCode: 'BOARD_RESOLUTION',
        label: 'Board Resolution',
        description: 'Certified true copy of Board Resolution authorizing onboarding and signatories.',
        required: true,
        allowedFormats: STANDARD_FORMATS,
        maxSizeMb: 5,
      },
      {
        categoryCode: 'SHAREHOLDING_PATTERN',
        label: 'Latest Shareholding Pattern / Beneficial Ownership Declaration',
        description: 'Certified shareholding pattern on company letterhead.',
        required: true,
        allowedFormats: STANDARD_FORMATS,
        maxSizeMb: 5,
      },
    ],
  },
  PUBLIC_LIMITED: {
    type: 'PUBLIC_LIMITED',
    label: 'Public Limited Company',
    description: 'Public company incorporated under the Companies Act.',
    peopleLabel: 'Directors',
    minPeople: 3,
    maxPeople: 15,
    requiresCin: true,
    requiresLlpin: false,
    requiresGst: false,
    requiresOwnershipTotal100: true,
    requiresBeneficialOwnerDisclosure: true,
    documents: [
      ...COMMON_DOCS,
      {
        categoryCode: 'CERTIFICATE_OF_INCORPORATION',
        label: 'Certificate of Incorporation & Commencement of Business',
        description: 'MCA Certificate of Incorporation bearing CIN.',
        required: true,
        allowedFormats: STANDARD_FORMATS,
        maxSizeMb: 5,
      },
      {
        categoryCode: 'MOA_AOA',
        label: 'Memorandum & Articles of Association (MOA & AOA)',
        description: 'Complete copy of MOA and AOA.',
        required: true,
        allowedFormats: STANDARD_FORMATS,
        maxSizeMb: 5,
      },
      {
        categoryCode: 'BOARD_RESOLUTION',
        label: 'Board Resolution',
        description: 'Certified true copy of Board Resolution authorizing onboarding and signatories.',
        required: true,
        allowedFormats: STANDARD_FORMATS,
        maxSizeMb: 5,
      },
    ],
  },
  TRUST: {
    type: 'TRUST',
    label: 'Trust',
    description: 'Public or private trust registered under an executed Trust Deed.',
    peopleLabel: 'Trustees',
    minPeople: 2,
    maxPeople: 25,
    requiresCin: false,
    requiresLlpin: false,
    requiresGst: false,
    requiresOwnershipTotal100: false,
    requiresBeneficialOwnerDisclosure: true,
    documents: [
      ...COMMON_DOCS,
      {
        categoryCode: 'TRUST_DEED',
        label: 'Registered Trust Deed',
        description: 'Copy of executed and registered Trust Deed.',
        required: true,
        allowedFormats: STANDARD_FORMATS,
        maxSizeMb: 5,
      },
      {
        categoryCode: 'BOARD_RESOLUTION',
        label: 'Trustees Resolution',
        description: 'Resolution signed by trustees authorizing the signatory.',
        required: true,
        allowedFormats: STANDARD_FORMATS,
        maxSizeMb: 5,
      },
    ],
  },
  SOCIETY: {
    type: 'SOCIETY',
    label: 'Society',
    description: 'Society registered under the Societies Registration Act.',
    peopleLabel: 'Governing Body Members',
    minPeople: 2,
    maxPeople: 25,
    requiresCin: false,
    requiresLlpin: false,
    requiresGst: false,
    requiresOwnershipTotal100: false,
    requiresBeneficialOwnerDisclosure: true,
    documents: [
      ...COMMON_DOCS,
      {
        categoryCode: 'SOCIETY_REGISTRATION',
        label: 'Certificate of Registration & Bye-Laws',
        description: 'Society registration certificate and approved bye-laws/memorandum.',
        required: true,
        allowedFormats: STANDARD_FORMATS,
        maxSizeMb: 5,
      },
      {
        categoryCode: 'BOARD_RESOLUTION',
        label: 'Managing Committee Resolution',
        description: 'Resolution authorizing the signatory.',
        required: true,
        allowedFormats: STANDARD_FORMATS,
        maxSizeMb: 5,
      },
    ],
  },
  OTHER: {
    type: 'OTHER',
    label: 'Other Registered Entity',
    description: 'Co-operative society, HUF, association of persons, or statutory body.',
    peopleLabel: 'Key Office Bearers / Members',
    minPeople: 1,
    maxPeople: 25,
    requiresCin: false,
    requiresLlpin: false,
    requiresGst: false,
    requiresOwnershipTotal100: false,
    requiresBeneficialOwnerDisclosure: true,
    documents: [
      ...COMMON_DOCS,
      {
        categoryCode: 'CONSTITUTION_DOCUMENT',
        label: 'Entity Constitution / Registration Proof',
        description: 'Official charter, registration certificate, or governing deed.',
        required: true,
        allowedFormats: STANDARD_FORMATS,
        maxSizeMb: 5,
      },
      {
        categoryCode: 'AUTHORIZATION_LETTER',
        label: 'Authorization Resolution / Letter',
        description: 'Document empowering the authorized signatory to act on behalf of the entity.',
        required: true,
        allowedFormats: STANDARD_FORMATS,
        maxSizeMb: 5,
      },
    ],
  },
};

export const DECLARATION_VERSION = 'v1.0-2026-IN';

export const DECLARATION_ITEMS = [
  {
    id: 'accuracy',
    text: 'I/We hereby declare that all business, ownership, director/partner, signatory, and address details furnished in this onboarding application are true, complete, and accurate to the best of my/our knowledge.',
  },
  {
    id: 'authority',
    text: 'I confirm that I am duly authorized by the business entity to submit this application, upload supporting KYC/constitutional documents, and make declarations on its behalf.',
  },
  {
    id: 'kyc_consent',
    text: 'I/We consent to the collection, storage, and verification of the submitted information and documents in accordance with applicable Indian KYC, AML, and data protection laws.',
  },
  {
    id: 'change_notice',
    text: 'I/We undertake to promptly inform the organization of any material changes to business constitution, beneficial ownership, authorized signatories, or registered address.',
  },
];

export const TURNOVER_BANDS = [
  'Up to ₹20 Lakhs',
  '₹20 Lakhs – ₹1 Crore',
  '₹1 Crore – ₹5 Crores',
  '₹5 Crores – ₹25 Crores',
  '₹25 Crores – ₹100 Crores',
  'Above ₹100 Crores',
];

export const INDIAN_STATES = [
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
  'Andaman and Nicobar Islands',
  'Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi',
  'Jammu and Kashmir',
  'Ladakh',
  'Lakshadweep',
  'Puducherry',
];

export function getConstitutionRule(type?: string): ConstitutionRule {
  if (type && type in CONSTITUTION_RULES) {
    return CONSTITUTION_RULES[type as ConstitutionType];
  }
  return CONSTITUTION_RULES.PRIVATE_LIMITED;
}
