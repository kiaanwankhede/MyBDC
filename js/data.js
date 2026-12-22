/* Sample data for MyBDC. Package, data product and system type names are real SAP names (SAP Help, SAP Learning),
   so the screens teach the right words. Tenants, users, numbers and dates are made up. */
'use strict';
const SEED_VERSION = 1;

const PCE = 'SAP S/4HANA Cloud Private Edition';
const SFSF = 'SAP SuccessFactors';
// system types, as SAP for Me and the cockpit write them
const PUB = 'SAP S/4HANA Cloud Public Edition'; const T_BDC = 'SAP Business Data Cloud'; const T_DSP = 'SAP Datasphere'; const T_SAC = 'SAP Analytics Cloud'; const T_DBX = 'SAP Databricks'; const T_SNOW = 'SAP Snowflake';
const T_CON = 'SAP Business Data Cloud Connect'; const T_COMP = 'SAP Datasphere, Data Composer'; const T_HANA = 'SAP HANA Cloud'; const T_HDL = 'SAP HANA Cloud, Data Lake'; const T_REL = 'SAP Reltio'; const T_IAS = 'SAP Cloud Identity Services';
const NOTE_PREREQ = '3607594'; // the collection note SAP Help names for activation prerequisites

/* Data packages: [key, area, category, version, minimum system version, data products].
   A data product is written "TechnicalName" or "TechnicalName:source1+source2" when it is derived from others. */
const pk = (key, area, cat, ver, min, dps, extra = {}) => ({ key, type: 'Data Package', name: `SAP ${area} Data Products (${extra.sys || PCE})`, area, cat, ver, min, sysType: extra.sys || PCE,
  desc: `This Data Package contains Data Products for the ${extra.sys || PCE} area ${area}`, dps: dps.split(' '), ...extra });
