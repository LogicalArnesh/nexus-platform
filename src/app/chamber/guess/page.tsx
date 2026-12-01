"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { nextTrait, remaining, SUBJECTS, type Answer, type Subject } from "@/lib/guess/engine";

type Step = { question: string; answer: Answer };

export default function GuessPage() {
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [log, setLog] = useState<Step[]>([]);
  const [guess, setGuess] = useState<Subject | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [aiOn, setAiOn] = useState(false);
  const [aiQ, setAiQ] = useState("Think of a person, place, animal, or object. Ready?");
  const [aiLog, setAiLog] = useState<string[]>([]);
  const [aiBusy, setAiBusy] = useState(false);

  const pool = useMemo(() => remaining(answers), [answers]);
  const trait = useMemo(() => (guess || done ? null : nextTrait(answers, pool)), [answers, pool, guess, done]);

  function answer(a: Answer) {
    if (!trait) return;
    const next = { ...answers, [trait.id]: a };
    setAnswers(next);
    setLog((l) => [...l, { question: trait.question, answer: a }]);
    const left = remaining(next);
    if (left.length <= 1 || !nextTrait(next, left)) {
      setGuess(left[0] || null);
    }
  }

  function reset() {
    setAnswers({});
    setLog([]);
    setGuess(null);
    setDone(null);
  }

  async function aiAnswer(a: string) {
    const history = [...aiLog, `Q: ${aiQ}`, `A: ${a}`];
    setAiLog(history);
    setAiBusy(true);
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
                "You are playing twenty questions. The human is thinking of one famous or everyday thing. " +
                "Ask exactly one yes/no question, or if you are confident name the guess as 'My guess: <name>'. " +
                "Do not ask more than one question. History:\n" +
                history.join("\n"),
            },
          ],
        }),
      });
      const data = await res.json();
      setAiQ(data.content || data.error || "No model configured. Use the built-in deck instead.");
    } catch {
      setAiQ("Network error.");
    } finally {
      setAiBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#070b14] text-white">
      <div className="max-w-2xl mx-auto px-4 py-10 space-y-6">
        <div className="flex justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.22em] text-violet-300">Chamber</p>
            <h1 className="text-3xl font-semibold mt-1">Twenty questions</h1>
            <p className="text-sm text-slate-400 mt-2">
              Same idea as Akinator: yes/no questions narrow a set until one subject is left. This is not Akinator and does not use their database. The built-in deck always works. AI mode needs a saved Gemini or OpenRouter key and can guess outside the deck.
            </p>
          </div>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setAiOn(false)}
            className={`rounded-lg border px-3 py-1.5 text-xs ${!aiOn ? "border-violet-400 text-violet-200" : "border-white/10 text-slate-400"}`}
          >
            Built-in deck
          </button>
          <button
            type="button"
            onClick={() => setAiOn(true)}
            className={`rounded-lg border px-3 py-1.5 text-xs ${aiOn ? "border-violet-400 text-violet-200" : "border-white/10 text-slate-400"}`}
          >
            AI guesser
          </button>
          <Link href="/chamber/tarot" className="ml-auto text-sm text-violet-300">
            Tarot
          </Link>
        </div>

        {!aiOn && (
          <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 space-y-4">
            <p className="text-xs text-slate-500">
              {pool.length} of {SUBJECTS.length} still possible
            </p>
            {done && <p className="text-sm text-emerald-300">{done}</p>}
            {!done && guess && (
              <div>
                <p className="text-sm text-slate-400">My guess</p>
                <h2 className="text-2xl font-semibold">{guess.name}</h2>
                <p className="text-sm text-slate-300 mt-1">{guess.blurb}</p>
                <div className="flex gap-2 mt-4">
                  <Button type="button" onClick={() => setDone(`Locked: ${guess.name}.`)}>
                    Yes
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      const blocked = { ...answers, [`no-${guess.name}`]: "yes" as Answer };
                      setGuess(null);
                      setAnswers(blocked);
                      setDone("Not in this deck. Try AI guesser for anything else.");
                    }}
                  >
                    No
                  </Button>
                </div>
              </div>
            )}
            {!done && !guess && trait && (
              <div>
                <h2 className="text-xl font-medium">{trait.question}</h2>
                <div className="flex gap-2 mt-4">
                  <Button type="button" onClick={() => answer("yes")}>Yes</Button>
                  <Button type="button" variant="outline" onClick={() => answer("no")}>No</Button>
                  <Button type="button" variant="outline" onClick={() => answer("skip")}>Skip</Button>
                </div>
              </div>
            )}
            {log.length > 0 && (
              <ul className="text-xs text-slate-500 space-y-1">
                {log.map((s, i) => (
                  <li key={i}>
                    {s.question} \u2014 {s.answer}
                  </li>
                ))}
              </ul>
            )}
            <button type="button" onClick={reset} className="text-xs text-slate-400 underline">
              Start over
            </button>
          </section>
        )}

        {aiOn && (
          <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 space-y-4">
            <p className="text-sm whitespace-pre-wrap">{aiQ}</p>
            <div className="flex gap-2">
              {["Yes", "No", "Not sure"].map((a) => (
                <Button key={a} type="button" variant={a === "Yes" ? "default" : "outline"} disabled={aiBusy} onClick={() => aiAnswer(a)}>
                  {a}
                </Button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
