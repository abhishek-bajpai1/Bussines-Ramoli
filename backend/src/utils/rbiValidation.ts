import { ConstitutionType } from '../config/constitutionRules';

const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const CIN_REGEX = /^[LU][0-9]{5}[A-Z]{2}[0-9]{4}(PTC|PLC|OPC|NPL|GOI|SGC|GAP|FLC|ULL|ULT)[0-9]{6}$/;
const LLPIN_REGEX = /^[A-Z]{3}-[0-9]{4}$/;

/**
 * RBI KYC Master Direction / Income Tax PAN 4th-character entity-type mapping.
 */
const ALLOWED_PAN_4TH_CHAR: Record<ConstitutionType, { chars: string[]; label: string }> = {
  PROPRIETORSHIP: { chars: ['P'], label: 'Individual / Proprietor (4th letter must be P)' },
  PARTNERSHIP: { chars: ['F'], label: 'Partnership Firm (4th letter must be F)' },
  LLP: { chars: ['F'], label: 'LLP (4th letter must be F)' },
  PRIVATE_LIMITED: { chars: ['C'], label: 'Company (4th letter must be C)' },
  PUBLIC_LIMITED: { chars: ['C'], label: 'Company (4th letter must be C)' },
  TRUST: { chars: ['T'], label: 'Trust (4th letter must be T)' },
  SOCIETY: { chars: ['A', 'T'], label: 'Society / AOP (4th letter must be A or T)' },
  OTHER: { chars: ['A', 'B', 'C', 'F', 'G', 'H', 'J', 'L', 'P', 'T'], label: 'Valid Indian entity PAN' },
};

export function validatePanForConstitution(
  pan: string,
  constitutionType: ConstitutionType
): string | null {
  const normalized = pan.trim().toUpperCase();
  if (!PAN_REGEX.test(normalized)) {
    return 'Enter a valid 10-character PAN (e.g., AAACR1234F).';
  }
  const rule = ALLOWED_PAN_4TH_CHAR[constitutionType];
  if (rule && !rule.chars.includes(normalized[3])) {
    return `PAN does not match ${constitutionType.replace(/_/g, ' ')} per RBI KYC norms: ${rule.label}.`;
  }
  return null;
}

export function validateIndividualPan(pan?: string): string | null {
  if (!pan || !pan.trim()) return null;
  const normalized = pan.trim().toUpperCase();
  if (!PAN_REGEX.test(normalized)) {
    return 'Enter a valid 10-character individual PAN.';
  }
  if (normalized[3] !== 'P') {
    return 'Individual PAN for a Director/Partner/Proprietor must have "P" as the 4th character.';
  }
  return null;
}

export function validateGstinAgainstPan(gstin: string | undefined, pan: string): string | null {
  if (!gstin || !gstin.trim()) return null;
  const normGst = gstin.trim().toUpperCase();
  const normPan = pan.trim().toUpperCase();

  if (!GSTIN_REGEX.test(normGst)) {
    return 'Enter a valid 15-character GSTIN.';
  }

  const stateCode = Number(normGst.slice(0, 2));
  if (stateCode < 1 || stateCode > 38) {
    return 'GSTIN contains an invalid Indian state code (must be 01–38).';
  }

  const embeddedPan = normGst.slice(2, 12);
  if (embeddedPan !== normPan) {
    return `GSTIN PAN segment (${embeddedPan}) does not match the Entity PAN (${normPan}).`;
  }

  return null;
}

export function validateCinForConstitution(
  cin: string | undefined,
  constitutionType: ConstitutionType
): string | null {
  if (!cin || !cin.trim()) return null;
  const normCin = cin.trim().toUpperCase();

  if (!CIN_REGEX.test(normCin)) {
    return 'Enter a valid 21-character MCA CIN (e.g., U12345MH2020PTC123456).';
  }

  const companyClass = normCin.slice(12, 15);
  if (constitutionType === 'PRIVATE_LIMITED' && companyClass !== 'PTC' && companyClass !== 'OPC') {
    return 'Private Limited Company CIN must have company class PTC or OPC.';
  }
  if (constitutionType === 'PUBLIC_LIMITED' && companyClass !== 'PLC') {
    return 'Public Limited Company CIN must have company class PLC.';
  }

  return null;
}

export function validateLlpin(llpin: string | undefined): string | null {
  if (!llpin || !llpin.trim()) return null;
  const norm = llpin.trim().toUpperCase();
  if (!LLPIN_REGEX.test(norm)) {
    return 'Enter a valid MCA LLPIN format (e.g., AAA-1234).';
  }
  return null;
}

export function validateIncorporationDate(dateStr: string): string | null {
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) {
    return 'Enter a valid incorporation / commencement date.';
  }
  const today = new Date();
  today.setHours(23, 59, 59, 999);
  if (parsed > today) {
    return 'Date of incorporation cannot be in the future.';
  }
  if (parsed.getFullYear() < 1850) {
    return 'Please enter a valid incorporation year.';
  }
  return null;
}

/**
 * RBI KYC Master Direction (PMLA Rule 9 Amendment):
 * Any individual holding > 10% ownership/profit share in a Company, Partnership, or LLP
 * must be declared as a Beneficial Owner (UBO).
 */
export function validateRbiBeneficialOwnership(
  ownerships: Array<{ ownerName: string; ownerType: 'INDIVIDUAL' | 'ENTITY'; ownershipPercentage: number; isBeneficialOwner: boolean }>,
  constitutionType?: ConstitutionType
): string | null {
  const boApplicable: ConstitutionType[] = [
    'PRIVATE_LIMITED',
    'PUBLIC_LIMITED',
    'PARTNERSHIP',
    'LLP',
  ];
  if (!constitutionType || !boApplicable.includes(constitutionType)) return null;

  for (const owner of ownerships) {
    if (owner.ownerType === 'INDIVIDUAL' && owner.ownershipPercentage > 10 && !owner.isBeneficialOwner) {
      return `Per RBI KYC & PMLA guidelines, "${owner.ownerName}" holds ${owner.ownershipPercentage}% (> 10%) and must be marked as an Ultimate Beneficial Owner (UBO).`;
    }
  }
  return null;
}
