// Von `npm run strategies` erzeugt – nicht von Hand bearbeiten.
// Strategien, mit denen der Autopilot eine Aufgabe gut (ab ★★) löst, wenn es mehrere sind.
export interface TaskTip {
  strategy: string;
  name: string;
  how: string;
  stars: number;
  time: number;
}

export const TIPS: Record<string, TaskTip[]> = {};
