const INLINE_RULES = {
  "*": [
    { pattern: /\*\*([^*\n]+)\*\*$/, marker: "**", format: "bold" },
    { pattern: /\*([^*\n]+)\*$/, marker: "*", format: "italic" },
  ],
  "~": [{ pattern: /~~([^~\n]+)~~$/, marker: "~~", format: "strike" }],
  ")": [
    {
      pattern: /\[([^\]\n]+)\]\((https?:\/\/[^\s()]+|mailto:[^\s()]+)\)$/i,
      marker: "[",
      format: "link",
    },
  ],
};

function isEscaped(text, index) {
  let slashCount = 0;
  for (let position = index - 1; position >= 0 && text[position] === "\\"; position--) {
    slashCount += 1;
  }
  return slashCount % 2 === 1;
}

function findInlineMatch(text, key) {
  if (isEscaped(text, text.length - 1)) return null;

  for (const rule of INLINE_RULES[key]) {
    const match = rule.pattern.exec(text);
    if (!match || isEscaped(text, match.index)) continue;
    if (rule.marker === "*" && text[match.index - 1] === "*") continue;
    if (rule.marker === "~~" && text[match.index - 1] === "~") continue;
    if (!match[1].trim() || /^\s|\s$/.test(match[1])) continue;

    if (rule.format === "link") {
      try {
        const url = new URL(match[2]);
        if (!["http:", "https:", "mailto:"].includes(url.protocol)) continue;
      } catch {
        continue;
      }
    }

    return { match, rule };
  }
  return null;
}

function getLinePrefix(quill, range, context) {
  return quill.getText(range.index - context.offset, context.offset);
}

function canConvert(context) {
  return !context.event.isComposing && !context.format["code-block"];
}

function convertInline(quill, Delta, range, context, key) {
  if (!canConvert(context)) return true;

  const prefix = context.prefix;
  const fullText = prefix + key;
  const result = findInlineMatch(fullText, key);
  if (!result) return true;

  const { match, rule } = result;
  const start = range.index - prefix.length + match.index;
  const openingLength = rule.marker.length;
  const content = match[1];
  const closingLength = match[0].length - openingLength - content.length;
  const formatValue = rule.format === "link" ? match[2] : true;

  quill.history.cutoff();
  quill.insertText(range.index, key, "user");
  quill.history.cutoff();
  quill.updateContents(
    new Delta()
      .retain(start)
      .delete(openingLength)
      .retain(content.length, { [rule.format]: formatValue })
      .delete(closingLength),
    "user",
  );
  quill.setSelection(start + content.length, 0, "silent");
  quill.history.cutoff();
  return false;
}

function convertLine(quill, Delta, range, context, key) {
  if (!canConvert(context) || context.format.list || context.format.blockquote) {
    return true;
  }

  const prefix = getLinePrefix(quill, range, context);
  let format;
  if (key === " " && /^#{1,3}$/.test(prefix)) {
    format = { header: prefix.length };
  } else if (key === " " && prefix === ">") {
    format = { blockquote: true };
  } else if (key === "Enter" && prefix === "```" && !context.suffix) {
    format = { "code-block": true };
  } else {
    return true;
  }

  const start = range.index - context.offset;
  const remainingLength = context.line.length() - context.offset - 1;
  const typedText = key === "Enter" ? "\n" : key;

  quill.history.cutoff();
  quill.insertText(range.index, typedText, "user");
  quill.history.cutoff();
  quill.updateContents(
    new Delta()
      .retain(start)
      .delete(prefix.length + typedText.length)
      .retain(remainingLength)
      .retain(1, format),
    "user",
  );
  quill.setSelection(start, 0, "silent");
  quill.history.cutoff();
  return false;
}

export function createMarkdownBindings(Delta, isEnabled, listAutofill) {
  const inlineBindings = ["*", "~", ")"].map((key) => ({
    key,
    shiftKey: null,
    collapsed: true,
    handler(range, context) {
      if (!isEnabled()) return true;
      return convertInline(this.quill, Delta, range, context, key);
    },
  }));

  const lineBindings = [" ", "Enter"].map((key) => ({
    key,
    collapsed: true,
    handler(range, context) {
      if (!isEnabled()) return true;
      return convertLine(this.quill, Delta, range, context, key);
    },
  }));

  const bindings = Object.fromEntries(
    [...inlineBindings, ...lineBindings].map((binding, index) => [
      `markdown-${index}`,
      binding,
    ]),
  );

  bindings["list autofill"] = {
    ...listAutofill,
    handler(range, context) {
      if (!isEnabled()) return true;
      return listAutofill.handler.call(this, range, context);
    },
  };

  return bindings;
}
