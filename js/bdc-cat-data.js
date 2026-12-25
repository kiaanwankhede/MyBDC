/* Catalog sample data: data product details, entities and columns, targets, access requests, terms and conditions.
   Added to a saved state when it is missing, so nobody loses their work when MyBDC grows. */
'use strict';
const PERSONAL = 'Address BusinessPartner BusinessPartnerRelationship Customer Supplier CustomerProfile ConsentRecord CoreWorkforceData CoreWorkforceStandardFields WorkforceProfile PayrollResult EmployeeTimeOff GoalStatus LearningHistory CurriculumAssignments OnboardingCase TimeAccount ContractAccount JobRequisition'.split(' ');
const SENSITIVE = 'Customer Supplier CoreWorkforceData PayrollResult WorkforceProfile EmployeeTimeOff CustomerProfile'.split(' ');
/* Entities of the best known data products: Entity: [columns]. "*" marks a key, "!" personal and "!!" sensitive data. */
const DP_ENT = {
  Customer: { Customer: '*Customer CustomerName! CustomerAccountGroup Country CityName! PostalCode! TaxNumber1!! CreationDate OrderIsBlockedForCustomer', CustomerCompany: '*Customer *CompanyCode ReconciliationAccount PaymentTerms PaymentMethodsList DunningProcedure', CustomerSalesArea: '*Customer *SalesOrganization *DistributionChannel *Division Currency CustomerPaymentTerms IncotermsClassification', CustomerSalesAreaTax: '*Customer *DepartureCountry *CustomerTaxCategory CustomerTaxClassification', CustomerUnloadingPoint: '*Customer *UnloadingPointName FactoryCalendar' },
  Supplier: { Supplier: '*Supplier SupplierName! SupplierAccountGroup Country CityName! TaxNumber1!! CreationDate PaymentIsBlockedForSupplier', SupplierCompany: '*Supplier *CompanyCode ReconciliationAccount PaymentTerms', SupplierPurchasingOrganization: '*Supplier *PurchasingOrganization PurchaseOrderCurrency PaymentTerms' },
  CompanyCode: { CompanyCode: '*CompanyCode CompanyCodeName CityName Country Currency Language ChartOfAccounts FiscalYearVariant Company CreditControlArea ControllingArea' },
  CashFlow: { CashFlow: '*CashFlowID CompanyCode PostingDate TransactionDate PlanningLevel CertaintyLevel LiquidityItem GLAccount HouseBank AmountInTransactionCurrency TransactionCurrency AmountInCompanyCodeCurrency CompanyCodeCurrency', CashFlowForecast: '*CashFlowForecastID CompanyCode PlanningDate PlanningLevel CertaintyLevel LiquidityItem AmountInCompanyCodeCurrency CompanyCodeCurrency' },
  EntryViewJournalEntry: { EntryViewJournalEntry: '*SourceLedger *CompanyCode *FiscalYear *AccountingDocument *LedgerGLLineItem GLAccount CostCenter ProfitCenter Customer Supplier PostingDate ClearingDate NetDueDate AmountInCompanyCodeCurrency CompanyCodeCurrency DebitCreditCode' },
  JournalEntryHeader: { JournalEntryHeader: '*CompanyCode *FiscalYear *AccountingDocument AccountingDocumentType PostingDate DocumentDate AccountingDocumentHeaderText CreatedByUser!', JournalEntryHeaderText: '*CompanyCode *FiscalYear *AccountingDocument *Language Text' },
  CostCenter: { CostCenter: '*ControllingArea *CostCenter *ValidityEndDate ValidityStartDate CostCenterCategory CompanyCode ProfitCenter Department', CostCenterText: '*Language *ControllingArea *CostCenter *ValidityEndDate CostCenterName CostCenterDescription' },
  ProfitCenter: { ProfitCenter: '*ControllingArea *ProfitCenter *ValidityEndDate ValidityStartDate Segment Department', ProfitCenterText: '*Language *ControllingArea *ProfitCenter ProfitCenterName' },
  GeneralLedgerAccount: { GeneralLedgerAccount: '*ChartOfAccounts *GLAccount GLAccountGroup IsBalanceSheetAccount IsProfitLossAccount GLAccountType', GeneralLedgerAccountText: '*Language *ChartOfAccounts *GLAccount GLAccountName GLAccountLongName' },
  Product: { Product: '*Product ProductType ProductGroup BaseUnit GrossWeight WeightUnit CreationDate', ProductDescription: '*Product *Language ProductDescription', ProductPlant: '*Product *Plant MRPType ProcurementType' },
  SalesOrder: { SalesOrder: '*SalesOrder SalesOrderType SalesOrganization SoldToParty SalesOrderDate TotalNetAmount TransactionCurrency OverallSDProcessStatus', SalesOrderItem: '*SalesOrder *SalesOrderItem Material OrderQuantity OrderQuantityUnit NetAmount Plant' },
  Country: { Country: '*Country CountryThreeLetterISOCode IsEuropeanUnionMember CountryCurrency', CountryText: '*Country *Language CountryName' },
  Currency: { Currency: '*Currency CurrencyISOCode Decimals', CurrencyText: '*Currency *Language CurrencyName' },
  CoreWorkforceData: { CoreWorkforceData: '*EmployeeID *EffectiveDate FirstName! LastName! DateOfBirth!! Gender!! Department Location JobCode ManagerID! EmploymentStatus Position CostCenter', CoreWorkforceAssignment: '*EmployeeID *AssignmentID StartDate EndDate FTE', CoreWorkforceCompensation: '*EmployeeID *EffectiveDate PayGrade AnnualSalary!! Currency' },
  CompanyCodeJournalEntrySummary: { CompanyCodeJournalEntrySummary: '*CompanyCode *FiscalYear *FiscalYearPeriod *GLAccount AmountInCompanyCodeCurrency CompanyCodeCurrency NumberOfEntries' },
  HouseBank: { HouseBank: '*CompanyCode *HouseBank BankName BankCountry BankInternalID' },
  BankStatement: { BankStatement: '*BankStatement CompanyCode HouseBank BankStatementDate OpeningBalanceAmount ClosingBalanceAmount Currency' },
  DisputeCase: { DisputeCase: '*CaseID CompanyCode Customer CaseTitle CaseReason DisputeCaseText CreationDate ClosingDate DisputedAmount Currency CaseStatus CasePriority' },
  BillingDocument: { BillingDocument: '*BillingDocument BillingDocumentType SalesOrganization SoldToParty BillingDocumentDate TotalNetAmount TotalTaxAmount TransactionCurrency CompanyCode AccountingPostingStatus', BillingDocumentItem: '*BillingDocument *BillingDocumentItem Product BillingQuantity BillingQuantityUnit NetAmount SalesDocument Plant' },
  OpenSalesOrders: { OpenSalesOrders: '*OpenSalesOrders SoldToParty CustomerName! SalesOrderDate TotalNetAmount TransactionCurrency OverallSDProcessStatus' },
  CustomerReturn: { CustomerReturn: '*CustomerReturn SoldToParty Material ReturnReason ReturnReasonText ReturnDate OrderQuantity NetAmount TransactionCurrency' },
  PurchaseOrder: { PurchaseOrder: '*PurchaseOrder PurchaseOrderType CompanyCode PurchasingOrganization PurchasingGroup Supplier PurchaseOrderDate Currency TotalNetAmount', PurchaseOrderItem: '*PurchaseOrder *PurchaseOrderItem Material MaterialGroup Plant OrderQuantity OrderQuantityUnit NetPriceAmount NetAmount IsCompletelyDelivered' },
  SupplierInvoice: { SupplierInvoice: '*SupplierInvoice *FiscalYear CompanyCode Supplier PurchaseOrder DocumentDate PostingDate InvoiceGrossAmount Currency PaymentTerms NetDueDate PaymentBlockingReason SupplierInvoiceStatus' },
  Plant: { Plant: '*Plant PlantName CompanyCode CityName Country' },
  MaterialStock: { MaterialStock: '*Material *Plant *StorageLocation StockQuantity BaseUnit StockValueAmount Currency PostingDate' },
  ProductionOrder: { ProductionOrder: '*ProductionOrder ProductionOrderType Material Plant OrderPlannedTotalQuantity DeliveredQuantity ScrapQuantity PlannedStartDate ActualFinishDate OrderStatus' },
  Equipment: { Equipment: '*Equipment EquipmentName EquipmentCategory Plant ConstructionYear Manufacturer AcquisitionValueAmount Currency' },
  MaintenanceNotification: { MaintenanceNotification: '*MaintenanceNotification NotificationType NotificationText LongText Equipment FunctionalLocation MaintPriority CreationDate MalfunctionStartDate MalfunctionEndDate ReportedByUser! NotificationStatus' },
  MaintenanceOrder: { MaintenanceOrder: '*MaintenanceOrder MaintenanceOrderType Equipment FunctionalLocation MaintenancePlant PlannedStartDate PlannedEndDate TotalActualCostAmount Currency OrderStatus' },
  ServiceOrder: { ServiceOrder: '*ServiceOrder ServiceOrderType SoldToParty ServiceOrderDescription CreationDate RequestedServiceDate NetAmount TransactionCurrency ServiceOrderStatus' },
  CompanyCodeClustering: { company_code_clusters: 'TSNE_X TSNE_Y labels *CompanyCode' },
};
const COL_TYPE = c => /^TSNE/.test(c) ? 'Decimal(38, 18)' : c === 'labels' ? 'Integer64' : c === 'NumberOfEntries' ? 'Integer' : /LongText|CaseText|ReasonText/.test(c) ? 'String(1000)' : /Unit$/.test(c) ? 'String(3)' : /Amount|Salary|Weight|Quantity|Score|TSNE|FTE/.test(c) ? 'Decimal(23, 2)' : /Date$|^Date/.test(c) ? 'Date' : /^Is|IsBlocked/.test(c) ? 'Boolean' : /Cluster$|Decimals/.test(c) ? 'Integer' : /Name|Text|Description|Title/.test(c) ? 'String(80)' : /Currency|Language|Country/.test(c) ? 'String(5)' : 'String(10)';
const colLabel = c => dpLabel(c.replace(/_/g, ' ')).replace(/ID$/, ' ID').replace(/\s+/g, ' ');
// entsOf.more knows the data products that SAP Databricks published (js/dbx-bdc.js)
const entsOf = n => { const own = entsOf.more && entsOf.more(n); if (own) return own; const m = DP_ENT[n] || { [n]: `*${n} ${n}Type CompanyCode CreationDate LastChangeDate CreatedByUser!`, [n + 'Text']: `*${n} *Language ${n}Name` };
  return Object.entries(m).map(([e, cols]) => ({ n: e, label: colLabel(e), cols: cols.split(' ').map(c => ({ key: c[0] === '*', sens: c.endsWith('!!'), pers: c.endsWith('!'), n: c.replace(/[*!]/g, '') })).map(c => ({ ...c, label: colLabel(c.n), type: COL_TYPE(c.n) })) })); };
