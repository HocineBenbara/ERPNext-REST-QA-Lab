import frappe, json, secrets
frappe.init(site="frontend",sites_path=".")
frappe.connect()
frappe.set_user("Administrator")
assert frappe.get_all("Company",pluck="name")==["QA Lab"]
def create(dt,**fields):
    return frappe.get_doc(dict(doctype=dt,**fields)).insert()
customer=create("Customer",customer_name="QA Demo",customer_type="Company",customer_group="Commercial",territory="Canada")
for code in ["QA-SERVICE","QA-SUPPORT"]:
    create("Item",item_code=code,item_name=code,item_group="Services",stock_uom="Nos",is_stock_item=0,is_sales_item=1,disabled=0)
role="QA Order Reader"
create("Role",role_name=role,desk_access=1)
from frappe.permissions import add_permission
add_permission("Sales Order",role,0,"read")
out=dict(BASE_URL="http://127.0.0.1:18086",ALLOW_WRITES="false",ALLOW_POSTING="false",COMPANY="QA Lab",CUSTOMER=customer.name,ITEM_CODE="QA-SERVICE",CURRENCY="CAD",SELLING_PRICE_LIST="Standard Selling",RATE=100)
for prefix,roles in [("API",["Sales Manager","Accounts User"]),("READER",[role])]:
    email="qa-"+prefix.lower()+"@example.test"
    key=secrets.token_hex(7)
    secret=secrets.token_hex(12)
    u=create("User",email=email,first_name="QA "+prefix,send_welcome_email=0,roles=[dict(role=r) for r in roles],api_key=key,api_secret=secret)
    out[prefix+"_KEY"]=key
    out[prefix+"_SECRET"]=secret
    out["EXPECTED_USER" if prefix=="API" else "READER_USER"]=email
frappe.clear_cache()
frappe.db.commit()
print("ENVJSON"+json.dumps(out))


