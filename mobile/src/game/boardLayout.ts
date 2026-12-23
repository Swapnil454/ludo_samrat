/**
 * Canonical 15x15 Ludo grid mapping matching proto/ws_protocol.md.
 * Coordinates are [row, col] in 0..14.
 */

export type GridCoord = [row: number, col: number];

export const SEAT_START_CELL = [0, 13, 26, 39] as const;

export const SAFE_CELLS = new Set([0, 8, 13, 21, 26, 34, 39, 47]);

// 52 outer-loop cells moving clockwise starting at RED entry (seat 0 -> [6,1]).
export const OUTER_LOOP_COORDS: GridCoord[] = [
  // 0..4: RED arm going right
  [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
  // 5..10: UP left of GREEN arm
  [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
  // 11..12: Top bridge
  [0, 7], [0, 8],
  // 13..17: GREEN start going down
  [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
  // 18..23: RIGHT above YELLOW arm
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
  // 24..25: Right bridge
  [7, 14], [8, 14],
  // 26..30: YELLOW start going left
  [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
  // 31..36: DOWN right of BLUE arm
  [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
  // 37..38: Bottom bridge
  [14, 7], [14, 6],
  // 39..43: BLUE start going up
  [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
  // 44..49: LEFT below RED arm
  [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
  // 50..51: Left bridge back to RED entry
  [7, 0], [6, 0],
];

// Private 5-square home stretch lanes (progress 51..55).
export const HOME_LANE_COORDS: Record<number, GridCoord[]> = {
  0: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],       // RED
  1: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],       // GREEN
  2: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]],   // YELLOW
  3: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]],   // BLUE
};

// 4 yard slot coordinates per seat (progress === -1).
export const BASE_SLOT_COORDS: Record<number, GridCoord[]> = {
  0: [[2, 2], [2, 3], [3, 2], [3, 3]],         // RED (top-left)
  1: [[2, 11], [2, 12], [3, 11], [3, 12]],     // GREEN (top-right)
  2: [[11, 11], [11, 12], [12, 11], [12, 12]], // YELLOW (bottom-right)
  3: [[11, 2], [11, 3], [12, 2], [12, 3]],     // BLUE (bottom-left)
};

export const HOME_FINISH_COORDS: Record<number, GridCoord> = {
  0: [7, 6],
  1: [6, 7],
  2: [7, 8],
  3: [8, 7],
};

export function tokenToGridCoord(seat: number, tokenId: number, progress: number): GridCoord {
  if (progress <= -1) {
    const slots = BASE_SLOT_COORDS[seat] ?? BASE_SLOT_COORDS[0];
    return slots[tokenId % slots.length];
  }
  if (progress >= 56) {
    return HOME_FINISH_COORDS[seat] ?? [7, 7];
  }
  if (progress >= 51) {
    return HOME_LANE_COORDS[seat][progress - 51];
  }
  const globalCell = (SEAT_START_CELL[seat] + progress) % 52;
  return OUTER_LOOP_COORDS[globalCell];
}
