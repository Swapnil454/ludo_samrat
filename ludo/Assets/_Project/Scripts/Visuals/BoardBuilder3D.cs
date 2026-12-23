using MobileLudo.Core;
using UnityEngine;

namespace MobileLudo.Visuals
{
    /// <summary>
    /// Museum-grade URP PBR Royal Walnut, Dark Marble & Brushed Gold 3D Ludo Board.
    /// Uses smooth beveled tiles, authentic 4-color triangular center wedges,
    /// matte-satin anti-glare tabletop, cream radial yard cushions, 8-point gold stars,
    /// and a sleek hollow glowing turn frame.
    /// </summary>
    public class BoardBuilder3D : MonoBehaviour
    {
        private GameObject _boardRoot;
        private GameObject _turnFrame;
        private Material _turnFrameMat;

        private static readonly Vector2Int[] YardCorners =
        {
            new Vector2Int(0, 0),   // RED (top-left)
            new Vector2Int(0, 9),   // GREEN (top-right)
            new Vector2Int(9, 9),   // YELLOW (bottom-right)
            new Vector2Int(9, 0),   // BLUE (bottom-left)
        };

        private static readonly Color[] RichSeatColors =
        {
            new Color(0.84f, 0.14f, 0.21f), // Royal Ruby
            new Color(0.08f, 0.60f, 0.36f), // Deep Emerald
            new Color(0.94f, 0.70f, 0.12f), // Imperial Amber
            new Color(0.13f, 0.40f, 0.88f), // Sapphire Blue
        };

