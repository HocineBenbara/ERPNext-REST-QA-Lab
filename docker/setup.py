import frappe, secrets
from datetime import date
year = date.today().year
frappe.init(site="frontend",sites_path=".")
frappe.connect()
frappe.set_user("Administrator")
assert not frappe.db.count("Company") and not frappe.db.count("Sales Order")
from frappe.desk.page.setup_wizard.setup_wizard import setup_complete
args=dict(language="English",country="Canada",timezone="America/Toronto",currency="CAD",company_name="QA Lab",company_abbr="QAL",chart_of_accounts="Standard",fy_start_date=f"{year}-01-01",fy_end_date=f"{year}-12-31",full_name="QA Admin",email="admin@example.test",password=secrets.token_urlsafe(24),domain="Services",enable_telemetry=0)
print(setup_complete(args))
frappe.db.commit()

