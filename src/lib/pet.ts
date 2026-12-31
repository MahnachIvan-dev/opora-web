export type PetStage = "drop" | "blot" | "stroke" | "smile";

export function computeStageByLevel(level: number): PetStage {
  if (level >= 4) return "smile";
  if (level === 3) return "stroke";
  if (level === 2) return "blot";
  return "drop";
}

export function xpForNextLevel(level: number): number {
  return Math.max(100, level * 100);
}

export function applyDecay(pet: {
  food?: number;
  paint?: number;
  sleep: number;
  mood: number;
  clean?: number;
  last_decay_at: string | Date;
}) {
  const hours = Math.max(0, (Date.now() - new Date(pet.last_decay_at).getTime()) / 3_600_000);
  const drop = Math.floor(hours * 2);
  const baseFood = Number(pet.food ?? pet.paint ?? 80);
  const baseClean = Number(pet.clean ?? 80);
  return {
    food: Math.max(0, baseFood - drop),
    sleep: Math.max(0, Number(pet.sleep) - drop),
    mood: Math.max(0, Number(pet.mood) - drop),
    clean: Math.max(0, baseClean - drop),
  };
}
