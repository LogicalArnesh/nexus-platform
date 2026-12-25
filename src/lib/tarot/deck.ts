export type Suit = "wands" | "cups" | "swords" | "pentacles" | "major";

export type TarotCard = {
  id: string;
  name: string;
  arcana: "major" | "minor";
  suit: Suit;
  upright: string;
  reversed: string;
};

export type DrawnCard = TarotCard & { isReversed: boolean; position: string };

const MAJORS: Array<[string, string, string]> = [
  ["The Fool", "A new start. You do not have the full map yet, and that is the point.", "Rushing, or refusing a start because it is not perfect."],
  ["The Magician", "You already have the tools. Use one skill on purpose.", "Talent scattered, or talking instead of doing."],
  ["The High Priestess", "Wait for what is not being said. Instinct before announcement.", "Ignoring a private signal, or hiding from a fact."],
  ["The Empress", "Care, comfort, and something that needs time to grow.", "Over-giving, or neglecting your own body and home."],
  ["The Emperor", "Structure, a boundary, a plan with a date on it.", "Control for its own sake, or no structure at all."],
  ["The Hierophant", "A teacher, a tradition, or a rule that still serves you.", "Blind obedience, or rejecting every form of guidance."],
  ["The Lovers", "A real choice between two values, not only romance.", "Avoiding the choice, or a split that is already dishonest."],
  ["The Chariot", "Willpower. Pick a direction and stop negotiating with drift.", "Force without a destination, or two goals pulling apart."],
  ["Strength", "Steady nerve. The hard thing yields to patience, not volume.", "Self-doubt dressed up as caution, or forcing what needs calm."],
  ["The Hermit", "Step back. One honest hour alone beats a noisy opinion.", "Isolation that has stopped being useful."],
  ["Wheel of Fortune", "A turn you did not schedule. Adapt; do not freeze.", "Resisting a change that is already in motion."],
  ["Justice", "Cause and effect. A fair account, a contract, a clean decision.", "A biased story, or a debt you are not naming."],
  ["The Hanged Man", "Pause on purpose. The useful view is the uncomfortable one.", "Stalling with no insight, or martyring yourself."],
  ["Death", "An ending that clears space. The old version of this is over.", "Clinging to a form that has already finished."],
  ["Temperance", "Mix, do not swing. A middle pace is the actual move.", "Excess, or a compromise so thin it satisfies no one."],
  ["The Devil", "A loop: habit, status, fear, or a deal that costs too much.", "Seeing the loop is the start of leaving it."],
  ["The Tower", "A false structure breaks. Sudden, not optional.", "A smaller collapse you can still choose before it chooses you."],
  ["The Star", "After the break, a quiet hope and a repair you can actually do.", "Hope with no action, or dismissing a real recovery."],
  ["The Moon", "Unclear facts. Do not decide on fog, dream, or rumor.", "The fog is lifting if you name what you are afraid is true."],
  ["The Sun", "Clarity, health, a plain success. Say the good thing out loud.", "A delayed win, or joy you will not let yourself keep."],
  ["Judgement", "A reckoning and a second chance. Answer the call you already heard.", "Refusing the review, or living inside an old verdict."],
  ["The World", "A cycle completes. Close it properly, then travel on.", "Almost done, but one loose end is still open."],
];

const SUITS: Array<{ id: Suit; label: string; theme: string }> = [
  { id: "wands", label: "Wands", theme: "work, energy, and what you start" },
  { id: "cups", label: "Cups", theme: "feelings, trust, and relationships" },
  { id: "swords", label: "Swords", theme: "thought, conflict, and a decision" },
  { id: "pentacles", label: "Pentacles", theme: "money, health, skill, and the body" },
];

const RANKS: Array<{ id: string; name: string; beat: string; rev: string }> = [
  { id: "ace", name: "Ace", beat: "a clean beginning", rev: "a start delayed or wasted" },
  { id: "2", name: "Two", beat: "a pair of options to weigh", rev: "a stalemate" },
  { id: "3", name: "Three", beat: "the first real progress", rev: "effort with no teamwork" },
  { id: "4", name: "Four", beat: "a stable base", rev: "a base that has become a cage" },
  { id: "5", name: "Five", beat: "friction you cannot skip", rev: "a fight continued past its use" },
  { id: "6", name: "Six", beat: "movement toward a better place", rev: "leaving unfinished, or nostalgia" },
  { id: "7", name: "Seven", beat: "a test of nerve", rev: "bluffing, or giving up too early" },
  { id: "8", name: "Eight", beat: "speed and skill", rev: "rushing, or a block" },
  { id: "9", name: "Nine", beat: "near the result, still guarding it", rev: "worry after the hard part" },
  { id: "10", name: "Ten", beat: "a full load, the end of this chapter", rev: "carrying what is not yours" },
  { id: "page", name: "Page", beat: "a message or a beginner\u2019s chance", rev: "an immature reaction" },
  { id: "knight", name: "Knight", beat: "motion. Someone acts", rev: "motion without a plan" },
  { id: "queen", name: "Queen", beat: "mature care of this area", rev: "care that turns into control" },
  { id: "king", name: "King", beat: "mastery and a decision from experience", rev: "rigid authority" },
];

function buildDeck(): TarotCard[] {
  const majors: TarotCard[] = MAJORS.map(([name, upright, reversed], i) => ({
    id: `major-${i}`,
    name,
    arcana: "major",
    suit: "major",
    upright,
    reversed,
  }));
  const minors: TarotCard[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      minors.push({
        id: `${suit.id}-${rank.id}`,
        name: `${rank.name} of ${suit.label}`,
        arcana: "minor",
        suit: suit.id,
        upright: `${rank.beat} in ${suit.theme}.`,
        reversed: `${rank.rev} in ${suit.theme}.`,
      });
    }
  }
  return [...majors, ...minors];
}

export const DECK: TarotCard[] = buildDeck();

export const SPREADS = {
  one: ["Focus"],
  three: ["Past", "Present", "Next"],
  five: ["Situation", "Obstacle", "Advice", "Near", "Foundation"],
} as const;

export type SpreadId = keyof typeof SPREADS;

function randomUnit(): number {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] / 2 ** 32;
}

export function drawSpread(spread: SpreadId, question: string): { question: string; cards: DrawnCard[] } {
  const positions = SPREADS[spread];
  const pool = [...DECK];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(randomUnit() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const cards: DrawnCard[] = positions.map((position, i) => {
    const card = pool[i];
    return { ...card, position, isReversed: randomUnit() < 0.28 };
  });
  return { question: question.trim(), cards };
}

export function readingText(draw: { question: string; cards: DrawnCard[] }): string {
  const lines = draw.cards.map((c) => {
    const face = c.isReversed ? "reversed" : "upright";
    const line = c.isReversed ? c.reversed : c.upright;
    return `${c.position}: ${c.name} (${face}). ${line}`;
  });
  const q = draw.question ? `Question: ${draw.question}\n` : "";
  return `${q}${lines.join("\n")}`;
}