const LOB = p => ({ Finance: 'Finance', Sales: 'Sales', 'Human Resources': 'Human Resources' }[p.cat] || { src: 'Sourcing and Procurement', sup: 'Supply Chain', man: 'Manufacturing', ast: 'Asset Management', rnd: 'R&D / Engineering', ser: 'Service', ret: 'Sales' }[p.key.split('-')[0]] || 'Cross-Topic');
/* data products made inside the formation (not by an SAP source system) */
const OWN_DPS = [{ n: 'CompanyCodeClustering', sys: 'dbx', label: 'Company Code Clustering Data Product', ver: '1.0.0', at: '2026-09-09T08:02:46Z',
  desc: 'Data asset for company code clustering from SAP Databricks', long: 'This data product contains the data used for the company clustering prediction model. Company codes with a similar payment and cash flow behaviour get the same cluster number. The prepared data is reduced to two dimensions, so the clusters can be shown in a chart.' }];
/* where a data product can be installed: what a location is called, the locations of the sample system, those of a new system */
const TARGETS = {
  [T_DSP]: ['Space', { dsp: ['SALES_ANALYTICS', 'FINANCE_PLANNING', 'HR_REPORTING', 'SPACE_ARCHER'] }, ['SPACE_ARCHER']],
  [T_DBX]: ['Workspace', { dbx: ['bestrun-ml', 'bestrun-finance'] }, ['default-workspace']],
  [T_SNOW]: ['Account', { snow: ['BESTRUN_ANALYTICS'] }, ['MAIN_ACCOUNT']],
  [T_HANA]: ['Instance', {}, []], [T_CON]: ['Connection', {}, []], // the only location is the system itself
};
const target = id => { const x = B.sys(id); const t = x && TARGETS[x.type]; const a = x && x.type === T_DBX && S.dbx && S.dbx.acc[id]; return t && { loc: t[0], list: a ? a.ws.filter(w => !(w.prov > Date.now())).map(w => w.name) : t[1][id] || (t[2].length ? t[2] : [x.name]) }; };
const TC_TEXT = '<p>You may use this data product in accordance with the <b>terms and conditions</b> of BestRun:</p><ul><li>Use the data only for the purpose you state in the access request.</li><li>Do not copy the data to systems outside the formation.</li><li>End your agreement when you no longer need the data.</li></ul>';
const SEED_USERS = [
  { id: 'AARCHER', first: 'Alex', last: 'Archer', name: 'Alex Archer', email: 'alex.archer@bestrun.example', roles: ['BD Administrator', 'Catalog Administrator', 'System Owner'], on: '2026-07-01T06:00:00Z', last_on: '2026-12-21T04:30:00Z', active: true },
  { id: 'DCOLE', first: 'Dana', last: 'Cole', name: 'Dana Cole', email: 'dana.cole@bestrun.example', roles: ['BD Viewer', 'Catalog User'], mgr: 'AARCHER', on: '2026-08-11T08:15:00Z', last_on: '2026-12-18T09:12:00Z', active: true },
  { id: 'SITO', first: 'Sam', last: 'Ito', name: 'Sam Ito', email: 'sam.ito@bestrun.example', roles: ['BD Viewer', 'Catalog User'], mgr: 'DCOLE', on: '2026-08-11T08:20:00Z', last_on: '2026-12-15T13:40:00Z', active: true },
  { id: 'RNOVAK', first: 'Robin', last: 'Novak', name: 'Robin Novak', email: 'robin.novak@bestrun.example', roles: ['BD Viewer'], mgr: 'AARCHER', on: '2026-09-02T07:00:00Z', last_on: '', active: false },
];
const accId = () => guid().replace(/-/g, '').toUpperCase();
const newReq = o => ({ id: accId(), on: now(), start: '', end: '', comment: '', links: [], tc: null, status: 'Awaiting Approval', inst: 'Not Installed', through: 'Catalog', act: [], method: '', ...o });
// SAP Help, "System-Created Access Requests and Agreements": installing intelligent content creates approved agreements
const icAgreements = i => pack(i.pkg).dps.map(n => newReq({ dp: n + '@' + i.sys, target: (B.inLoc(i, T_DSP) || {}).id || 'dsp', loc: B.sys(i.sys).type === SFSF ? 'SAP_SF' : 'SAP_S4H', by: 'System', on: i.start, start: i.end || now(), status: 'Current', inst: 'Installed', through: 'Intelligent Content', comment: 'Installed with ' + pack(i.pkg).name, ic: i.id, method: 'Replication',
  act: [{ by: 'System', t: 'approved the access request.', at: i.end || now(), c: '' }, { by: 'System', t: 'created the access request.', at: i.start, c: '' }] }));
