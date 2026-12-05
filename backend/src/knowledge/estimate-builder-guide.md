# Estimate Builder: Verified Feature Guide

This guide describes behavior verified in the current Estimate Builder UI, API routes, controllers, and database relationships. It is product-help documentation, not a way to view or change a user's records.

## Application roles and navigation

The application has three roles:

- Super Admin: manages app accounts, Company Settings, product masters, product categories, Attach Products and their categories, and the Sales Team. Can view all quotations and employee activity.
- Estimator: can create quotations, browse the machine and Attach Product catalogs, view categories and the Sales Team, and see sales estimates for quotations they created.
- Member: is intended for employee activity workflows such as attendance and work reports. Members are not given the quotation workflow in the app navigation.

Sign in at the Sign In page. After authentication, the Dashboard is the home page. The shared navigation includes the modules allowed for the signed-in role. A hidden menu item is not a permission grant: API access is also role-checked.

## Login and password reset

1. On Sign In, enter the account's Email Address and Password, then choose Sign In to Workspace.
2. If the password is forgotten, choose Forgot Password? and enter the registered email.
3. Enter the 6-digit verification code sent to that email.
4. Enter and confirm a new password. Passwords must be 12–128 characters.
5. After a successful reset, return to Sign In and use the new password.

Codes and reset tokens expire after 10 minutes. A verification code has at most five attempts. If email delivery is unavailable or the code expires, ask the administrator to check the account and email configuration. An inactive account cannot sign in.

## Members, Estimators, roles, and accounts

Only Super Admin can manage accounts from Members. This is separate from the Sales Team directory: Members and Estimators are app login accounts; Sales Team entries are quotation signatories, not login accounts.

In Members:

1. Use the Estimators or Members tab, then choose Add Estimator or Add Member.
2. Enter Full Name, Email Address (used as the login username), and an Initial Password of at least 12 characters. A Member also requires Designation. Phone Number is optional.
3. Choose Active or Inactive under Account Status and submit with Create Estimator or Create Member.
4. Use Edit to change account details/status, Pass to set a new password, Deactivate/Activate to change sign-in availability, or the delete action to permanently delete the account.

The Activity & Excel Reports tab is for Super Admin reporting. It filters by role, employee, date range, and activity type. The Activity action on an employee row opens that person's activity and offers Export to Excel.

Deleting an Estimator preserves their quotations but removes the creator account link. Deleting a Member removes their attendance and activity reports. Deletion is permanent.

## Dashboard

Dashboard shows the signed-in user's quotation totals, catalog product count, total estimate value, recent quotations, and quick links. Use Create Quotation to start a quote, View All to open quotations, Machine Catalog to browse Product List, and Sales Reports to open Sales Estimates. The numbers are summaries, not editable records.

## Product Master: machines

Super Admin creates and edits reusable machine records from the product form (New Machine Form). Product List is the catalog view available to Estimators and Super Admin.

To create a machine:

1. Open the product form and complete Product / Machine Details. Product Name and Price are required. Category, Model Number, Unit, and Description are available. If the selected category has model numbers, Model Number can be selected from that list.
2. Add any known values in Machine Specifications: Effective Width, Effective Length, Full Width, Source Power, and Full Length.
3. Add reusable components under Included Items.
4. Add optional Technical Content Blocks. Block Type can be Text, Heading, Specification, Table, or Image; blocks can be reordered or removed.
5. Optionally link records from Attach Products using the Attach Products section.
6. Save the product using the form's save action. Product List can then be used to find and review it.

Product List supports browsing/searching the catalog. Super Admin can manage products, including editing, duplicating, and deleting. Estimators can browse the catalog but cannot manage master products.

Deleting a machine is blocked while it is used by a quotation. A linked Attach Product must first be detached from main products before deleting that Attach Product master.

## Product categories

Categories are reusable machine groups and can store a description and a list of model numbers. They do not represent a quotation or a customer.

1. Open Categories. Super Admin chooses + Add Category.
2. Enter the required Category Name; Description is optional.
3. Enter each value under Model Numbers and choose + Add Model (Enter also adds a model). Edit or remove a model in the list as needed.
4. Choose Save Category. To change one, choose its edit action, update the fields, and choose Update Category.
5. Use the category list/search to find a category. Delete is available only when no machine products use the category.

