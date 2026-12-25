import frappe,inspect
frappe.init(site="frontend",sites_path=".")
frappe.connect()
frappe.set_user("Administrator")
from frappe.permissions import add_permission
print(inspect.signature(add_permission))
for dt in ["Company","Customer Group","Territory","Item Group","Price List","Fiscal Year"]:
    print(dt,frappe.get_all(dt,pluck="name",limit=6))
print("setup",frappe.db.get_single_value("System Settings","setup_complete"))
