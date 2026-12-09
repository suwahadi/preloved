import { describe, expect, test } from "bun:test";
import { csvCell, csvLine } from "../../src/lib/csv";

describe("csv", () => {
  test("neutralizes formula prefixes", () => {
    expect(csvCell("=SUM(A1)")).toBe("'=SUM(A1)");
    expect(csvCell("+62812")).toBe("'+62812");
    expect(csvCell("-1")).toBe("'-1");
    expect(csvCell("@cmd")).toBe("'@cmd");
    expect(csvCell("\tx")).toBe("'\tx");
  });

  test("keeps numbers and quotes special characters", () => {
    expect(csvCell(-1500)).toBe("-1500");
    expect(csvCell(null)).toBe("");
    expect(csvCell('Kaos "vintage", L')).toBe('"Kaos ""vintage"", L"');
    expect(csvCell("baris\nbaru")).toBe('"baris\nbaru"');
  });

  test("joins a line with CRLF", () => {
    expect(csvLine(["a", 1, null, "=x"])).toBe("a,1,,'=x\r\n");
  });
});