Category names must be unique. A repeated model number within a category is rejected. Estimators can view categories but only Super Admin can change them.

## Attach Products and Attach Product Categories

Attach Products are separate reusable accessory/product masters that can be linked to a main machine. They are not main machine records.

1. Super Admin creates an Attach Product from Attach Products Master.
2. Enter Product Name and select the required Attach Product Category. Model Number, Unit, Description, and Price are available; Price is optional for an Attach Product.
3. Save the form. Use Attach Products Master to find, edit, duplicate, or delete an Attach Product.
4. Manage their categories separately from Attach Product Categories. This category module is Super Admin-only.
5. A main machine can link available Attach Products in its Attach Products section. The link reuses the master association; it does not edit the Attach Product master.

An Attach Product Category cannot be deleted while Attach Products use it. Attach Product master deletion is blocked while it is linked to a main product.

## Create and manage quotations

Super Admin and Estimator can create quotations. Open Create Quotation.

1. In Quotation Details, review the generated Quotation Number, set the Quotation Date, and optionally set Valid Until.
2. In Customer Details, enter Customer Name. Company, Phone, Email, GSTIN, and Address are also available.
3. Under Products / Machines, choose + Add Machine. Select Machine Category and model; machine details are populated from the catalog. Review the copied details, quantity, and price, and make any quotation-specific changes.
4. Add more machines with + Add Machine. Remove a machine with Remove when there is more than one.
5. Add any quote-only lines under Additional Items using + Add Item. These are not a separate Additional Item master catalog.
6. Under Additional Details, optionally select a Sales Team entry or enter Salesperson Name and Salesperson Mobile Number. Time of Shipment, Terms of Payment, Amount in Words, Terms & Conditions, and Notes are also available.
7. Review the quote with Preview, then choose Save Quotation. On the create form, Preview and Generate PDF open the browser print flow.

Customer Name, Quotation Date, and at least one valid main product are required by the save flow. If required information is missing or a selected product is no longer available, the save request can fail; correct the form and retry.

To reopen a saved estimate, open Quotations, search by quotation number/client/company, then choose View. Quotation Details shows customer, products, prices, terms, and dates. Use Edit Quotation when permitted and save with Update Quotation. A Super Admin can edit all quotations; an Estimator can edit only their own and only within 12 hours of creation. There is no quotation delete action in the current UI.

Generate PDF is available on Quotation Details. The create-page Preview and Generate PDF buttons use the browser print flow; the saved quotation's Generate PDF uses the quotation PDF endpoint.

## How master data and quotation data relate

Product Master is reusable catalog data. When a quotation is created, the main product's displayed name, model, image, specifications, included items, description, price, technical content, and selected attachment details are copied into quotation-specific fields. The quotation also retains a product ID link.

Changing Product Master later does not automatically rewrite those copied quotation values. To deliberately replace a saved quotation item's customized values, edit the quotation and choose Refresh from Master, then confirm replacement. This can overwrite customized specifications, description, price, customer scope, accessories, and technical content for that item. It does not change Product Master.

Main Categories are assigned to machine masters; they are not client-specific quotation records. Attach Product Categories are assigned to Attach Product masters. Customer information is stored as a shared Customer record and quotations refer to that record. During quotation save, a matching customer is reused by email or phone and the customer record is updated, so updated customer contact details may appear on earlier quotations that reference the same record.

The Sales Team is a separate master directory. A quotation can store the selected salesperson link plus name/mobile snapshots. Deleting a salesperson clears the relation on existing quotations but preserves the saved name and mobile snapshots.

## Sales Team and Sales Estimates

Sales Team is accessible to Estimators and Super Admin. Both can view and search the directory by name or mobile. Only Super Admin can add, edit, or delete an entry.

1. To add a person, Super Admin enters Salesperson Name and Mobile Number, then chooses Add salesperson.
2. To edit, choose Edit, change the name or mobile, then choose Save changes. Cancel exits edit mode.
3. To delete, choose Delete and confirm. Existing quotations keep their saved salesperson details, but are no longer linked to that directory entry.

