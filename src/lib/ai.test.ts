import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AiError, extractQuestionsFromPdf, generateQuestions, normalizeDrafts, setAiClientForTests, translateTexts } from "./ai";

type Req = { model: string; messages: { content: { type: string; source?: { media_type: string } }[] }[]; fallbacks?: string; output_config?: { format?: unknown } };

/** A fake Anthropic client: records the request and answers with the given JSON text. */
function fake(answer: unknown, stop = "end_turn") {
  const calls: Req[] = [];
  const client = {
    beta: {
      messages: {
        stream: (req: Req) => {
          calls.push(req);
          return { finalMessage: async () => ({ stop_reason: stop, content: [{ type: "text", text: typeof answer === "string" ? answer : JSON.stringify(answer) }] }) };
        },
      },
    },
  };
  setAiClientForTests(client as never);
  return calls;
}

const q = (over: Record<string, unknown> = {}) => ({
  section: "MATH", type: "MCQ", passage: "", stem: "If \\(2x = 10\\), what is \\(x\\)?", options: ["A) 2", "B) 5", "C) 10", "D) 20"],
  answer: "B", explanation: "Divide by 2.", difficulty: "EASY", topic: "Linear equations", ...over,
});

beforeEach(() => vi.stubEnv("ANTHROPIC_API_KEY", "test-key"));
afterEach(() => { setAiClientForTests(null); vi.unstubAllEnvs(); });

describe("generateQuestions", () => {
  it("asks the configured model with a JSON schema and cleans the answer", async () => {
    vi.stubEnv("AI_MODEL", "claude-opus-5-5");
    const calls = fake({ questions: [q(), q({ type: "NUM", options: [], answer: "3/4", stem: "Value?" })] });
    const out = await generateQuestions({ topic: "Linear equations", section: "MATH", difficulty: "EASY", count: 2 });
    expect(calls[0].model).toBe("claude-opus-5-5");
    expect(calls[0].fallbacks).toBe("default");
    expect(calls[0].output_config?.format).toBeTruthy();
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ options: ["2", "5", "10", "20"], answer: "1", difficulty: "EASY" });
    expect(out[1]).toMatchObject({ type: "NUM", answer: "3/4", options: [] });
  });

  it("reports refusals and broken answers as AiError", async () => {
    fake({ questions: [] }, "refusal");
    await expect(generateQuestions({ topic: "x", section: "RW", difficulty: "HARD", count: 1 })).rejects.toBeInstanceOf(AiError);
    fake("not json");
    await expect(generateQuestions({ topic: "x", section: "RW", difficulty: "HARD", count: 1 })).rejects.toThrow(/JSON/);
  });

  it("does not run without a key", async () => {
    setAiClientForTests(null);
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    await expect(generateQuestions({ topic: "x", section: "RW", difficulty: "HARD", count: 1 })).rejects.toThrow(/not configured/);
  });
});

describe("extractQuestionsFromPdf", () => {
  it("sends the PDF as a document block", async () => {
    const calls = fake({ questions: [q({ section: "RW", stem: "Which choice completes the text?", passage: "Text." })] });
    const out = await extractQuestionsFromPdf(Buffer.from("%PDF-1.4"), { section: "RW" });
    expect(calls[0].messages[0].content[0]).toMatchObject({ type: "document", source: { media_type: "application/pdf" } });
    expect(out[0]).toMatchObject({ section: "RW", type: "MCQ", answer: "1" });
  });
});

describe("translateTexts", () => {
  it("fills the other two languages and keeps empty fields empty", async () => {
    fake({ items: [{ key: "name", en: "SAT course", ru: "Курс SAT" }] });
    const out = await translateTexts({ name: "SAT kursi", desc: "" }, "uz");
    expect(out.name).toEqual({ uz: "SAT kursi", en: "SAT course", ru: "Курс SAT" });
    expect(out.desc).toEqual({ uz: "", en: "", ru: "" });
  });
});

describe("normalizeDrafts", () => {
  it("drops questions that cannot be used", () => {
    expect(normalizeDrafts([q({ options: ["1", "2"] }) as never, q({ answer: "E" }) as never, q({ stem: " " }) as never])).toHaveLength(0);
  });
});
