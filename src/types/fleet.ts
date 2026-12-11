export const DOCUMENT_TYPES = [
  'ROP',
  'RAS',
  'VOC',
  'MM',
  'IVMS',
  'DFMS',
  'SPEEDLIMIT',
  'TPI',
  'MPI',
  'LOAD TEST',
  'CALIBRATION',
  'CALIBRATION2',
  'CIVIL DEFENCE',
] as const;

export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export const FLEET_CATEGORIES = [
  'STATIC EQUIPMENT',
  'LIGHT VEHICLE',
  'HEAVY VEHICLE',
  'MOBILE EARTH MOVING EQUIPMENT',
  'EARTH MOVING EQUIPMENT',
] as const;

export type FleetCategory = (typeof FLEET_CATEGORIES)[number];

export const EQUIPMENT_TYPES = ['P&E', 'NON P&E', 'HIRE'] as const;
export type EquipmentType = (typeof EQUIPMENT_TYPES)[number];

export type ExpiryBucket =
  | 'Expired before month'
  | 'Expiring in month'
  | 'Expiring next month'
  | 'Valid later';

export const EXPIRY_BUCKETS: ExpiryBucket[] = [
  'Expired before month',
  'Expiring in month',
  'Expiring next month',
  'Valid later',
];

export type PMStatus = 'PENDING' | 'COMPLETED';

export type RepairType = 'MIN' | 'MJR' | 'Accident';
export type BreakdownStatus = 'UP' | 'WC';

export interface MasterUnit {
  id: string;
  slNo: number;
  company: string;
  unitNumber: string;
  regNo: string;
  serialNumber: string;
  description: string;
  category: FleetCategory;
  equipmentType: EquipmentType;
  equipmentStatus: string;
  branchPlant: string;
  businessUnit: string;
  location: string;
  project: string;
  avLocation: string;
  firstConfirmedBy: string;
  secondConfirmedBy: string;
  remark: string;
}

export const EXTRA_REGISTER_DOC_TYPES = [
  'WIRE ROPE',
  'HAND RAIL MPI',
  'Technical Specifcation',
  'Relife Value',
  'Center of Gravity',
] as const;

export type ExtraRegisterDocType = (typeof EXTRA_REGISTER_DOC_TYPES)[number];

export interface DocumentRecord {
  id: string;
  slNo: number;
  company: string;
  unitNumber: string;
  regNo: string;
  description: string;
  make?: string;
  hireSub?: string;
  category?: string;
  model?: string;
  ivmsInstalledBy?: string;
  dfmsInstalledBy2?: string;
  mobDate?: string;
  extraDocs?: Partial<Record<ExtraRegisterDocType, string>>;
  docs: Record<DocumentType, string>;
}

export interface PMServiceRecord {
  id: string;
  slNo: number;
  unitNumber: string;
  description: string;
  equipmentStatus: string;
  avLocation: string;
  secondConfirmedBy: string;
  lastPmDate: string;
  nextPmDate: string;
  nextPmType: string;
  status: PMStatus;
  remark: string;
}

export interface BreakdownRecord {
  id: string;
  srNo: number;
  fleetCode: string;
  makeModel: string;
  repairType: RepairType;
  repairDescription: string;
  dateBD: string;
  dateIn: string;
  repairLocation: string;
  branchPlant: string;
  status: BreakdownStatus;
  remarks: string;
  bdClosedDate: string;
  normalBreakdownDays: number;
  demobBDDays: number;
  totalBreakdownDays: number;
  brNumber: string;
}

export interface FleetWorkbookData {
  masterList: MasterUnit[];
  documents: DocumentRecord[];
  pmServices: PMServiceRecord[];
  breakdowns: BreakdownRecord[];
  listsSheet?: Record<string, string[]>;
  sourceFileName?: string;
  lastImportedAt?: string;
}

export interface GlobalFilters {
  month: number; // 0-11
  year: number;
  documentType: 'ALL' | DocumentType;
  listStatus: ExpiryBucket;
  vendor: 'ALL' | string;
  equipmentType: 'ALL' | EquipmentType;
  searchQuery: string;
}

export type ActiveTab =
  | 'DASHBOARD'
  | 'DOWN LIST'
  | 'DOCUMENTS'
  | 'MASTER'
  | 'PM SERVICE'
  | 'BD';

export interface EnrichedDocumentUnit {
  docRecord: DocumentRecord;
  masterUnit?: MasterUnit;
  resolvedCategory: FleetCategory;
  resolvedEquipmentType: EquipmentType;
  resolvedVendor: string;
}

export interface MatchingDocItem {
  unit: EnrichedDocumentUnit;
  docType: DocumentType;
  expiryDate: string;
  bucket: ExpiryBucket;
}
