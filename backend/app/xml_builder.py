from xml.sax.saxutils import escape


def safe_xml_text(val, fallback: str = "") -> str:
    if val is None:
        return escape(fallback)
    return escape(str(val).strip())


from datetime import date
from xml.sax.saxutils import escape
from .schemas import VoucherItem


def build_tally_voucher_xml(voucher: VoucherItem, company_name: str) -> str:
    vch_date = date.today().strftime("%Y%m%d")
    tally_vch_type = (
        "Stock Journal" if voucher.voucher_type == "STOCK_JOURNAL" else "Sales"
    )
    party = escape(voucher.counterparty_name)
    comp = escape(company_name)
    deal = escape(voucher.deal_id)
    total_amt = round(voucher.net_amount + voucher.gst_amount, 2)

    return f"""<ENVELOPE>
  <HEADER>
    <TALLYREQUEST>Import Data</TALLYREQUEST>
  </HEADER>
  <BODY>
    <IMPORTDATA>
      <REQUESTDESC>
        <REPORTNAME>Vouchers</REPORTNAME>
        <STATICVARIABLES>
          <SVCURRENTCOMPANY>{comp}</SVCURRENTCOMPANY>
        </STATICVARIABLES>
      </REQUESTDESC>
      <REQUESTDATA>
        <TALLYMESSAGE xmlns:UDF="TallyUDF">
          <VOUCHER VCHTYPE="{tally_vch_type}" ACTION="Create">
            <DATE>{vch_date}</DATE>
            <VOUCHERTYPENAME>{tally_vch_type}</VOUCHERTYPENAME>
            <VOUCHERNUMBER>{deal}</VOUCHERNUMBER>
            <PARTYLEDGERNAME>{party}</PARTYLEDGERNAME>
            <NARRATION>Auto-generated via Dead-Stock Barter &amp; Liquidation Engine ({deal})</NARRATION>
            <ALLLEDGERENTRIES.LIST>
              <LEDGERNAME>{party}</LEDGERNAME>
              <ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE>
              <AMOUNT>-{total_amt:.2f}</AMOUNT>
            </ALLLEDGERENTRIES.LIST>
            <ALLLEDGERENTRIES.LIST>
              <LEDGERNAME>Dead-Stock Liquidation / Barter A/c</LEDGERNAME>
              <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
              <AMOUNT>{voucher.net_amount:.2f}</AMOUNT>
            </ALLLEDGERENTRIES.LIST>
            <ALLLEDGERENTRIES.LIST>
              <LEDGERNAME>Output GST</LEDGERNAME>
              <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
              <AMOUNT>{voucher.gst_amount:.2f}</AMOUNT>
            </ALLLEDGERENTRIES.LIST>
          </VOUCHER>
        </TALLYMESSAGE>
      </REQUESTDATA>
    </IMPORTDATA>
  </BODY>
</ENVELOPE>
"""