        public void BuildBoard()
        {
            if (_boardRoot != null) Destroy(_boardRoot);

            _boardRoot = new GameObject("RoyalBoard3D");
            _boardRoot.transform.SetParent(transform, false);

            // Matte-satin marble table (low smoothness eliminates distracting glare blobs!)
            var tableMat = MaterialFactory.CreatePBR("DarkMarbleTable", Color.white, 0.24f, 0.04f, null, MaterialFactory.DarkMarbleTexture, new Vector2(2.6f, 2.6f));
            var woodMat = MaterialFactory.CreatePBR("WalnutFrame", Color.white, 0.56f, 0.08f, null, MaterialFactory.WalnutWoodTexture, new Vector2(2f, 2f));
            var goldMat = MaterialFactory.CreatePBR("BrushedGold", new Color(0.95f, 0.75f, 0.28f), 0.84f, 0.92f);
            var goldGlowMat = MaterialFactory.CreatePBR("GoldTrimGlow", new Color(1f, 0.79f, 0.32f), 0.88f, 0.90f, new Color(0.42f, 0.28f, 0.06f));
            var ivoryMat = MaterialFactory.CreatePBR("IvoryMarbleTile", Color.white, 0.54f, 0.03f, null, MaterialFactory.IvoryTileTexture);
            var cushionMat = MaterialFactory.CreatePBR("CreamYardCushion", Color.white, 0.38f, 0.02f, null, MaterialFactory.CreamCushionTexture);
            var darkGrooveMat = MaterialFactory.CreatePBR("SlateGroove", new Color(0.06f, 0.08f, 0.13f), 0.35f, 0.08f);

            // Seamless dark marble tabletop
            RemoveCollider(CreateBox("TableSurface", new Vector3(0f, -0.62f, 0f), new Vector3(68f, 0.4f, 68f), tableMat));

            // Stepped walnut cabinet frame + brushed-gold fillets
            RemoveCollider(CreateBox("CabinetLower", new Vector3(0f, -0.26f, 0f), new Vector3(17.15f, 0.38f, 17.15f), woodMat));
            RemoveCollider(CreateBox("GoldRailLower", new Vector3(0f, -0.02f, 0f), new Vector3(16.68f, 0.11f, 16.68f), goldMat));
            RemoveCollider(CreateBox("BoardCabinet", new Vector3(0f, 0.06f, 0f), new Vector3(16.32f, 0.30f, 16.32f), woodMat));
            RemoveCollider(CreateBox("GoldInnerFrame", new Vector3(0f, 0.20f, 0f), new Vector3(15.56f, 0.14f, 15.56f), goldGlowMat));
            RemoveCollider(CreateBox("TileBed", new Vector3(0f, 0.21f, 0f), new Vector3(15.08f, 0.12f, 15.08f), darkGrooveMat));

            // 4 ornamental brass corner finials + cabinet rail brass studs
            const float cornerDist = 8.02f;
            Vector3[] corners =
            {
                new Vector3(-cornerDist, 0.32f, -cornerDist),
                new Vector3(cornerDist, 0.32f, -cornerDist),
                new Vector3(cornerDist, 0.32f, cornerDist),
                new Vector3(-cornerDist, 0.32f, cornerDist),
            };
            for (int i = 0; i < corners.Length; i++)
            {
                var cap = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
                cap.name = $"CornerBrass_{i}";
                cap.transform.SetParent(_boardRoot.transform, false);
                cap.transform.position = corners[i];
                cap.transform.localScale = new Vector3(0.98f, 0.16f, 0.98f);
                cap.GetComponent<Renderer>().sharedMaterial = goldMat;
                RemoveCollider(cap);

                var jewel = GameObject.CreatePrimitive(PrimitiveType.Sphere);
                jewel.name = $"CornerJewel_{i}";
                jewel.transform.SetParent(_boardRoot.transform, false);
                jewel.transform.position = corners[i] + Vector3.up * 0.18f;
                jewel.transform.localScale = new Vector3(0.46f, 0.24f, 0.46f);
                jewel.GetComponent<Renderer>().sharedMaterial = goldGlowMat;
                RemoveCollider(jewel);
            }

            // Evenly spaced decorative gold rivets along the walnut frame edges
            for (int s = -6; s <= 6; s += 2)
            {
                float offset = s * 1.1f;
                Vector3[] studPos =
                {
                    new Vector3(offset, 0.28f,  7.98f),
                    new Vector3(offset, 0.28f, -7.98f),
                    new Vector3( 7.98f, 0.28f, offset),
                    new Vector3(-7.98f, 0.28f, offset),
                };
                foreach (var sp in studPos)
                {
                    var stud = GameObject.CreatePrimitive(PrimitiveType.Sphere);
                    stud.name = "BrassStud";
                    stud.transform.SetParent(_boardRoot.transform, false);
                    stud.transform.position = sp;
                    stud.transform.localScale = new Vector3(0.18f, 0.08f, 0.18f);
                    stud.GetComponent<Renderer>().sharedMaterial = goldMat;
                    RemoveCollider(stud);
                }
            }

            // 52 smooth beveled outer-loop tiles + ornate 8-point gold stars
            for (int i = 0; i < LudoBoardLayout.OuterLoopCoords.Length; i++)
            {
                var g = LudoBoardLayout.OuterLoopCoords[i];
                int startSeat = System.Array.IndexOf(LudoBoardLayout.SeatStartCell, i);
                bool isSafe = LudoBoardLayout.SafeCells.Contains(i);

                Material tileMat = startSeat >= 0
                    ? MaterialFactory.CreatePBR($"StartTile_{startSeat}", RichSeatColors[startSeat], 0.56f, 0.10f, null, MaterialFactory.IvoryTileTexture)
                    : ivoryMat;

                var pos = LudoBoardLayout.GridToWorld(g.x, g.y, 0.26f);
                CreateBeveledTile($"Outer_{i}", pos, tileMat);

                if (isSafe)
                {
                    BuildEightPointStar(pos + Vector3.up * 0.068f, startSeat >= 0 ? goldGlowMat : goldMat, $"SafeStar_{i}");
                }
            }

            // 4 private home lanes + luxury yards + satin cream cushions + podium slots
            for (int seat = 0; seat < 4; seat++)
            {
                var color = RichSeatColors[seat];
                var seatMat = MaterialFactory.CreatePBR($"SeatMat_{seat}", color, 0.52f, 0.12f);
                var lane = LudoBoardLayout.HomeLaneCoords[seat];

                for (int i = 0; i < lane.Length; i++)
                {
                    var pos = LudoBoardLayout.GridToWorld(lane[i].x, lane[i].y, 0.26f);
                    CreateBeveledTile($"Lane_{seat}_{i}", pos, seatMat);

                    var inlay = CreateBox($"LaneInlay_{seat}_{i}", pos + Vector3.up * 0.068f, new Vector3(0.22f, 0.02f, 0.22f), goldMat);
                    inlay.transform.rotation = Quaternion.Euler(0f, 45f, 0f);
                    RemoveCollider(inlay);
                }

                var c = YardCorners[seat];
                var yardCenter = LudoBoardLayout.GridToWorld(c.x + 2.5f, c.y + 2.5f, 0.27f);
                RemoveCollider(CreateBox($"Yard_{seat}", yardCenter, new Vector3(5.82f, 0.13f, 5.82f), seatMat));
                RemoveCollider(CreateBox($"YardGoldLip_{seat}", yardCenter + Vector3.up * 0.03f, new Vector3(4.32f, 0.09f, 4.32f), goldMat));
                RemoveCollider(CreateBox($"YardInner_{seat}", yardCenter + Vector3.up * 0.055f, new Vector3(4.06f, 0.09f, 4.06f), cushionMat));

                var slots = LudoBoardLayout.BaseSlotCoords[seat];
                for (int t = 0; t < slots.Length; t++)
                {
                    var sp = LudoBoardLayout.GridToWorld(slots[t].x, slots[t].y, 0.35f);
                    var outerRing = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
                    outerRing.name = $"SlotOuter_{seat}_{t}";
                    outerRing.transform.SetParent(_boardRoot.transform, false);
                    outerRing.transform.position = sp;
                    outerRing.transform.localScale = new Vector3(0.86f, 0.04f, 0.86f);
                    outerRing.GetComponent<Renderer>().sharedMaterial = goldMat;
                    RemoveCollider(outerRing);

                    var innerPad = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
                    innerPad.name = $"SlotPad_{seat}_{t}";
                    innerPad.transform.SetParent(_boardRoot.transform, false);
                    innerPad.transform.position = sp + Vector3.up * 0.02f;
                    innerPad.transform.localScale = new Vector3(0.70f, 0.03f, 0.70f);
                    innerPad.GetComponent<Renderer>().sharedMaterial = seatMat;
                    RemoveCollider(innerPad);
                }
            }

            // Authentic 4-Color Triangular Center Home Wedges + Gold Altar Rim
            RemoveCollider(CreateBox("HomeBaseGold", new Vector3(0f, 0.27f, 0f), new Vector3(2.96f, 0.15f, 2.96f), goldGlowMat));
            float[] wedgeYaws = { 270f, 0f, 90f, 180f }; // 0 RED(left), 1 GREEN(top), 2 YELLOW(right), 3 BLUE(bottom)
            for (int seat = 0; seat < 4; seat++)
            {
                var wedgeGo = new GameObject($"HomeWedge_{seat}");
                wedgeGo.transform.SetParent(_boardRoot.transform, false);
                wedgeGo.transform.position = new Vector3(0f, 0.31f, 0f);
                wedgeGo.transform.rotation = Quaternion.Euler(0f, wedgeYaws[seat], 0f);
                wedgeGo.AddComponent<MeshFilter>().sharedMesh = MeshFactory.CenterWedgeMesh;
                wedgeGo.AddComponent<MeshRenderer>().sharedMaterial = MaterialFactory.CreatePBR($"WedgeMat_{seat}", RichSeatColors[seat], 0.62f, 0.16f);
            }

            // Sleek circular royal dice pedestal ring at center
            var altarRing = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
            altarRing.name = "DiceAltarRing";
            altarRing.transform.SetParent(_boardRoot.transform, false);
            altarRing.transform.position = new Vector3(0f, 0.41f, 0f);
            altarRing.transform.localScale = new Vector3(1.92f, 0.045f, 1.92f);
            altarRing.GetComponent<Renderer>().sharedMaterial = goldMat;
            RemoveCollider(altarRing);

            var altarPad = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
            altarPad.name = "DiceAltarVelvet";
            altarPad.transform.SetParent(_boardRoot.transform, false);
            altarPad.transform.position = new Vector3(0f, 0.435f, 0f);
            altarPad.transform.localScale = new Vector3(1.66f, 0.03f, 1.66f);
            altarPad.GetComponent<Renderer>().sharedMaterial = darkGrooveMat;
            RemoveCollider(altarPad);

            BuildTurnFrame();
            BuildAmbientGoldMotes();
        }

