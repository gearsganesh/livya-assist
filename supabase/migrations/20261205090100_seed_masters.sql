-- Master data for LIVYA Assist (centers, partner hospitals, concierge vendors, referral partners)
-- and the first Super Admin. No patient or case data.

insert into public.centers (code, name, city, country, currency, stage, phone, address, active) values
  ('DXB', 'LIVYA Dubai (Master Center)', 'Dubai', 'UAE', 'AED', 1, '+971 50 195 6485', '#1803 Al Moosa Tower 1, Sheikh Zayed Rd, Trade Center First, Dubai', true),
  ('AUH', 'LIVYA Abu Dhabi', 'Abu Dhabi', 'UAE', 'AED', 1, null, null, true),
  ('AAN', 'LIVYA Al Ain', 'Al Ain', 'UAE', 'AED', 1, null, null, true),
  ('MCT', 'LIVYA Muscat', 'Muscat', 'Oman', 'OMR', 2, null, null, true),
  ('SLL', 'LIVYA Salalah', 'Salalah', 'Oman', 'OMR', 2, null, null, true),
  ('BAH', 'LIVYA Manama', 'Manama', 'Bahrain', 'BHD', 2, null, null, true),
  ('RUH', 'LIVYA Riyadh', 'Riyadh', 'Saudi Arabia', 'SAR', 3, null, null, false),
  ('DMM', 'LIVYA Dammam', 'Dammam', 'Saudi Arabia', 'SAR', 3, null, null, false);

insert into public.hospitals (name, city, country, specialties, mou_status, mou_effective_date, exclusivity_region, contact_name, contact_email) values
  ('Dr. Agarwal''s Eye Hospital', 'Chennai', 'India', 'Ophthalmology, Cataract, LASIK, Retina', 'PRELIMINARY', '2026-09-12', 'GCC', 'Partnerships Desk', null),
  ('AIG Hospitals', 'Hyderabad', 'India', 'Gastroenterology, Liver Transplant, Oncology, Cardiology', 'NONE', null, null, null, null),
  ('Ganga Medical Centre & Hospitals', 'Coimbatore', 'India', 'Orthopaedics, Spine, Plastic & Reconstructive Surgery', 'NONE', null, null, null, null),
  ('Sri Ramachandra Hospital (SRMC)', 'Chennai', 'India', 'Multi-specialty, Neurology, Oncology, Transplant', 'NONE', null, null, null, null),
  ('Rela Institute', 'Chennai', 'India', 'Liver Transplant, HPB Surgery, Multi-organ Transplant', 'NONE', null, null, null, null),
  ('Lotus Women & Children''s Hospitals', 'Hyderabad', 'India', 'Obstetrics, Gynaecology, Fertility, Paediatrics', 'NONE', null, null, null, null),
  ('Namar Heart Hospital', 'Chennai', 'India', 'Cardiology, Cardiac Surgery', 'NONE', null, null, null, null),
  ('Expert Dental Care', 'Chennai', 'India', 'Dental Implants, Cosmetic Dentistry, Orthodontics', 'NONE', null, null, null, null);

insert into public.vendors (name, category, city, country, rating) values
  ('Emirates / IndiGo Corporate Desk', 'FLIGHT', 'Dubai', 'UAE', 4.6),
  ('Taj Coromandel', 'HOTEL', 'Chennai', 'India', 4.8),
  ('Radisson Blu Chennai City Centre', 'HOTEL', 'Chennai', 'India', 4.4),
  ('Chennai Airport Meet & Greet Co.', 'AIRPORT_TRANSFER', 'Chennai', 'India', 4.5),
  ('Hyderabad Med Cabs', 'LOCAL_TRANSPORT', 'Hyderabad', 'India', 4.2),
  ('Arabic–Tamil Medical Interpreters', 'TRANSLATOR', 'Chennai', 'India', 4.9),
  ('VisaEase India', 'VISA_ASSIST', 'Dubai', 'UAE', 4.3),
  ('Airtel Tourist SIM Kiosk', 'SIM_CARD', 'Chennai', 'India', 4.0),
  ('LIVYA Cure Hub Chennai (Pharmacy & Wellness)', 'PHARMACY', 'Chennai', 'India', 5.0),
  ('LIVYA Cure Hub Chennai (Health Checks)', 'HEALTH_CHECK', 'Chennai', 'India', 5.0),
  ('LIVYA Cure Hub Chennai (Wellness Lounge)', 'WELLNESS', 'Chennai', 'India', 5.0);

insert into public.referrers (name, type, organization, specialty, city, country, phone, center_id) values
  ('Dr. Huda Al Marzouqi', 'DOCTOR', 'Al Noor Family Clinic', 'Family medicine', 'Dubai', 'UAE', '+971 50 600 1001', (select id from public.centers where code = 'DXB')),
  ('Dr. Ravi Shankar', 'DOCTOR', 'Mediclinic Al Ain', 'Ophthalmology', 'Al Ain', 'UAE', null, (select id from public.centers where code = 'AAN')),
  ('Coach Mariam Saleh', 'HEALTH_COACH', 'Fit & Well Studio', null, 'Abu Dhabi', 'UAE', null, (select id from public.centers where code = 'AUH')),
  ('Gulf MedConnect', 'MEDICAL_TOURISM_COORDINATOR', 'Gulf MedConnect LLC', null, 'Muscat', 'Oman', '+968 9900 1122', (select id from public.centers where code = 'MCT')),
  ('Dr. Nasser Al Kindi', 'DOCTOR', 'Muscat Private Hospital', 'Orthopaedics', 'Muscat', 'Oman', null, (select id from public.centers where code = 'MCT')),
  ('Bahrain Petroleum Staff Welfare', 'CORPORATE', 'BAPCO', null, 'Manama', 'Bahrain', null, (select id from public.centers where code = 'BAH')),
  ('Salalah Wellness Centre', 'CLINIC', null, null, 'Salalah', 'Oman', null, (select id from public.centers where code = 'SLL'));

-- First Super Admin. Signs in with an emailed one-time code; the profile links on first sign-in.
insert into public.profiles (name, email, role, locale)
values ('LIVYA Super Admin', 'gearsganesh@gmail.com', 'SUPER_ADMIN', 'en');
