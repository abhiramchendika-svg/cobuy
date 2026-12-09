-- 0005_seed_lender_policies.sql
-- The two lender examples named in the brief, quoted from each lender's own public page.
-- These are general published statements, not confirmations for any group. They apply
-- to the named lender and product only, and must be re-checked; admins can retire them.
--   HDFC Bank: page content as retrieved 8 Dec 2026.
--   Bank of Baroda: page content as retrieved 9 Dec 2026.
INSERT INTO lender_policies (lender_name, product, market_id, topic, rule_text, source_title, source_url, verified_on, scope)
VALUES
  ('HDFC Bank', 'Home loans (general FAQ)', NULL, 'co_owners',
   'All co-owners of the property need to be co-applicants to the house loan. Generally, co-applicants are close family members.',
   'HDFC Bank Home Loan FAQs: "Who can be a co-applicant to my housing loan?"',
   'https://homeloans.hdfc.bank.in/checklist/faqs', DATE '2026-12-08', 'published'),
  ('HDFC Bank', 'Home loans (general FAQ)', NULL, 'co_applicants',
   'It is not mandatory to have a co applicant in your home loan.',
   'HDFC Bank Home Loan FAQs: "Is it mandatory to have a co-applicant when you apply for a Home Loan?"',
   'https://homeloans.hdfc.bank.in/checklist/faqs', DATE '2026-12-08', 'published'),
  ('HDFC Bank', 'Home loans (general FAQ)', NULL, 'joint_income',
   'Yes, we can offer a joint income loan by adding income earned by the Co-applicant in Indian Rupees. However the Co-applicant has to be your immediate family member - Spouse, Parents or Children.',
   'HDFC Bank Home Loan FAQs: joint income loan',
   'https://homeloans.hdfc.bank.in/checklist/faqs', DATE '2026-12-08', 'published'),
  ('Bank of Baroda', 'Home loan scheme for EWS, LIG and MIG individuals in urban areas', NULL, 'co_owners',
   'The proposed owners of the residential accommodation as per the agreement for sale in respect of which financial assistance is sought, must be co-applicants. Usually joint applications are from husband-wife, father-son, mother-son, etc.',
   'Bank of Baroda: Home Loan Scheme for EWS, LIG, MIG Individuals - Urban Areas, FAQ "Who can be co-applicant?"',
   'https://bankofbaroda.bank.in/home-loans-for-ews-lig-mig-urban-areas', DATE '2026-12-09', 'published');