        private void CreateBeveledTile(string name, Vector3 pos, Material mat)
        {
            var go = new GameObject(name);
            go.transform.SetParent(_boardRoot.transform, false);
            go.transform.position = pos;
            go.AddComponent<MeshFilter>().sharedMesh = MeshFactory.BeveledTileMesh;
            go.AddComponent<MeshRenderer>().sharedMaterial = mat;
        }

        private void BuildEightPointStar(Vector3 pos, Material mat, string name)
        {
            var star = new GameObject(name);
            star.transform.SetParent(_boardRoot.transform, false);
            star.transform.position = pos;

            var sq1 = GameObject.CreatePrimitive(PrimitiveType.Cube);
            sq1.transform.SetParent(star.transform, false);
            sq1.transform.localScale = new Vector3(0.40f, 0.025f, 0.40f);
            sq1.GetComponent<Renderer>().sharedMaterial = mat;
            RemoveCollider(sq1);

            var sq2 = GameObject.CreatePrimitive(PrimitiveType.Cube);
            sq2.transform.SetParent(star.transform, false);
            sq2.transform.localRotation = Quaternion.Euler(0f, 45f, 0f);
            sq2.transform.localScale = new Vector3(0.40f, 0.025f, 0.40f);
            sq2.GetComponent<Renderer>().sharedMaterial = mat;
            RemoveCollider(sq2);
        }

