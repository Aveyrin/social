import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { editableSchema, newQuestionKey, questionKey, updateChoices } from "../src/schema/editor";
import { DEFAULT_SCHEMA, validatePublicationSchema } from "../src/schema/publication";

describe("guided schema editor", () => {
  it("accepts structurally editable drafts while leaving validation to the schema validator", () => {
    const draft = { ...DEFAULT_SCHEMA, genome: [{ key: "", type: "single", options: [""] }] };
    assert.ok(editableSchema(draft));
    assert.throws(() => validatePublicationSchema(draft), /Invalid or duplicate category key/);
    assert.equal(editableSchema({ ...draft, genome: "not an array" }), null);
    assert.equal(editableSchema({ ...draft, genome: [{ key: "test", type: "other", options: [] }] }), null);
    assert.equal(editableSchema(null), null);
  });

  it("turns spaces into readable keys and avoids clashes with new questions", () => {
    assert.equal(questionKey("  favorite activities  "), "favorite_activities");
    const categories = [
      { key: "newQuestion", type: "single" as const, options: ["Yes"] },
      { key: "newQuestion2", type: "single" as const, options: ["Yes"] },
    ];
    assert.equal(newQuestionKey(categories), "newQuestion3");
  });

  it("keeps emoji choices with unchanged answers when answers are reordered or removed", () => {
    const category = { key: "hobby", type: "single" as const, options: ["Art", "Music"], emojis: ["1F3A8", "1F3B5"] };
    assert.deepEqual(updateChoices(category, ["Music", "Art", "New"]), {
      options: ["Music", "Art", "New"], emojis: ["1F3B5", "1F3A8", ""],
    });
    assert.deepEqual(updateChoices(category, ["Art renamed"]), { options: ["Art renamed"], emojis: [""] });
    assert.equal(editableSchema({ ...DEFAULT_SCHEMA, genome: [{ ...category, emojis: "not an array" }] }), null);
  });
});
