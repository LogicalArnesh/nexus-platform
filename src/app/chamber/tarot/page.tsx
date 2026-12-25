"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { drawSpread, readingText, type DrawnCard, type SpreadId } from "@/lib/tarot/deck";

export default function TarotPage() {
  const [question, setQuestion] = useState("What should I pay attention to this month?");
  const [spread, setSpread] = useState<SpreadId>("three");
  const [cards, setCards] = useState<DrawnCard[] | null>(null);
  const [narrative, setNarrative] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  function draw() {
    const result = drawSpread(spread, question);
    setCards(result.cards);
    setNarrative("");
    setNote("");
  }

  async function weave() {
    if (!cards) return;
    setBusy(true);
    setNote("");
    const facts = readingText({ question, cards });
    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: "auto",
          messages: [
            {
              role: "user",
              content:
                "Write a calm 160-word life reflection using ONLY these drawn cards and positions. Do not add cards. Do not claim this predicts the future. " +
                facts,
            },
          ],
        }),
      });
      const data = await res.json();
      if (!res.ok || data.configured === false) {
        setNote(data.content || data.error || "No model key saved. The card meanings above still stand.");
      } else {
        setNarrative(data.content || "");
      }
    } catch {
      setNote("Could not reach the model. The card meanings above still stand.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#070b14] text-white">
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-6">
        <div className="flex justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.22em] text-violet-300">Chamber</p>
            <h1 className="text-3xl font-semibold mt-1">Tarot reading</h1>
            <p className="text-sm text-slate-400 mt-2 max-w-xl">
              A full 78-card deck is shuffled, a spread is dealt, and each card is read upright or reversed from its position. This is a symbolic reflection, not a forecast of your life.
            </p>
          </div>
          <Link href="/chamber" className="text-sm text-violet-300">
            Chamber
          </Link>
        </div>

        <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 space-y-3">
          <label className="block text-xs text-slate-400">What are you asking about?</label>
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-black/40 px-4 py-3 text-sm outline-none focus:border-violet-500"
          />
          <div className="flex flex-wrap gap-2">
            {(["one", "three", "five"] as SpreadId[]).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => setSpread(id)}
                className={`rounded-lg border px-3 py-1.5 text-xs ${
                  spread === id ? "border-violet-400 text-violet-200" : "border-white/10 text-slate-400"
                }`}
              >
                {id === "one" ? "1 card" : id === "three" ? "Past / Present / Next" : "Five-card cross"}
              </button>
            ))}
          </div>
          <Button type="button" onClick={draw}>
            Shuffle and draw
          </Button>
        </section>

        {cards && (
          <section className="space-y-3">
            <div className="grid sm:grid-cols-2 gap-3">
              {cards.map((c) => (
                <article key={c.position} className="rounded-2xl border border-violet-500/20 bg-gradient-to-b from-violet-950/40 to-black/40 p-4">
                  <p className="text-[11px] uppercase tracking-wider text-violet-300">{c.position}</p>
                  <h2 className="text-lg font-semibold mt-1">
                    {c.name}
                    {c.isReversed ? " \u00b7 reversed" : ""}
                  </h2>
                  <p className="text-sm text-slate-300 mt-2">{c.isReversed ? c.reversed : c.upright}</p>
                </article>
              ))}
            </div>
            <Button type="button" variant="outline" onClick={weave} disabled={busy}>
              {busy ? "Writing\u2026" : "Ask the saved model to weave this"}
            </Button>
            {narrative && (
              <p className="rounded-2xl border border-white/10 bg-black/30 p-4 text-sm whitespace-pre-wrap text-slate-200">
                {narrative}
              </p>
            )}
            {note && <p className="text-sm text-amber-200">{note}</p>}
          </section>
        )}
      </div>
    </div>
  );
}
