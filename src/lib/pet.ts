export type PetStage = "drop" | "blot" | "stroke" | "smile";

export function computeStage(xp: number): PetStage {
  if (xp >= 300) return "smile";
  if (xp >= 150) return "stroke";
  if (xp >= 50) return "blot";
  return "drop";
}

export function applyDecay(pet: {
  paint: number;
  sleep: number;
  mood: number;
  last_decay_at: string | Date;
}) {
  const hours = Math.max(0, (Date.now() - new Date(pet.last_decay_at).getTime()) / 3_600_000);
  const drop = Math.floor(hours * 2);
  return {
    paint: Math.max(0, Number(pet.paint) - drop),
    sleep: Math.max(0, Number(pet.sleep) - drop),
    mood: Math.max(0, Number(pet.mood) - drop),
  };
}
