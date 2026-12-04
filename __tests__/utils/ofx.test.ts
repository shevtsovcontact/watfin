import { parseOfx, parseOfxDate } from "../../src/utils/ofx";

const SGML = `OFXHEADER:100
DATA:OFXSGML

<OFX>
<STMTTRN>
<TRNTYPE>DEBIT
<DTPOSTED>20261204120000[-3:BEL]
<TRNAMT>-25.50
<FITID>1
<NAME>COFFEE SHOP
<MEMO>утренний кофе
</STMTTRN>
<STMTTRN>
<TRNTYPE>CREDIT
<DTPOSTED>20261205
<TRNAMT>1500.00
<FITID>2
</STMTTRN>
</OFX>`;

const XML = `<?xml version="1.0"?>
<OFX><STMTTRN>
<TRNTYPE>DEBIT</TRNTYPE>
<DTPOSTED>20261206</DTPOSTED>
<TRNAMT>-7.00</TRNAMT>
<NAME>SHOP</NAME>
</STMTTRN></OFX>`;

describe("parseOfx", () => {
  it("парсит SGML с датой и таймзоной", () => {
    const txs = parseOfx(SGML);
    expect(txs).toHaveLength(2);
    expect(txs[0].date).toBe("2026-12-04");
    expect(txs[0].amount).toBeCloseTo(-25.5);
    expect(txs[0].memo).toBe("утренний кофе");
    expect(txs[1].trntype).toBe("CREDIT");
  });

  it("парсит XML-вариант", () => {
    const txs = parseOfx(XML);
    expect(txs).toHaveLength(1);
    expect(txs[0].date).toBe("2026-12-06");
  });

  it("parseOfxDate режет таймзонный хвост", () => {
    expect(parseOfxDate("20260131")).toBe("2026-01-31");
    expect(parseOfxDate("20260131235959")).toBe("2026-01-31");
    expect(parseOfxDate("мусор")).toBeNull();
  });
});
