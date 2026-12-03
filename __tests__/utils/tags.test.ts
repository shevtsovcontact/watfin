import { extractTags, hasTag } from "../../src/utils/tags";

describe("extractTags", () => {
  it("возвращает пустой массив для пустой/отсутствующей заметки", () => {
    expect(extractTags(null)).toEqual([]);
    expect(extractTags(undefined)).toEqual([]);
    expect(extractTags("")).toEqual([]);
  });

  it("извлекает несколько тегов", () => {
    expect(extractTags("обед #работа #еда")).toEqual(["работа", "еда"]);
  });

  it("не дублирует теги, сохраняя первый вариант регистра", () => {
    expect(extractTags("#Работа #работа #РАБОТА")).toEqual(["Работа"]);
  });

  it("поддерживает кириллицу и цифры", () => {
    expect(extractTags("#проект1 #кофе")).toEqual(["проект1", "кофе"]);
  });

  it("не ловит '#' без буквы после", () => {
    expect(extractTags("# #! #")).toEqual([]);
  });
});

describe("hasTag", () => {
  it("true при совпадении без учёта регистра", () => {
    expect(hasTag("обед #Работа", "работа")).toBe(true);
    expect(hasTag("обед #работа", "РАБОТА")).toBe(true);
  });

  it("false при несовпадении", () => {
    expect(hasTag("обед #еда", "работа")).toBe(false);
  });

  it("false для пустой заметки", () => {
    expect(hasTag(null, "работа")).toBe(false);
  });

  it("не путает #работа и #работа1", () => {
    expect(hasTag("#работа1", "работа")).toBe(false);
  });
});
