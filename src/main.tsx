import React from "react";
import { createRoot } from "react-dom/client";
import { Tiktoken } from "js-tiktoken/lite";
import "./styles.css";

const MODELS = [
  { id: "gpt-4", label: "GPT-4", encoding: "cl100k_base" },
  { id: "gpt-4o", label: "GPT-4o", encoding: "o200k_base" },
  { id: "gpt-3.5-turbo", label: "GPT-3.5 Turbo", encoding: "cl100k_base" },
  {
    id: "text-embedding-3-small",
    label: "Embedding 3 Small",
    encoding: "cl100k_base",
  },
] as const;

type ModelId = (typeof MODELS)[number]["id"];

const COLORS = ["violet", "blue", "mint", "coral", "amber", "pink"] as const;
const encodings = new Map<string, Tiktoken>();

async function getEncoding(model: ModelId) {
  const encodingName = model === "gpt-4o" ? "o200k_base" : "cl100k_base";
  const cached = encodings.get(encodingName);
  if (cached) return cached;

  const ranks =
    encodingName === "o200k_base"
      ? await import("js-tiktoken/ranks/o200k_base")
      : await import("js-tiktoken/ranks/cl100k_base");
  const encoding = new Tiktoken(ranks.default);
  encodings.set(encodingName, encoding);
  return encoding;
}

function getTokenPieces(encoding: Tiktoken, ids: number[]) {
  return ids.map((id) => encoding.decode([id]));
}

function parseTokenIds(input: string) {
  const trimmed = input.trim();
  const hasOpeningBracket = trimmed.startsWith("[");
  const hasClosingBracket = trimmed.endsWith("]");
  if (hasOpeningBracket !== hasClosingBracket) {
    throw new Error("Close the token ID list with a matching bracket.");
  }
  const normalized = hasOpeningBracket ? trimmed.slice(1, -1).trim() : trimmed;
  if (!/^\d+(?:\s*,\s*\d+)*$/.test(normalized)) {
    throw new Error("Enter token IDs as comma-separated numbers, for example [123, 456].");
  }

  const ids = normalized.split(",").map(Number);
  if (!ids.every(Number.isSafeInteger)) {
    throw new Error("Token IDs must be safe integers.");
  }
  return ids;
}

function displayToken(piece: string) {
  return piece.replace(/ /g, "␠").replace(/\n/g, "↵").replace(/\t/g, "⇥");
}

