import { Types } from 'mongoose';
import { Customer } from '../models/Customer';
import { BusinessPerson } from '../models/BusinessPerson';
import { Signatory } from '../models/Signatory';
import { Ownership } from '../models/Ownership';
import { OnboardingDocument } from '../models/Document';
import { getConstitutionRule } from '../config/constitutionRules';

export interface ReviewIssue {
  step: number;
  section: string;
  message: string;
}

export interface ApplicationReviewSummary {
  readyToSubmit: boolean;
  issues: ReviewIssue[];
  missingDocuments: Array<{ categoryCode: string; label: string }>;
  ownershipTotal: number;
  completedSections: number[];
}

const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const PIN_REGEX = /^[1-9][0-9]{5}$/;

export async function evaluateApplicationReadiness(
  applicationId: Types.ObjectId | string
): Promise<ApplicationReviewSummary> {
  const [customer, people, signatories, ownerships, documents] = await Promise.all([
    Customer.findOne({ applicationId }),
    BusinessPerson.find({ applicationId }),
    Signatory.find({ applicationId }),
    Ownership.find({ applicationId }),
    OnboardingDocument.find({ applicationId, customerStatus: { $ne: 'REPLACED' } }),
  ]);

  const issues: ReviewIssue[] = [];
  const completedSections = new Set<number>();

  // Step 1: Business Information
  const rule = getConstitutionRule(customer?.constitutionType);
  const step1Issues: string[] = [];
  if (!customer?.legalName?.trim()) step1Issues.push('Legal business name is required.');
  if (!customer?.constitutionType) step1Issues.push('Business constitution type is required.');
  if (!customer?.pan || !PAN_REGEX.test(customer.pan)) step1Issues.push('Valid 10-character Entity PAN is required.');
  if (customer?.constitutionType && rule.requiresCin && !customer?.cin?.trim()) {
    step1Issues.push('CIN is mandatory for companies.');
  }
  if (customer?.constitutionType && rule.requiresLlpin && !customer?.llpin?.trim()) {
    step1Issues.push('LLPIN is mandatory for LLPs.');
  }
  if (!customer?.incorporationDate) step1Issues.push('Date of incorporation / commencement is required.');
  if (!customer?.businessActivity?.trim()) step1Issues.push('Primary business activity is required.');
  if (!customer?.industry?.trim()) step1Issues.push('Industry sector is required.');

  if (step1Issues.length === 0) {
    completedSections.add(1);
  } else {
    step1Issues.forEach((m) => issues.push({ step: 1, section: 'Business Information', message: m }));
  }

  // Step 2: Address Information
  const step2Issues: string[] = [];
  const reg = customer?.registeredAddress;
  if (!reg?.line1?.trim() || !reg?.city?.trim() || !reg?.state?.trim() || !PIN_REGEX.test(reg?.pinCode || '')) {
    step2Issues.push('Complete registered office address with valid 6-digit PIN code is required.');
  }
  if (customer && !customer.communicationSameAsRegistered) {
    const comm = customer.communicationAddress;
    if (!comm?.line1?.trim() || !comm?.city?.trim() || !comm?.state?.trim() || !PIN_REGEX.test(comm?.pinCode || '')) {
      step2Issues.push('Complete communication address with valid 6-digit PIN code is required.');
    }
  }
  if (step2Issues.length === 0) {
    completedSections.add(2);
  } else {
    step2Issues.forEach((m) => issues.push({ step: 2, section: 'Address Information', message: m }));
  }

  // Step 3: Directors / Promoters / Partners / Proprietor
  if (people.length < rule.minPeople) {
    issues.push({
      step: 3,
      section: rule.peopleLabel,
      message: `At least ${rule.minPeople} ${rule.peopleLabel.toLowerCase()} must be added for ${rule.label}.`,
    });
  } else {
    completedSections.add(3);
  }

  // Step 4: Authorized Signatories
  if (signatories.length < 1) {
    issues.push({
      step: 4,
      section: 'Authorized Signatories',
      message: 'At least one authorized signatory is required.',
    });
  } else if (!signatories.some((s) => s.isPrimaryDeclarationSignatory)) {
    issues.push({
      step: 4,
      section: 'Authorized Signatories',
      message: 'Select a primary signatory who will complete declarations.',
    });
  } else {
    completedSections.add(4);
  }

  // Step 5: Ownership Information
  const ownershipTotal = Number(
    ownerships.reduce((sum, item) => sum + (Number(item.ownershipPercentage) || 0), 0).toFixed(2)
  );
  if (rule.requiresOwnershipTotal100) {
    if (ownerships.length === 0) {
      issues.push({
        step: 5,
        section: 'Ownership Information',
        message: 'Shareholding / ownership details are required for this business constitution.',
      });
    } else if (Math.abs(ownershipTotal - 100) > 0.01) {
      issues.push({
        step: 5,
        section: 'Ownership Information',
        message: `Total ownership percentage is ${ownershipTotal}%. It must equal 100%.`,
      });
    } else {
      completedSections.add(5);
    }
  } else {
    completedSections.add(5);
  }

  // Step 6: Documents
  const uploadedCategories = new Set(documents.map((d) => d.categoryCode));
  const missingDocuments: Array<{ categoryCode: string; label: string }> = [];
  for (const reqDoc of rule.documents) {
    if (reqDoc.required && !uploadedCategories.has(reqDoc.categoryCode)) {
      missingDocuments.push({ categoryCode: reqDoc.categoryCode, label: reqDoc.label });
      issues.push({
        step: 6,
        section: 'Documents',
        message: `Required document missing: ${reqDoc.label}.`,
      });
    }
  }
  if (missingDocuments.length === 0 && customer?.constitutionType) {
    completedSections.add(6);
  }

  return {
    readyToSubmit: issues.length === 0,
    issues,
    missingDocuments,
    ownershipTotal,
    completedSections: Array.from(completedSections).sort((a, b) => a - b),
  };
}
