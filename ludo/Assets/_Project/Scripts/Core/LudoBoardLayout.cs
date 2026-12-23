using System.Collections.Generic;
using UnityEngine;

namespace MobileLudo.Core
{
    /// <summary>
    /// Canonical 15x15 Ludo board geometry mapped into Unity 3D world space (XZ plane).
    /// Matches backend/internal/game/engine.go and proto/ws_protocol.md exactly.
    /// </summary>
    public static class LudoBoardLayout
    {
        public const int GridSize = 15;
        public const float CellSize = 1.0f;
        public const float BoardSurfaceY = 0.25f;

        public static readonly int[] SeatStartCell = { 0, 13, 26, 39 };

        public static readonly HashSet<int> SafeCells = new HashSet<int>
        {
            0, 8, 13, 21, 26, 34, 39, 47
        };

        public static readonly Color[] SeatColors =
        {
            new Color(0.898f, 0.282f, 0.302f), // 0 RED
            new Color(0.173f, 0.714f, 0.490f), // 1 GREEN
            new Color(0.957f, 0.769f, 0.188f), // 2 YELLOW
            new Color(0.231f, 0.510f, 0.965f), // 3 BLUE
        };

        // 52 outer-loop cells moving clockwise starting at RED entry (seat 0 -> [6,1]).
        public static readonly Vector2Int[] OuterLoopCoords =
        {
            // 0..4: RED arm going right
            new Vector2Int(6, 1), new Vector2Int(6, 2), new Vector2Int(6, 3), new Vector2Int(6, 4), new Vector2Int(6, 5),
            // 5..10: UP left of GREEN arm
            new Vector2Int(5, 6), new Vector2Int(4, 6), new Vector2Int(3, 6), new Vector2Int(2, 6), new Vector2Int(1, 6), new Vector2Int(0, 6),
            // 11..12: Top bridge
            new Vector2Int(0, 7), new Vector2Int(0, 8),
            // 13..17: GREEN start going down
            new Vector2Int(1, 8), new Vector2Int(2, 8), new Vector2Int(3, 8), new Vector2Int(4, 8), new Vector2Int(5, 8),
            // 18..23: RIGHT above YELLOW arm
            new Vector2Int(6, 9), new Vector2Int(6, 10), new Vector2Int(6, 11), new Vector2Int(6, 12), new Vector2Int(6, 13), new Vector2Int(6, 14),
            // 24..25: Right bridge
            new Vector2Int(7, 14), new Vector2Int(8, 14),
            // 26..30: YELLOW start going left
            new Vector2Int(8, 13), new Vector2Int(8, 12), new Vector2Int(8, 11), new Vector2Int(8, 10), new Vector2Int(8, 9),
            // 31..36: DOWN right of BLUE arm
            new Vector2Int(9, 8), new Vector2Int(10, 8), new Vector2Int(11, 8), new Vector2Int(12, 8), new Vector2Int(13, 8), new Vector2Int(14, 8),
            // 37..38: Bottom bridge
            new Vector2Int(14, 7), new Vector2Int(14, 6),
            // 39..43: BLUE start going up
            new Vector2Int(13, 6), new Vector2Int(12, 6), new Vector2Int(11, 6), new Vector2Int(10, 6), new Vector2Int(9, 6),
            // 44..49: LEFT below RED arm
            new Vector2Int(8, 5), new Vector2Int(8, 4), new Vector2Int(8, 3), new Vector2Int(8, 2), new Vector2Int(8, 1), new Vector2Int(8, 0),
            // 50..51: Left bridge back to RED entry
            new Vector2Int(7, 0), new Vector2Int(6, 0),
        };