const PACKS = [
  { key: 'wci', type: 'Intelligent Content', name: 'Working Capital Insights', cat: 'Finance', ver: '1.7.2', min: '2022.0.0', sysType: PCE, app: 'WCI', story: 'SAP_IA_WorkingCapital', folder: 'Finance',
    desc: 'Working Capital Insights visualizes working capital KPIs, such as net working capital, days sales outstanding and days payable outstanding, based on data from the financial areas of SAP S/4HANA.',
    doc: 'SAP S/4HANA Finance - Working Capital Insights', pages: ['Overview', 'Liquidity & Cash', 'Accounts Receivable', 'Accounts Payable', 'Inventory'],
    dps: 'BillableControl BusinessArea CashFlow Company CompanyCode ConsolidationChartOfAccounts ConsolidationSubitem ConsolidationUnit ControllingArea ControllingObject CostAnalysisResource CostCenter Country Currency Customer CustomerAccountGroup CustomerPaymentTerms EntryViewJournalEntry FinancialStatementVersion FunctionalArea GeneralLedgerAccount GeneralLedgerAccountHierarchy HouseBank JournalEntryHeader Ledger OperatingConcern PaymentMethod Plant ProfitCenter Product PurchasingOrganization SalesOrganization SalesTaxType Segment Supplier'.split(' ') },
  { key: 'rai', type: 'Intelligent Content', name: 'Receivables Insights', cat: 'Finance', ver: '1.2.0', min: '2022.0.0', sysType: PCE, app: 'RAI', story: 'SAP_IA_Receivables', folder: 'Finance',
    desc: 'Receivables Insights shows open and overdue receivables, payment behaviour and collection risk by customer, company code and country.', doc: 'SAP S/4HANA Finance - Receivables Insights', pages: ['Overview', 'Overdue Items', 'Payment Behaviour'],
    dps: 'Company CompanyCode Country Currency Customer CustomerAccountGroup CustomerPaymentTerms EntryViewJournalEntry GeneralLedgerAccount JournalEntryHeader ProfitCenter Segment'.split(' ') },
  { key: 'spi', type: 'Intelligent Content', name: 'Spend Control Insights', cat: 'Sourcing and Procurement', ver: '1.1.0', min: '2023.0.0', sysType: PCE, app: 'SCI', story: 'SAP_IA_SpendControl', folder: 'Procurement',
    desc: 'Spend Control Insights compares purchase order spend, budget and contract coverage by supplier, material group and plant.', doc: 'SAP S/4HANA Procurement - Spend Control Insights', pages: ['Overview', 'Suppliers', 'Contracts'],
    dps: 'CompanyCode CostCenter Currency MaterialGroup Plant Product PurchaseContract PurchaseOrder PurchaseRequisition PurchasingOrganization Supplier SupplierInvoice'.split(' ') },
  { key: 'pri', type: 'Intelligent Content', name: 'Product Footprint Insights', cat: 'Sustainability', ver: '1.0.1', min: '2025.0.0', sysType: PCE, app: 'PFI', story: 'SAP_IA_ProductFootprint', folder: 'Sustainability',
    desc: 'Product Footprint Insights shows emission factors and carbon footprints by product and plant.', doc: 'SAP S/4HANA Sustainability - Product Footprint Insights', pages: ['Overview', 'Products'], dps: 'Country Plant Product ProductFootprint Supplier'.split(' ') },
  { key: 'wfi', type: 'Intelligent Content', name: 'Core Workforce Insights', cat: 'Human Resources', ver: '1.4.0', min: '2505', sysType: SFSF, app: 'CWI', story: 'SAP_IA_CoreWorkforce', folder: 'Human Resources',
    desc: 'Core Workforce Insights provides an overview of headcount, movements, turnover and span of control across the organization.', doc: 'SAP SuccessFactors - Core Workforce Insights', pages: ['Overview', 'Headcount', 'Turnover'],
    dps: 'CoreWorkforceData CoreWorkforceStandardFields Country Department Division JobClassification LegalEntity Location WorkforceProfile'.split(' ') },
  { key: 'lri', type: 'Intelligent Content', name: 'Learning Insights', cat: 'Human Resources', ver: '1.0.0', min: '2511', sysType: SFSF, app: 'LRI', story: 'SAP_IA_Learning', folder: 'Human Resources', isNew: 2,
    desc: 'Learning Insights provides a comprehensive view of organizational learning and development through four key pages: Overview, Learning Impact, Assignments, and Classes. The Overview page presents high-level statistics on learning hours, completions and participation.',
    doc: 'SAP SuccessFactors - Learning Insights', pages: ['Overview', 'Learning Impact', 'Assignments', 'Classes'], dps: 'CurriculumAssignments GoalStatus LearningClasses LearningCurriculaData LearningHistory CareerDevelopmentLearningActivities WorkforceProfile'.split(' ') },
  { key: 'oni', type: 'Intelligent Content', name: 'Onboarding Insights', cat: 'Human Resources', ver: '1.0.0', min: '2511', sysType: SFSF, app: 'ONI', story: 'SAP_IA_Onboarding', folder: 'Human Resources', isNew: 3,
    desc: "Onboarding Insights provides a comprehensive view of the organization's onboarding process, highlighting total onboarding cases, completion rates, average onboarding duration, and drop-off rates. Visualizations track onboarding by month and department.",
    doc: 'SAP SuccessFactors - Onboarding Insights', pages: ['Overview', 'Cases'], dps: 'Department JobClassification LegalEntity Location OnboardingCase OnboardingTask WorkforceProfile'.split(' ') },
  { key: 'cdp', type: 'Data Package', name: 'Customer Data Platform and Datasphere Data Products', area: 'CDP', cat: 'Other', ver: '1.0.0', min: '2021.0.0', sysType: PCE, isNew: 1, desc: 'This Data Package contains Data Products generated by SAP CDP and SAP Datasphere, Data Composer', dps: 'ConsentRecord CustomerProfile CustomerSegment Customer'.split(' ') },
  pk('xap', 'Cross Applications', 'Other', '1.3.0', '2021.0.0', 'Address AddressConfigurationData Country HANACurrency'),
  pk('afc', 'Accounting and Financial Close', 'Finance', '1.9.0', '2021.0.0', 'BusinessArea ChartOfAccounts Company CompanyCode ControllingArea CostCenter CostCenterActivityType EntryViewJournalEntry FunctionalArea GeneralLedgerAccount GeneralLedgerAccountHierarchy InternalOrder JournalEntryHeader Ledger ProfitCenter Segment CompanyCodeJournalEntrySummary:JournalEntryHeader+CompanyCode'),
  pk('fio', 'Financial Operations', 'Finance', '1.6.0', '2021.0.0', 'BankStatement CashFlow Customer CustomerPaymentTerms DisputeCase HouseBank PaymentMethod CreditExposure Supplier CashPosition:CashFlow+HouseBank'),
  pk('grp', 'Group Reporting', 'Finance', '1.4.0', '2021.0.0', 'ConsolidationChartOfAccounts ConsolidationFinancialStatementItem ConsolidationGroup ConsolidationJournalEntry ConsolidationSubitem ConsolidationSupplier ConsolidationUnit'),
  pk('tre', 'Treasury Management', 'Finance', '1.2.0', '2021.0.0', 'BankAccount FinancialInstrument FinancialTransaction HouseBank InterestRate TreasuryPosition'),
  pk('res', 'Real Estate', 'Finance', '1.0.0', '2025.0.0', 'RealEstateContract RealEstateObject'),
  pk('set', 'Settlement Management', 'Other', '1.0.0', '2025.0.0', 'CndnContrMgmtConfigurationData ConditionContract'),
  pk('sal', 'Sales', 'Sales', '1.5.0', '2023.0.0', 'BillingDocument Customer CustomerReturn DebitMemoRequest Product SalesContract SalesInquiry SalesOrder SalesOrganization SalesOrganizationalStructure SalesQuotation SalesScheduleLine OpenSalesOrders:SalesOrder+Customer', { missing: { SalesOrder: 'CDS view I_SalesOrderItem is not released for data extraction', SalesScheduleLine: 'CDS view I_SalesOrderScheduleLine is not released for data extraction' } }),
  pk('ser', 'Service', 'Other', '1.1.0', '2023.0.0', 'ServiceConfirmation ServiceContract ServiceOrder ServiceTransactionMasterAgreement BusinessSolutionQuotation'),
  pk('sub', 'Subscription Billing', 'Other', '1.0.1', '2023.0.0', 'SubscriptionContract SubscriptionOrder BillingDocument'),
  pk('src', 'Sourcing and Procurement', 'Other', '1.6.0', '2021.0.0', 'MaterialGroup PurchaseContract PurchaseOrder PurchaseRequisition PurchasingGroup PurchasingInfoRecord PurchasingOrganization RequestForQuotation SchedulingAgreement SourcingProject SourcingProjectQuotation Supplier SupplierInvoice SupplierQuotation'),
  pk('sup', 'Supply Chain', 'Other', '1.4.0', '2021.0.0', 'Batch InboundDelivery MaterialDocument MaterialStock OutboundDelivery Plant Product StorageLocation Warehouse WarehouseOrder WarehouseTask'),
  pk('man', 'Manufacturing', 'Other', '1.7.0', '2021.0.0', 'BillOfMaterial PlannedOrder ProductionOrder ProductionOrderConfirmation ProductionRouting ProductionVersion WorkCenter InspectionLot'),
  pk('ast', 'Asset Management', 'Other', '1.5.0', '2021.0.0', 'Equipment FunctionalLocation MaintenanceNotification MaintenanceOrder MaintenancePlan MeasuringPoint'),
  pk('rnd', 'RnD Engineering', 'Other', '1.7.0', '2021.0.0', 'ChangeMaster DocumentInfoRecord Product ProductSpecification Project WorkBreakdownStructureElement'),
  pk('dbm', 'Database and Data Management', 'Other', '1.2.0', '2021.0.0', 'BusinessPartner BusinessPartnerRelationship UnitOfMeasure'),
  pk('ehs', 'Environment, Health, and Safety and Product Compliance', 'Other', '1.1.0', '2023.0.0', 'DangerousGoodsClassification EHSIncident ProductComplianceAssessment ProductFootprint'),
  pk('cac', 'Contract Accounting', 'Other', '1.1.0', '2023.0.0', 'ContractAccount ContractAccountingDocument InstallmentPlan'),
  pk('psb', 'Public Sector Budgetory Reporting and Analytics', 'Other', '1.1.0', '2021.0.0', 'BudgetDocument CommitmentItem Fund FundsCenter Grant'),
  pk('oil', 'Production and Revenue Accounting in Oil and Gas', 'Unknown', '1.0.0', '2023.0.0', 'DivisionOfInterest WellCompletion VolumeAllocation'),
  pk('ret', 'Retail', 'Other', '1.2.0', '2021.0.0', 'Article Assortment Promotion RetailStore'),
  pk('uti', 'Utilities', 'Other', '1.1.0', '2021.0.0', 'MeterReadingDocument UtilitiesContract UtilitiesInstallation'),
  pk('chr', 'Core HR and Payroll', 'Human Resources', '1.3.0', '2505', 'CoreWorkforceData CoreWorkforceStandardFields Department Division JobClassification LegalEntity Location PayrollResult WorkforceProfile', { sys: SFSF }),
  pk('tim', 'Time Management', 'Human Resources', '1.1.0', '2505', 'AbsenceTypeAndCategory EmployeeTimeOff HCMDataConfiguration TimeAccount', { sys: SFSF }),
  pk('tal', 'Talent Management', 'Human Resources', '1.2.0', '2505', 'CareerDevelopmentLearningActivities CurriculumAssignments DaysToFill GoalStatus JobRequisition LearningClasses LearningCurriculaData LearningHistory', { sys: SFSF }),
];
// the same areas for the public edition, whose data products come from the same business objects
['xap', 'afc', 'fio', 'sal', 'src', 'sup'].forEach(k => { const p = PACKS.find(x => x.key === k); PACKS.push(pk(k + '-pub', p.area, p.cat, p.ver, '2508', p.dps.join(' '), { sys: PUB })); });
const pack = key => PACKS.find(p => p.key === key);