        private void BuildTurnFrame()
        {
            _turnFrameMat = MaterialFactory.CreatePBR("TurnFrameGlow", Color.yellow, 0.9f, 0.1f, Color.yellow * 2.8f);
            _turnFrame = new GameObject("TurnFrameBeacon");
            _turnFrame.transform.SetParent(_boardRoot.transform, false);

            const float half = 2.98f;
            const float thickness = 0.15f;
            const float length = half * 2f + thickness;

            AddBar(_turnFrame.transform, new Vector3(0f, 0f, half), new Vector3(length, 0.09f, thickness));
            AddBar(_turnFrame.transform, new Vector3(0f, 0f, -half), new Vector3(length, 0.09f, thickness));
            AddBar(_turnFrame.transform, new Vector3(half, 0f, 0f), new Vector3(thickness, 0.09f, length));
            AddBar(_turnFrame.transform, new Vector3(-half, 0f, 0f), new Vector3(thickness, 0.09f, length));
            _turnFrame.SetActive(false);
        }

        private void AddBar(Transform parent, Vector3 localPos, Vector3 scale)
        {
            var bar = GameObject.CreatePrimitive(PrimitiveType.Cube);
            bar.transform.SetParent(parent, false);
            bar.transform.localPosition = localPos;
            bar.transform.localScale = scale;
            bar.GetComponent<Renderer>().sharedMaterial = _turnFrameMat;
            RemoveCollider(bar);
        }

        private void BuildAmbientGoldMotes()
        {
            var go = new GameObject("AmbientGoldDust");
            go.transform.SetParent(_boardRoot.transform, false);
            go.transform.position = new Vector3(0f, 2.5f, 0f);

            var ps = go.AddComponent<ParticleSystem>();
            var main = ps.main;
            main.loop = true;
            main.startLifetime = new ParticleSystem.MinMaxCurve(4f, 8f);
            main.startSpeed = new ParticleSystem.MinMaxCurve(0.06f, 0.20f);
            main.startSize = new ParticleSystem.MinMaxCurve(0.07f, 0.15f);
            main.startColor = new Color(1f, 0.84f, 0.42f, 0.38f);
            main.maxParticles = 38;

            var emission = ps.emission;
            emission.rateOverTime = 5f;

            var shape = ps.shape;
            shape.shapeType = ParticleSystemShapeType.Box;
            shape.scale = new Vector3(17f, 4f, 17f);

            go.GetComponent<ParticleSystemRenderer>().material =
                MaterialFactory.CreateAdditiveGlow("GoldDustGlow", new Color(1f, 0.84f, 0.35f, 0.50f));
        }

        private void Update()
        {
            if (_turnFrame != null && _turnFrame.activeSelf)
            {
                float pulse = 0.5f - 0.5f * Mathf.Cos(Time.time * 4.2f);
                var p = _turnFrame.transform.position;
                _turnFrame.transform.position = new Vector3(p.x, 0.38f + pulse * 0.06f, p.z);
                float scale = 1.0f + pulse * 0.018f;
                _turnFrame.transform.localScale = new Vector3(scale, 1f, scale);
            }
        }

        public void SetActiveTurnSeat(int seat)
        {
            if (_turnFrame == null) return;
            int clamped = Mathf.Clamp(seat, 0, 3);
            var c = YardCorners[clamped];
            _turnFrame.transform.position = LudoBoardLayout.GridToWorld(c.x + 2.5f, c.y + 2.5f, 0.40f);
            var color = RichSeatColors[clamped];
            if (_turnFrameMat.HasProperty("_BaseColor")) _turnFrameMat.SetColor("_BaseColor", color);
            if (_turnFrameMat.HasProperty("_EmissionColor")) _turnFrameMat.SetColor("_EmissionColor", color * 2.8f);
            _turnFrame.SetActive(true);
        }

        private GameObject CreateBox(string name, Vector3 pos, Vector3 scale, Material mat)
        {
            var go = GameObject.CreatePrimitive(PrimitiveType.Cube);
            go.name = name;
            go.transform.SetParent(_boardRoot.transform, false);
            go.transform.position = pos;
            go.transform.localScale = scale;
            go.GetComponent<Renderer>().sharedMaterial = mat;
            return go;
        }

        private static void RemoveCollider(GameObject go)
        {
            var col = go.GetComponent<Collider>();
            if (col != null) Destroy(col);
        }
    }
}