function App() {
  const [text, setText] = React.useState("say my name ?");
  const [mode, setMode] = React.useState<"encode" | "decode">("encode");
  const [model, setModel] = React.useState<ModelId>("gpt-4");
  const [copied, setCopied] = React.useState(false);
  const [copyError, setCopyError] = React.useState(false);
  const [idsToDecode, setIdsToDecode] = React.useState("");
  const [decodedInput, setDecodedInput] = React.useState<string | null>(null);
  const [decodeError, setDecodeError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<{
    ids: number[];
    pieces: string[];
    error: string | null;
  }>({ ids: [], pieces: [], error: null });

  React.useEffect(() => {
    setDecodedInput(null);
    setDecodeError(null);
  }, [model]);

  React.useEffect(() => {
    let cancelled = false;

    async function tokenize() {
      try {
        const encoding = await getEncoding(model);
        const ids = encoding.encode(text);
        if (!cancelled) {
          setResult({
            ids,
            pieces: getTokenPieces(encoding, ids),
            error: null,
          });
        }
      } catch (error) {
        if (!cancelled) {
          setResult({
            ids: [],
            pieces: [],
            error: error instanceof Error ? error.message : "Unknown tokenizer error",
          });
        }
      }
    }

    void tokenize();
    return () => {
      cancelled = true;
    };
  }, [text, model]);

  const selectedModel = MODELS.find((item) => item.id === model);

  async function copyIds() {
    try {
      await navigator.clipboard.writeText(`[${result.ids.join(", ")}]`);
      setCopied(true);
      setCopyError(false);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
      setCopyError(true);
    }
  }

  async function decodeTokens() {
    try {
      const ids = parseTokenIds(idsToDecode);
      const encoding = await getEncoding(model);
      setDecodedInput(encoding.decode(ids));
      setDecodeError(null);
    } catch (error) {
      setDecodedInput(null);
      setDecodeError(
        error instanceof Error ? error.message : "Could not decode these token IDs.",
      );
    }
  }

  return (
    <main className="page-shell">
      <header className="topbar">
        <a className="brand" href="#" aria-label="Token Studio home">
          <span className="brand-mark" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
          <span>
            token<span className="brand-light">studio</span>
          </span>
        </a>
        <div className="topbar-note">
          <span className="status-dot" /> Your text stays on this device
        </div>
      </header>

      <section className="workspace">
        <div className="intro">
          <h1>See how text becomes tokens.</h1>
          <p>Turn text into token IDs, or turn token IDs back into text.</p>
        </div>

        <section className="tool-card" aria-label="Tokenizer">
          <div className="mode-tabs" role="group" aria-label="Choose an action">
            <button
              type="button"
              aria-pressed={mode === "encode"}
              onClick={() => setMode("encode")}
            >
              Text <span aria-hidden="true">→</span> tokens
            </button>
            <button
              type="button"
              aria-pressed={mode === "decode"}
              onClick={() => setMode("decode")}
            >
              Tokens <span aria-hidden="true">→</span> text
            </button>
          </div>

          <div className="card-heading">
            <div>
              <h2>{mode === "encode" ? "Enter your text" : "Enter token IDs"}</h2>
              <p className="card-description">
                {mode === "encode"
                  ? "Tokens are the small pieces an AI model reads."
                  : "Paste a comma-separated list, like [37890, 856, 836, 949]."}
              </p>
            </div>
            <label className="model-select">
              <span>Model</span>
              <select
                value={model}
                onChange={(event) => setModel(event.target.value as ModelId)}
              >
                {MODELS.map((item) => (
                  <option value={item.id} key={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {mode === "encode" ? (
            <>
              <label className="sr-only" htmlFor="text-input">
                Text to tokenize
              </label>
              <textarea
                id="text-input"
                value={text}
                onChange={(event) => setText(event.target.value)}
                placeholder="Type or paste your text here..."
                spellCheck={false}
              />
              <div className="input-footer">
                <span>Results update as you type.</span>
                <span>{text.length} characters</span>
              </div>

              <section className="output-panel" aria-label="Token results">
                <div className="results-header">
                  <div>
                    <h3>Your tokens</h3>
                    <p>Each colored block is one token.</p>
                  </div>
                  <div className="token-count" aria-live="polite">
                    <strong>{result.ids.length}</strong>
                    <span>{result.ids.length === 1 ? "token" : "tokens"}</span>
                  </div>
                </div>
                {result.error ? (
                  <p className="error-message">
                    Could not tokenize this text: {result.error}
                  </p>
                ) : result.ids.length ? (
                  <div className="token-list">
                    {result.ids.map((id, index) => (
                      <span
                        className={`token-chip ${COLORS[index % COLORS.length]}`}
                        key={`${id}-${index}`}
                      >
                        <span className="token-piece">
                          {displayToken(result.pieces[index] || "·")}
                        </span>
                        <span className="token-id">{id}</span>
                      </span>
                    ))}
                  </div>
                ) : (
                  <div className="empty-state">Enter text above to see its tokens.</div>
                )}

                <div className="ids-heading">
                  <div>
                    <h3>Token IDs</h3>
                    <p>Numbers that represent your text.</p>
                  </div>
                  <button
                    type="button"
                    onClick={copyIds}
                    disabled={!result.ids.length}
                    aria-live="polite"
                    title={copyError ? "Clipboard access was denied" : undefined}
                  >
                    {copied ? "Copied" : copyError ? "Copy failed" : "Copy IDs"}
                  </button>
                </div>
                <code className="id-output">[{result.ids.join(", ")}]</code>
                <button
                  className="text-button"
                  type="button"
                  onClick={() => {
                    setIdsToDecode(`[${result.ids.join(", ")}]`);
                    setDecodedInput(null);
                    setDecodeError(null);
                    setMode("decode");
                  }}
                  disabled={!result.ids.length}
                >
                  Decode these IDs <span aria-hidden="true">→</span>
                </button>
              </section>
            </>
          ) : (
            <>
              <label className="sr-only" htmlFor="decode-input">
                Token IDs to decode
              </label>
              <textarea
                id="decode-input"
                className="decode-input"
                value={idsToDecode}
                onChange={(event) => setIdsToDecode(event.target.value)}
                placeholder="[37890, 856, 836, 949]"
                spellCheck={false}
              />
              <div className="input-footer">
                <span>Use commas between numbers.</span>
                <span>{selectedModel?.label}</span>
              </div>
              <button
                className="decode-button"
                type="button"
                onClick={decodeTokens}
                disabled={!idsToDecode.trim()}
              >
                Decode IDs
              </button>
              {decodeError ? (
                <p className="decode-error" role="alert">{decodeError}</p>
              ) : (
                <div className="decoded-result" aria-live="polite">
                  <span>DECODED TEXT</span>
                  <p>{decodedInput ?? "Your decoded text will appear here."}</p>
                </div>
              )}
            </>
          )}
        </section>

      </section>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