Sales Estimates shows estimate totals grouped by salesperson. Super Admin can see all estimates; an Estimator sees estimates they created. Open a salesperson card with View Estimates, then filter by all dates, month, year, specific date, or custom date range. Search by buyer, company, or quotation number. Choose Export to Excel to export the matching estimates. View, Edit, and PDF actions are also listed for each estimate; edit permission is still enforced by the quotation workflow.

## Company Settings

Only Super Admin can open Settings. Company Settings has Dashboard Details, Estimate Details, and User Accounts.

- Dashboard Details: Dashboard Branding has Upload Logo; Dashboard Company Details has Company Name, Phone Number, Email, Website, and Company Address.
- Estimate Details: Estimate Branding has Upload Logo; Estimate Company Details has Company Name, Phone Number, Email, Website, GSTIN, CIN, and Estimate Company Address. These values are used in estimate PDFs.
- Choose Save Changes to save the selected Dashboard or Estimate details. The two sets are saved separately.
- User Accounts has Create Estimator Account. Enter Full name, Email address, and an initial password of 12–128 characters, then choose Create Estimator. The role is fixed to Estimator in this form. Full account management remains in Members.

## Attendance

Authenticated employees can use Attendance & Punch In/Out for their own records. Super Admin can view and manage all employees' attendance.

1. On Attendance & Punch In/Out, optionally enter Location / Site and Punch Notes.
2. Optionally attach one image (up to 10 MB).
3. Choose Clock In Now. A second active clock-in is rejected.
4. While clocked in, optionally enter clock-out location/notes and photo, then choose Clock Out Now. The app calculates working hours from the punch times.
5. Review Your Attendance History, including date, punch times, hours, location/notes, photo proofs, and status.

Clocking out requires an active clock-in for that day. Super Admin can correct or delete records from the admin activity tools.

## Daily Work Reports

Authenticated employees can submit and view their own daily work reports. Super Admin can view and manage all reports.

1. Choose Submit Today's Report.
2. Enter the required Report Date and Tasks & Activities Completed Today. Hours Worked, Plan For Next Working Day, and Blockers / Challenges Faced are optional.
3. Optionally attach multiple photos/documents (JPG, PNG, PDF, Word, or Excel; up to 10 MB each).
4. Choose Submit Report. The report appears in Your Work Report History.
5. Choose Edit within 12 hours of submission to update the report or manage its attachments, then choose Update Report. After 12 hours it is read-only for the employee; ask Super Admin about corrections.

## Customer Visit Reports

Authenticated employees can record and view their own customer visits. Super Admin can view and manage all visit reports.

1. Choose the action to record a customer visit.
2. Enter required Customer / Client Name, Visit Date, Reason for Visit, and Conversation & Discussion Summary.
3. Company / Enterprise Name, Contact Person, Contact Designation, Phone Number, Email Address, Location / City / Industrial Area, Product / Machine of Interest, Visit Time, Visit Outcome, and Next Follow-Up Date are available.
4. Optionally attach multiple photos/documents (JPG, PNG, PDF, Word, or Excel; up to 10 MB each).
5. Choose Save Customer Visit Report. Use Edit within 12 hours and Update Visit Report to correct it; after 12 hours it is read-only for the employee.

## Super Admin activity reports and Excel

In Members, open Activity & Excel Reports. Filter by role, employee, From Date, To Date, and View Section (All Activities, Attendance Records, Daily Work Reports, or Customer Visit Reports). Choose Refresh to reload using current filters or Export to Excel to create a workbook for the selected activity type. The Activity action on an employee row also shows that person's reports and offers an individual Excel export.

## Boundaries and not-confirmed features

- Mimi is a read-only guide. It cannot inspect account/customer records or perform app actions.
- No customer-management screen, quotation send/email action, quotation delete action, or standalone Additional Item master UI was found. Additional Items are entered on each quotation.
- Product/category validation prevents some deletes while related records exist. If a delete is blocked, first remove or reassign the linked product/attachment where the UI permits it.
- If an exact workflow is not covered here, ask the user one short clarifying question or say that the current guide cannot verify it. Do not invent a button or promise an action.