        // Private 5-square home stretch lanes (progress 51..55).
        public static readonly Vector2Int[][] HomeLaneCoords =
        {
            new[] { new Vector2Int(7, 1), new Vector2Int(7, 2), new Vector2Int(7, 3), new Vector2Int(7, 4), new Vector2Int(7, 5) },     // RED
            new[] { new Vector2Int(1, 7), new Vector2Int(2, 7), new Vector2Int(3, 7), new Vector2Int(4, 7), new Vector2Int(5, 7) },     // GREEN
            new[] { new Vector2Int(7, 13), new Vector2Int(7, 12), new Vector2Int(7, 11), new Vector2Int(7, 10), new Vector2Int(7, 9) }, // YELLOW
            new[] { new Vector2Int(13, 7), new Vector2Int(12, 7), new Vector2Int(11, 7), new Vector2Int(10, 7), new Vector2Int(9, 7) }, // BLUE
        };

        // 4 base yard slots per seat (progress == -1).
        public static readonly Vector2Int[][] BaseSlotCoords =
        {
            new[] { new Vector2Int(2, 2), new Vector2Int(2, 3), new Vector2Int(3, 2), new Vector2Int(3, 3) },         // RED (top-left)
            new[] { new Vector2Int(2, 11), new Vector2Int(2, 12), new Vector2Int(3, 11), new Vector2Int(3, 12) },     // GREEN (top-right)
            new[] { new Vector2Int(11, 11), new Vector2Int(11, 12), new Vector2Int(12, 11), new Vector2Int(12, 12) }, // YELLOW (bottom-right)
            new[] { new Vector2Int(11, 2), new Vector2Int(11, 3), new Vector2Int(12, 2), new Vector2Int(12, 3) },     // BLUE (bottom-left)
        };

        public static readonly Vector2Int[] HomeFinishCoords =
        {
            new Vector2Int(7, 6), // RED
            new Vector2Int(6, 7), // GREEN
            new Vector2Int(7, 8), // YELLOW
            new Vector2Int(8, 7), // BLUE
        };

        /// <summary>Converts grid [row, col] (0..14, fractional allowed for yard centers) to centered Unity world space (X, Y, Z).</summary>
        public static Vector3 GridToWorld(float row, float col, float y = BoardSurfaceY)
        {
            float half = (GridSize - 1) * 0.5f;
            float x = (col - half) * CellSize;
            float z = (half - row) * CellSize;
            return new Vector3(x, y, z);
        }

        public static Vector2Int TokenToGrid(int seat, int tokenId, int progress)
        {
            int clampedSeat = Mathf.Clamp(seat, 0, 3);
            if (progress <= -1)
            {
                var slots = BaseSlotCoords[clampedSeat];
                return slots[Mathf.Abs(tokenId) % slots.Length];
            }
            if (progress >= 56)
            {
                return HomeFinishCoords[clampedSeat];
            }
            if (progress >= 51)
            {
                return HomeLaneCoords[clampedSeat][progress - 51];
            }
            int globalCell = (SeatStartCell[clampedSeat] + progress) % 52;
            return OuterLoopCoords[globalCell];
        }

        public static Vector3 TokenToWorld(int seat, int tokenId, int progress, float y = BoardSurfaceY)
        {
            var g = TokenToGrid(seat, tokenId, progress);
            return GridToWorld(g.x, g.y, y);
        }

        /// <summary>Returns ordered world waypoints for hop-by-hop token animation.</summary>
        public static List<Vector3> BuildMovePath(int seat, int tokenId, int fromProgress, int toProgress, float y = BoardSurfaceY)
        {
            var path = new List<Vector3>();
            if (fromProgress < 0 && toProgress >= 0)
            {
                path.Add(TokenToWorld(seat, tokenId, 0, y));
                for (int p = 1; p <= toProgress; p++)
                {
                    path.Add(TokenToWorld(seat, tokenId, p, y));
                }
                return path;
            }
            int step = toProgress >= fromProgress ? 1 : -1;
            for (int p = fromProgress + step; p != toProgress + step; p += step)
            {
                path.Add(TokenToWorld(seat, tokenId, p, y));
            }
            return path;
        }
    }
}
