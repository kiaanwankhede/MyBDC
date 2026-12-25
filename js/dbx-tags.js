/* Tags with a fixed meaning in SAP Databricks ("system tags"): classes of sensitive data that data classification finds, SAP's tags for personal data
   and the certification status. RAW has one line per class: name | label | laws and standards it counts for (bits in the order of FW, hexadecimal) | region.
   The page and the Python worker both load this file. */
'use strict';
const DXT_SRC = function () {
  const FW = ['PII', 'PCI DSS', 'GDPR', 'HIPAA', 'GLBA', 'FCRA', 'India DPDPA', 'Canada PIPEDA', 'Mexico LFPDPPP', 'Swiss FADP', 'Israel PPL', 'UAE PDPL'];
  const RAW = `ae_emirates_id|UAE Emirates ID|801|United Arab Emirates
age|Age|fcc|
au_medicare|Australian Medicare card number|1|Australia
au_tfn|Australian Tax File Number|1|Australia
bank_number|Bank account number|1dd|
biometric_data|Biometric data|8c|
br_cnpj|Brazilian corporate taxpayer ID|0|Brazil
br_cns|Brazilian national health card number|1|Brazil
br_cpf|Brazilian individual taxpayer ID|1|Brazil
br_pis|Brazilian PIS/PASEP/NIS number|1|Brazil
br_rg|Brazilian national ID|1|Brazil
br_titulo_eleitor|Brazilian voter registration number|1|Brazil
ca_health_number|Canadian provincial health card number|81|Canada
ca_pr_card|Canadian Permanent Resident Card number|81|Canada
ca_social_insurance_number|Canadian Social Insurance Number|81|Canada
card_expiration_date|Card expiration date|2|
card_pin|Card PIN|2|
card_security_code|Card security code|2|
card_track_data|Card track data|1e|
ch_ahv|Swiss social security number|201|Switzerland
cn_resident_id|Chinese Resident Identity Card number|1|China
compensation|Compensation|20|
credit_card|Credit card number|bf|
credit_score|Credit score|30|
criminal_background|Criminal background|24|
date_of_birth|Date of birth|ffd|
de_id_card|German ID card number|5|Germany
de_svnr|German social insurance number|5|Germany
de_tax_id|German tax ID|5|Germany
disability_data|Disability data|fc4|
dk_cpr|Danish personal identification number|5|Denmark
driver_license|Driver license|fdd|
email_address|Email address|fdd|
employment_status|Employment status|20|
es_business_tax_id|Spanish business tax ID|0|Spain
es_dni|Spanish national identity number|5|Spain
es_nie|Spanish foreigner identity number|5|Spain
ethnicity|Ethnicity|84|
fr_id_card|French national ID card number|5|France
fr_nir|French social security number|5|France
fr_tax_id|French tax identification number|5|France
gender|Gender|fc4|
genetic_data|Genetic data|84|
geo_coordinates|Geographic coordinates|ffd|
health_data|Health data|84|
health_plan_beneficiary_number|Health plan beneficiary number|c|
hk_id_card|Hong Kong Identity Card number|1|Hong Kong
iban_code|International Bank Account Number|1c|
il_teudat_zehut|Israeli national ID number|401|Israel
imei|International Mobile Equipment Identity|c|
in_aadhaar|Indian Aadhaar number|41|India
in_esic|Indian Employee State Insurance number|41|India
in_pan|Indian Permanent Account Number|41|India
in_uan|Indian Universal Account Number|41|India
in_voter_id|Indian Voter ID|41|India
ip_address|IP address|fcc|
it_codice_fiscale|Italian fiscal code|5|Italy
it_id_card|Italian ID card number|5|Italy
it_partita_iva|Italian VAT number|0|Italy
jp_my_number|Japanese Individual Number|1|Japan
jp_pension_number|Japanese Basic Pension Number|1|Japan
kr_brn|Korean Business Registration Number|0|South Korea
kr_frn|Korean foreigner registration number|1|South Korea
kr_health_insurance_number|Korean National Health Insurance card number|1|South Korea
kr_rrn|Korean resident registration number|1|South Korea
license_plate|License plate|c|
location|Location|ffd|
mac_address|MAC address|c|
marital_status|Marital status|4|
medical_date|Medical date|8|
medical_device_id|Medical device identifier|8|
medical_license|Medical license|8|
medical_record_number|Medical record number|c|
mx_curp|Mexican CURP|101|Mexico
mx_nss|Mexican Social Security Number|101|Mexico
mx_rfc|Mexican RFC taxpayer ID|101|Mexico
mx_voter_id|Mexican voter ID|101|Mexico
name|Name|ffd|
nl_bsn|Dutch citizen service number|5|Netherlands
no_d_number|Norwegian D-number|5|Norway
no_fodselsnummer|Norwegian national identity number|5|Norway
nz_business_number|New Zealand Business Number (NZBN)|0|New Zealand
nz_ird|New Zealand Inland Revenue Department number|1|New Zealand
nz_nhi|New Zealand National Health Index number|1|New Zealand
passport|Passport|fdd|
phone_number|Phone number|ffd|
political_opinion|Political opinion|84|
religious_belief|Religious belief|84|
residency_status|Residency status|fc4|
se_personnummer|Swedish personal identity number|5|Sweden
secret|Software security secret|0|
sexual_data|Sexual data|84|
sexual_orientation|Sexual orientation|84|
sg_fin|Singapore Foreign Identification Number|1|Singapore
sg_nric|Singapore National Registration Identity Card number|1|Singapore
sg_work_permit_number|Singapore Work Permit number|1|Singapore
street_address|Street address|ffd|
swift_code|SWIFT code|0|
trade_union_membership|Trade union membership|84|
uk_nhs|UK NHS number|5|United Kingdom
uk_nino|UK National Insurance Number|5|United Kingdom
uk_sort_code|UK bank sort code|0|United Kingdom
uk_utr|UK Unique Taxpayer Reference|5|United Kingdom
url|URL|8|
us_bank_number|US bank account number|18|United States
us_driver_license|US driver license|1d|United States
us_itin|US Individual Taxpayer Identification Number|3d|United States
us_passport|US passport|1d|United States
us_ssn|US Social Security Number|3d|United States
vin|Vehicle Identification Number|c|
za_id_number|South African national identity number|1|South Africa
za_tax_id|South African tax reference number|1|South Africa`;
  const SAP = 'sap.PersonalData.';
  const SYS = {
    'system.certification_status': { d: 'Shows whether an object is ready for use or out of date', vals: ['certified', 'deprecated'] },
    'system.general_domain': { d: 'Puts an object into the domain "General" of the Discover page', vals: [] },
    'system.data_classification_scan_strategy': { d: 'Leaves tables and columns out of data classification', vals: ['skip'] },
    [SAP + 'entitySemantics']: { d: 'What the entity describes: a person, details about a person or something else', vals: ['DATA_SUBJECT', 'DATA_SUBJECT_DETAILS', 'OTHER'], sap: true },
    [SAP + 'fieldSemantics']: { d: 'The role of the field in the handling of personal data', vals: ['DATA_SUBJECT_ID', 'DATA_SUBJECT_ID_TYPE', 'CONSENT_ID', 'PURPOSE_ID', 'CONTRACT_RELATED_ID', 'LEGAL_ENTITY_ID', 'DATA_CONTROLLER_ID', 'USER_ID', 'END_OF_BUSINESS_DATE', 'BLOCKING_DATE', 'END_OF_RETENTION_DATE'], sap: true },
    [SAP + 'isPotentiallyPersonal']: { d: 'The field can hold personal data', vals: ['true'], sap: true },
    [SAP + 'isPotentiallySensitive']: { d: 'The field can hold sensitive personal data', vals: ['true'], sap: true },
  };
  RAW.split('\n').forEach(x => { const [n, d, b, reg] = x.split('|'); const m = parseInt(b, 16); SYS['class.' + n] = { d, vals: [], cls: true, fw: FW.filter((_, i) => (m >> i) & 1), reg }; });
  return { FW, SYS };
};
const DXT = DXT_SRC();