/* Change log of each package: versions newest first. "at" is the date SAP released it. */
const CHANGES = {
  wci: [['1.7.2', '2026-03-02', 'Corrects the days payable outstanding calculation when a company code has no supplier invoices.'], ['1.7.1', '2026-01-19', 'Better load time of the Inventory page.'], ['1.7.0', '2025-11-24', 'New Return on Capital Employed (ROCE) chart on the Liquidity & Cash page.']],
  chr: [['1.3.0', '2026-10-12', 'New data product PayrollResult.'], ['1.2.0', '2026-06-08', 'CoreWorkforceData contains the fields position and cost center.'], ['1.1.0', '2026-02-16', 'New data product LegalEntity.']],
};
const changesOf = p => CHANGES[p.key] || [[p.ver, '2026-09-14', 'Maintenance update.'], ['1.0.0', '2025-06-16', 'First release.']];

/* Data products with their own wording; the others are described from their name. */
const DP_TEXT = {
  GoalStatus: 'Provides data about the status of all the goals in your organization.', CurriculumAssignments: 'Provides data about the curricula assignments to users and-or user groups.',
  LearningClasses: 'Provides data about scheduled instances of courses, including start and end times, and associated resources such as instructors and locations.',
  AbsenceTypeAndCategory: 'Provides data about predefined absence codes for various types of employee absences and captures custom absence categories for organization-specific needs.',
  HCMDataConfiguration: 'Provides information about the configuration saved using the Manage Analytics Data Product admin tool.', LearningCurriculaData: 'Provides data about how curricula is managed and tracked in the organization.',
  CareerDevelopmentLearningActivities: 'Provides data that facilitates analysis of development and career goals with learning data through metrics like Number of Learning Activities.',
  DaysToFill: 'Provides event-based data with one record per requisition recorded against the fill date, and one record per requisition recorded against the hire date.',
  CndnContrMgmtConfigurationData: 'Condition Contract Management Configuration Data is a collection of information configured by customers, along with SAP defined code list values, for condition contract management.',
  ConditionContract: 'A condition contract is a document to manage conditions negotiated with a business partner. It represents an agreement on the conditions which can be settled.',
};
const dpLabel = n => n.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').replace(/ (Of|And|For|To) /g, m => m.toLowerCase());
const dpDesc = n => DP_TEXT[n] || `Data Product ${dpLabel(n)}`;
// every data product once: { n, sysType, ver, from: [sources], packs: [keys] }
const DPS = (() => { const m = {};
  PACKS.forEach(p => { p.dps = p.dps.map(x => { const [n, src] = x.split(':'); const id = n + '|' + p.sysType;
    const d = m[id] = m[id] || { id, n, sysType: p.sysType, ver: n === 'ConsolidationSubitem' ? '1.0.1' : '1.0.0', from: [], packs: [] };
    if (src) d.from = src.split('+'); d.packs.push(p.key); return n; }); });
  return m; })();
