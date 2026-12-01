export type Trait = { id: string; question: string };

export type Subject = {
  name: string;
  blurb: string;
  tags: Record<string, boolean>;
};

export const TRAITS: Trait[] = [
  { id: "alive", question: "Is it a living thing?" },
  { id: "person", question: "Is it a person?" },
  { id: "fictional", question: "Is it fictional?" },
  { id: "animal", question: "Is it an animal?" },
  { id: "place", question: "Is it a place?" },
  { id: "india", question: "Is it strongly associated with India?" },
  { id: "flies", question: "Can it fly?" },
  { id: "water", question: "Does it live in or on water?" },
  { id: "big", question: "Is it larger than a person?" },
  { id: "food", question: "Is it something people eat?" },
  { id: "machine", question: "Is it a machine or a device?" },
  { id: "sport", question: "Is it tied to sport?" },
  { id: "music", question: "Is it tied to music?" },
  { id: "leader", question: "Is it known for leading or ruling?" },
  { id: "science", question: "Is it tied to science?" },
];

export const SUBJECTS: Subject[] = [
  { name: "Elephant", blurb: "A large land mammal with a trunk.", tags: { alive: true, animal: true, big: true } },
  { name: "Tiger", blurb: "A large striped cat.", tags: { alive: true, animal: true, india: true, big: true } },
  { name: "Dolphin", blurb: "A marine mammal.", tags: { alive: true, animal: true, water: true, big: true } },
  { name: "Eagle", blurb: "A large bird of prey.", tags: { alive: true, animal: true, flies: true } },
  { name: "Penguin", blurb: "A flightless seabird.", tags: { alive: true, animal: true, water: true } },
  { name: "Cobra", blurb: "A venomous snake.", tags: { alive: true, animal: true, india: true } },
  { name: "Peacock", blurb: "A bird with a dramatic tail.", tags: { alive: true, animal: true, flies: true, india: true } },
  { name: "Mango", blurb: "A fruit.", tags: { food: true, india: true } },
  { name: "Taj Mahal", blurb: "A marble monument in Agra.", tags: { place: true, india: true, big: true } },
  { name: "Himalaya", blurb: "A mountain range.", tags: { place: true, india: true, big: true } },
  { name: "Laptop", blurb: "A portable computer.", tags: { machine: true } },
  { name: "Train", blurb: "A vehicle on rails.", tags: { machine: true, big: true } },
  { name: "Cricket bat", blurb: "Sports equipment.", tags: { sport: true, india: true } },
  { name: "Sitar", blurb: "A stringed instrument.", tags: { music: true, india: true } },
  { name: "Sitar player Ravi Shankar", blurb: "A musician.", tags: { alive: false, person: true, music: true, india: true } },
  { name: "Mahatma Gandhi", blurb: "A historical leader.", tags: { person: true, leader: true, india: true } },
  { name: "APJ Abdul Kalam", blurb: "A scientist and former president.", tags: { person: true, leader: true, science: true, india: true } },
  { name: "Virat Kohli", blurb: "A cricketer.", tags: { alive: true, person: true, sport: true, india: true } },
  { name: "Marie Curie", blurb: "A scientist.", tags: { person: true, science: true } },
  { name: "Albert Einstein", blurb: "A physicist.", tags: { person: true, science: true } },
  { name: "Sherlock Holmes", blurb: "A fictional detective.", tags: { fictional: true, person: true } },
  { name: "Hamlet", blurb: "A fictional prince.", tags: { fictional: true, person: true, leader: true } },
  { name: "Mona Lisa", blurb: "A painting.", tags: {} },
  { name: "The Sun", blurb: "The star at the center of the solar system.", tags: { big: true, science: true } },
  { name: "The Moon", blurb: "Earth's natural satellite.", tags: { big: true, science: true } },
  { name: "Doctor", blurb: "A medical profession.", tags: { person: true, science: true } },
  { name: "Pilot", blurb: "A person who flies aircraft.", tags: { person: true, flies: true } },
  { name: "Teacher", blurb: "A profession.", tags: { person: true } },
];

export type Answer = "yes" | "no" | "skip";

export function matches(subject: Subject, answers: Record<string, Answer>): boolean {
  for (const [id, answer] of Object.entries(answers)) {
    if (answer === "skip") continue;
    const has = !!subject.tags[id];
    if (answer === "yes" && !has) return false;
    if (answer === "no" && has) return false;
  }
  return true;
}

export function remaining(answers: Record<string, Answer>, pool: Subject[] = SUBJECTS): Subject[] {
  return pool.filter((s) => matches(s, answers));
}

/** Pick the unused trait that splits the pool closest to half. */
export function nextTrait(answers: Record<string, Answer>, pool: Subject[]): Trait | null {
  const open = TRAITS.filter((t) => answers[t.id] == null);
  let best: { trait: Trait; score: number } | null = null;
  for (const trait of open) {
    let yes = 0;
    for (const s of pool) if (s.tags[trait.id]) yes++;
    const no = pool.length - yes;
    if (yes === 0 || no === 0) continue;
    const score = Math.min(yes, no);
    if (!best || score > best.score) best = { trait, score };
  }
  return best?.trait ?? null;
}
