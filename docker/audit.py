import frappe
frappe.init(site="frontend",sites_path=".")
frappe.connect()
frappe.set_user("Administrator")
print("Companies",frappe.get_all("Company",pluck="name"))
print("Zero qty",frappe.db.get_single_value("Selling Settings","allow_zero_qty_in_sales_order"))
print("Items",frappe.get_all("Item",fields=["item_code","disabled","is_sales_item","is_stock_item"]))
for user in ["qa-reader@example.test","qa-api@example.test"]:
    print(user.split("@")[0],{p:frappe.has_permission("Sales Order",p,user=user) for p in ["read","create","write","submit","cancel","delete"]})
for d in frappe.get_all("Sales Order",fields=["po_no","docstatus"],order_by="creation asc"):
    print(d.po_no,d.docstatus)
print("Drafts",frappe.db.count("Sales Invoice",{"docstatus":0}))
print("Invoice", {p:frappe.has_permission("Sales Invoice",p,user="qa-api@example.test") for p in ["create","submit","delete"]})
print("Tolerance",frappe.db.get_single_value("Accounts Settings","over_billing_allowance"),frappe.db.get_single_value("Accounts Settings","role_allowed_to_over_bill"))