const dpOf = (n, sysType) => DPS[n + '|' + sysType];

function seedState() {
  const me = { name: 'Alex Archer', first: 'Alex', last: 'Archer', email: 'alex.archer@bestrun.example', initials: 'AA', id: 'AARCHER' };
  const s = {
    version: SEED_VERSION, me,
    formations: [{ id: 'f1', name: 'BestRun BDC EU10 Setup', type: 'Integration with SAP Business Data Cloud', status: 'Ready', systems: ['bdc', 'dsp', 'sac', 's4', 'dbx', 'snow', 'sf'] }],
    systems: [
      { id: 'sac', name: 'bestrun-analytics.eu10', type: 'SAP Analytics Cloud', label: 'SAP Analytics Cloud (cf-eu10)', ver: '', url: 'https://bestrun-analytics.eu10.hcs.cloud.example' },
      { id: 'dsp', name: 'bestrun-datasphere.eu10', type: 'SAP Datasphere', label: 'SAP Datasphere (cf-eu10)', ver: '', url: 'https://bestrun-datasphere.eu10.hcs.cloud.example' },
      { id: 's4', name: 'HE4_400_BESTRUN', type: PCE, label: PCE, alias: 'S4', ver: '2023', full: '2023.0.0', url: 'he4.bestrun.example', source: true, conn: 'Connected' },
      { id: 'dbx', name: 'databricks-03c417e2', type: 'SAP Databricks', label: 'SAP Databricks', ver: '', url: 'https://accounts.databricks.example/select-workspace' },
      { id: 'snow', name: 'snowflake-7af73ac1', type: 'SAP Snowflake', label: 'SAP Snowflake', ver: '', url: 'https://e1d376a9.snowflake.example' },
      { id: 'sf', name: 'SFBESTRUN01', type: SFSF, label: 'SAP SuccessFactors (DC57)', alias: 'SF', ver: '2511', full: '2511', url: 'https://hcm-eu10.hr.example/login?company=SFBESTRUN01', source: true, conn: 'Connected' },
      { id: 'bdc', name: 'bestrun-bdc.eu10', type: 'SAP Business Data Cloud', label: 'SAP Business Data Cloud (cf-eu10)', ver: '', url: 'https://bestrun-bdc.eu10.hcs.cloud.example' },
    ],
    inst: [
      { id: 'i-wci', pkg: 'wci', ver: '1.7.2', sys: 's4', bname: '', loc: 'f1', status: 'Installed', start: '2026-10-13T07:02:44Z', end: '2026-10-13T09:40:11Z', mod: '2026-10-13T09:40:11Z' },
      { id: 'i-xap', pkg: 'xap', ver: '1.3.0', sys: 's4', start: '2026-11-09T03:34:27Z', end: '2026-11-09T10:03:23Z', mod: '2026-11-09T10:03:23Z' },
      { id: 'i-chr', pkg: 'chr', ver: '1.2.0', sys: 'sf', start: '2026-07-20T06:15:02Z', end: '2026-07-20T06:58:40Z', mod: '2026-07-20T06:58:40Z' },
    ],
    dps: {}, jobs: [], notes: [], log: [],
  };
  const act = (names, sys, at, ver) => names.forEach((n, i) => { s.dps[n + '@' + sys] = { life: 'Active', ver: ver || dpOf(n, sys === 'sf' ? SFSF : PCE).ver, act: new Date(+new Date(at) + i * 47e3).toISOString(), job: i }; });
  act(pack('xap').dps, 's4', '2026-11-09T04:40:14Z');
  pack('xap').dps.forEach(n => { s.dps[n + '@s4'].pkg = 'xap'; });
  act(pack('wci').dps.filter(n => n !== 'Country'), 's4', '2026-10-13T07:20:05Z');
  act(['CoreWorkforceData', 'CoreWorkforceStandardFields', 'Department', 'Division', 'JobClassification', 'Location'], 'sf', '2026-07-20T06:20:00Z');
  Object.keys(s.dps).filter(k => k.endsWith('@sf')).forEach(k => { s.dps[k].pkg = 'chr'; });
  s.dps['CoreWorkforceData@sf'].ver = '0.9.0'; // older than 1.0.0, so the data product shows Update Available
  s.notes = [
    { id: 'n1', t: 'Update available', d: 'SAP Core HR and Payroll Data Products (SAP SuccessFactors): version 1.3.0 can be installed.', prio: 'Medium', at: '2026-12-21T05:10:00Z', read: false, href: '#/bdc/content/i-chr' },
    { id: 'n2', t: 'Installation completed', d: 'Working Capital Insights was installed for HE4_400_BESTRUN.', prio: 'Low', at: '2026-10-13T09:40:11Z', read: true, href: '#/bdc/content/i-wci' },
  ];
  return s;
}
