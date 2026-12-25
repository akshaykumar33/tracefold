const TOKEN =
  /(#.*$)|(f?"[^"]*")|\b(def|if|else|elif|not|in|try|with|as|except|pass|return|raise|import)\b|\b(None|True|False|\d+)\b/g;
const colors = ['text-code-comment', 'text-code-string', 'text-code-keyword', 'text-code-number'];

/** Colours the Python in our own samples. Submitted code is shown by Monaco. */
export function CodeLine({ text }: { text: string }) {
  const parts = [];
  let end = 0;
  for (const match of text.matchAll(TOKEN)) {
    const kind = match.slice(1).findIndex((group) => group !== undefined);
    parts.push(
      text.slice(end, match.index),
      <span key={match.index} className={colors[kind]}>
        {match[0]}
      </span>,
    );
    end = match.index + match[0].length;
  }
  return (
    <code className="whitespace-pre">
      {parts}
      {text.slice(end)}
    </code>
  );
}