(window.AFTER_LOAD = window.AFTER_LOAD || []).push(() => {
  if (!S.users) S.users = JSON.parse(JSON.stringify(SEED_USERS));
  if (!S.gov) S.gov = { domain: { name: 'Default Domain', tech: 'default_domain', desc: 'Default Domain to which all data products are assigned by default' }, autoNew: false, auto: {}, tc: {}, tcDef: { name: 'Default Condition', desc: 'Applies to all data products of BestRun', html: TC_TEXT } };
  if (!S.cat) S.cat = { fav: ['CompanyCode@s4'], recent: [], cart: { target: '', items: [] } };
  if (!S.acc) { const tc = { ...S.gov.tcDef };
    const mk = (dp, target, loc, by, day, o = {}) => { const on = day + 'T08:10:00Z'; const r = newReq({ dp, target, loc, by, on, tc, ...o }); r.act = [{ by, t: 'created the access request.', at: on, c: '' }];
      if (r.status !== 'Awaiting Approval') { r.start = r.status === 'Rejected' ? '' : day + 'T11:54:37Z'; r.act.unshift({ by: by === 'System' ? 'System' : 'AARCHER', t: r.status === 'Rejected' ? 'rejected the access request.' : 'approved the access request.', at: day + 'T11:54:37Z', c: o.why || '' }); }
      if (r.status === 'Ended') r.act.unshift({ by, t: 'ended the access agreement.', at: r.end + 'T09:00:00Z', c: 'The project is finished.' }); return r; };
    S.acc = [
      mk('Customer@s4', 'dsp', 'SALES_ANALYTICS', 'DCOLE', '2026-12-18', { comment: 'We want to add customer data to our sales model.', end: '2027-06-30' }),
      mk('CostCenter@s4', 'dbx', 'bestrun-finance', 'SITO', '2026-12-15', { comment: 'Input for the cost forecast notebook.' }),
      mk('CompanyCode@s4', 'dbx', 'bestrun-ml', 'SITO', '2026-09-01', { status: 'Current', inst: 'Installed', comment: 'Needed for the company code clustering model.' }),
      mk('CashFlow@s4', 'dbx', 'bestrun-ml', 'SITO', '2026-09-01', { status: 'Current', inst: 'Installed', comment: 'Needed for the company code clustering model.' }),
      mk('EntryViewJournalEntry@s4', 'dbx', 'bestrun-ml', 'SITO', '2026-10-22', { status: 'Ended', inst: 'Not Installed', end: '2026-11-30', comment: 'Test of the payment behaviour features.' }),
      mk('CoreWorkforceData@sf', 'snow', 'BESTRUN_ANALYTICS', 'DCOLE', '2026-11-04', { status: 'Rejected', comment: 'Headcount report.', why: 'Contains sensitive personal data. Use the Department data product for this report.' }),
      ...S.inst.filter(i => B.isIC(i)).flatMap(icAgreements),
    ];
    S.notes.unshift({ id: uid('n'), t: 'Access request', d: 'Dana Cole requests access to the data product Customer.', prio: 'Medium', at: '2026-12-18T08:10:00Z', read: false, href: '#/bdc/gov/access?id=' + S.acc[0].id });
  }
  // reminders 30, 7 and 1 day before one of my agreements ends (Settings > Notifications > Expiring Access Agreements)
  if ((S.set || {}).nExp !== false) S.acc.filter(r => r.by === S.me.id && r.status === 'Current' && r.end).forEach(r => { const d = Math.ceil((new Date(r.end) - Date.now()) / 864e5); const k = d < 0 ? 0 : [1, 7, 30].find(x => d <= x); if (k == null || r.told != null && r.told <= k) return; r.told = k; S.notes.unshift({ id: uid('n'), t: k ? 'Access agreement expires soon' : 'Access agreement expired', d: `${dpLabel(r.dp.split('@')[0])} (${r.loc}): ${fmtDay(r.end)}`, prio: 'Medium', at: now(), read: false, href: '#/bdc/access?tab=agr&id=' + r.id }); });
});
