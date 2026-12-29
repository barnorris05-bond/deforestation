"use client";
import React, { Suspense, useState } from "react";
import { Copy } from "lucide-react";
import { useTabQuerySync } from "@/hooks/useTabQuerySync";
import { BTN, CARD, INPUT } from "./viewState";

const PRESETS = [
  { id: "gop8", label: "Desktop GOP-8", gop: 8, crf: "20", width: "1280" },
  { id: "gop4", label: "Mobile GOP-4", gop: 4, crf: "23", width: "720" },
] as const;

const FLAGS: readonly [string, string][] = [
  ["-i <input>", "Input file; every path is shell-quoted."],
  ["-an", "Drop audio; these sequences are muted background video."],
  ["-c:v libx264", "H.264 encode, readable in every target browser."],
  ["-preset slow", "Better compression at a slower encode time."],
  ["-crf <n>", "Quality target; lower is larger and sharper."],
  ["-g <gop>", "Keyframe interval: 8 frames on desktop, 4 on mobile."],
  ["-keyint_min <gop>", "Stops the encoder from placing extra keyframes early."],
  ["-sc_threshold 0", "Turns off scene-cut keyframes so the GOP stays fixed."],
  ["-vf scale=<w>:-2", "Scale width and keep height even; even dimensions are required by H.264."],
  ["-vf unsharp=…", "Optional light sharpen pass before encoding."],
  ["-movflags +faststart", "Move the index to the start so the browser can stream and seek."],
  ["poster select=eq(n\\,0)", "Extract frame 0 as the static poster image."],
];

function shellQuote(value: string): string {
  if (value.length > 0 && /^[A-Za-z0-9_@%+=:,./-]+$/.test(value)) return value;
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

function Body() {
  const { get, setParams } = useTabQuerySync();
  const presetParam = get("preset");
  const preset = PRESETS.find((item) => item.id === presetParam) ?? PRESETS[0];
  const input = get("input") ?? "input.mp4";
  const output = get("output") ?? `output-gop${preset.gop}.mp4`;
  const crf = get("crf") ?? preset.crf;
  const width = get("width") ?? preset.width;
  const sharpen = (get("sharpen") ?? "1") === "1";
  const [poster, setPoster] = useState(true);
  const [copied, setCopied] = useState<"main" | "poster" | null>(null);

  const errors: string[] = [];
  if (!input.trim()) errors.push("Input file name is required.");
  if (!output.trim()) errors.push("Output file name is required.");
  else if (!/\.mp4$/i.test(output.trim())) errors.push("Output file name must end with .mp4.");
  if (output.trim() && output.trim() === input.trim()) errors.push("Output file name must differ from the input file name.");
  const crfNum = Number(crf);
  if (!Number.isInteger(crfNum) || crfNum < 0 || crfNum > 51) errors.push("CRF must be an integer from 0 to 51.");
  const widthNum = Number(width);
  if (!Number.isInteger(widthNum) || widthNum % 2 !== 0 || widthNum < 64 || widthNum > 7680) {
    errors.push("Width must be an even integer from 64 to 7680.");
  }

  const vf = [`scale=${widthNum}:-2`, ...(sharpen ? ["unsharp=5:5:0.8:5:5:0.0"] : [])].join(",");
  const mainCommand = `ffmpeg -i ${shellQuote(input.trim())} -an -c:v libx264 -preset slow -crf ${crfNum} -g ${preset.gop} -keyint_min ${preset.gop} -sc_threshold 0 -vf ${shellQuote(vf)} -movflags +faststart ${shellQuote(output.trim())}`;
  const posterName = `${output.trim().replace(/\.mp4$/i, "")}-poster.jpg`;
  const posterCommand = `ffmpeg -i ${shellQuote(input.trim())} -vf "select=eq(n\\,0)" -frames:v 1 -q:v 2 ${shellQuote(posterName)}`;

  const copy = async (kind: "main" | "poster", text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      window.setTimeout(() => setCopied((value) => (value === kind ? null : value)), 1500);
    } catch {
      setCopied(null);
    }
  };

  const selectPreset = (id: string) => {
    const next = PRESETS.find((item) => item.id === id) ?? PRESETS[0];
    setParams({
      preset: next.id === "gop8" ? null : next.id,
      crf: null,
      width: null,
      output: null,
      input: input === "input.mp4" ? null : input,
    });
  };

  const preStyle =
    "mt-2 overflow-x-auto whitespace-pre-wrap break-words rounded-md border border-sw-line bg-sw-surface p-3 font-mono text-xs leading-relaxed";

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <section className={`${CARD} space-y-4 lg:col-span-5`} aria-labelledby="preset-form-heading">
        <h2 id="preset-form-heading" className="text-sm font-medium">
          Preset
        </h2>
        <fieldset>
          <legend className="text-sm text-sw-fg2">Preset</legend>
          <div className="mt-2 grid gap-2">
            {PRESETS.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={preset.id === item.id}
                onClick={() => selectPreset(item.id)}
                className={`rounded-md border px-3 py-2 text-left text-sm ${
                  preset.id === item.id ? "border-sw-active bg-sw-surface text-sw-fg" : "border-sw-line text-sw-fg2 hover:border-sw-active"
                }`}
              >
                {item.label}
                <span className="mt-0.5 block font-mono text-xs text-sw-muted">
                  GOP {item.gop} · CRF {item.crf} · {item.width}w
                </span>
              </button>
            ))}
          </div>
        </fieldset>

        <label className="block text-sm">
          Input file
          <input
            className={`${INPUT} mt-1 w-full font-mono text-xs`}
            value={input}
            onChange={(event) => setParams({ input: event.target.value === "input.mp4" ? null : event.target.value })}
            placeholder="input.mp4"
          />
        </label>
        <label className="block text-sm">
          Output file
          <input
            className={`${INPUT} mt-1 w-full font-mono text-xs`}
            value={output}
            onChange={(event) => setParams({ output: event.target.value })}
            placeholder="output.mp4"
          />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm">
            CRF
            <input
              className={`${INPUT} mt-1 w-full`}
              type="number"
              min="0"
              max="51"
              step="1"
              value={crf}
              onChange={(event) => setParams({ crf: event.target.value === preset.crf ? null : event.target.value })}
            />
          </label>
          <label className="block text-sm">
            Width (px)
            <input
              className={`${INPUT} mt-1 w-full`}
              type="number"
              min="64"
              max="7680"
              step="2"
              value={width}
              onChange={(event) => setParams({ width: event.target.value === preset.width ? null : event.target.value })}
            />
          </label>
        </div>
        <div className="flex flex-wrap gap-4 text-sm">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={sharpen}
              onChange={(event) => setParams({ sharpen: event.target.checked ? null : "0" })}
            />
            Sharpen pass
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={poster} onChange={(event) => setPoster(event.target.checked)} />
            Poster command
          </label>
        </div>

        {errors.length > 0 && (
          <ul role="alert" className="space-y-1 rounded-md border border-sw-alert p-3 font-mono text-xs text-sw-alert">
            {errors.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        )}
      </section>

      <div className="space-y-4 lg:col-span-7">
        <section className={CARD} aria-labelledby="command-preview-heading">
          <div className="flex items-center justify-between gap-2">
            <h2 id="command-preview-heading" className="text-sm font-medium">
              Command preview
            </h2>
            <button type="button" className={BTN} disabled={errors.length > 0} onClick={() => void copy("main", mainCommand)}>
              <Copy className="h-3.5 w-3.5" aria-hidden /> {copied === "main" ? "Copied" : "Copy command"}
            </button>
          </div>
          <pre className={preStyle}>{mainCommand}</pre>
          {poster && (
            <>
              <div className="mt-4 flex items-center justify-between gap-2">
                <h3 className="text-sm font-medium">Poster command</h3>
                <button type="button" className={BTN} disabled={errors.length > 0} onClick={() => void copy("poster", posterCommand)}>
                  <Copy className="h-3.5 w-3.5" aria-hidden /> {copied === "poster" ? "Copied" : "Copy poster command"}
                </button>
              </div>
              <pre className={preStyle}>{posterCommand}</pre>
            </>
          )}
          <p className="mt-3 text-xs text-sw-fg2">
            File names are shell-quoted, so spaces and quotes in paths stay safe. GOP {preset.gop} keeps every {preset.gop}th frame a keyframe for scrubbing.
          </p>
        </section>

        <section className={CARD} aria-labelledby="flag-table-heading">
          <h2 id="flag-table-heading" className="text-sm font-medium">
            Flag explainer
          </h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">FFmpeg flag explainer</caption>
              <thead className="bg-sw-surface text-xs uppercase text-sw-muted">
                <tr>
                  <th scope="col" className="px-3 py-2 text-left">Flag</th>
                  <th scope="col" className="px-3 py-2 text-left">Effect</th>
                </tr>
              </thead>
              <tbody>
                {FLAGS.map(([flag, effect]) => (
                  <tr key={flag} className="border-t border-sw-line">
                    <td className="whitespace-nowrap px-3 py-2 font-mono text-xs">{flag}</td>
                    <td className="px-3 py-2 text-sw-fg2">{effect}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}

export function FfmpegView() {
  return (
    <Suspense fallback={<p className="text-sm text-sw-muted">Loading generator…</p>}>
      <Body />
    </Suspense>
  );
}
