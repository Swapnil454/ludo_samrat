using System.Collections.Generic;
using UnityEngine;

namespace MobileLudo.Visuals
{
    /// <summary>
    /// Procedural smooth high-craft mesh library (zero external assets, fewer draw calls on mobile):
    /// - Lathe-turned luxury royal pawn (single seamless curved mesh!)
    /// - Rounded beveled board tile / slab (eliminates harsh 90-degree cube edges)
    /// - Crisp triangular home-center wedge
    /// - Smooth beveled die body
    /// </summary>
    public static class MeshFactory
    {
        private static Mesh _pawnMesh;
        private static Mesh _tileMesh;
        private static Mesh _dieMesh;
        private static Mesh _wedgeMesh;

        public static Mesh RoyalPawnMesh
        {
            get
            {
                if (_pawnMesh != null) return _pawnMesh;
                // Silky chess-inspired silhouette profile (radius, height)
                Vector2[] profile =
                {
                    new Vector2(0.00f, 0.00f),
                    new Vector2(0.36f, 0.00f),
                    new Vector2(0.38f, 0.04f),
                    new Vector2(0.35f, 0.11f),
                    new Vector2(0.29f, 0.16f),
                    new Vector2(0.31f, 0.21f),
                    new Vector2(0.24f, 0.26f),
                    new Vector2(0.18f, 0.42f),
                    new Vector2(0.14f, 0.57f),
                    new Vector2(0.24f, 0.62f),
                    new Vector2(0.26f, 0.66f),
                    new Vector2(0.19f, 0.70f),
                    new Vector2(0.14f, 0.73f),
                    new Vector2(0.21f, 0.79f),
                    new Vector2(0.24f, 0.87f),
                    new Vector2(0.21f, 0.96f),
                    new Vector2(0.12f, 1.03f),
                    new Vector2(0.05f, 1.06f),
                    new Vector2(0.07f, 1.11f),
                    new Vector2(0.04f, 1.15f),
                    new Vector2(0.00f, 1.16f),
                };
                _pawnMesh = BuildLathe("RoyalPawnMesh", profile, 28);
                return _pawnMesh;
            }
        }

        public static Mesh BeveledTileMesh
        {
            get
            {
                if (_tileMesh != null) return _tileMesh;
                _tileMesh = BuildChamferedBox("BeveledTileMesh", new Vector3(0.93f, 0.12f, 0.93f), 0.09f);
                return _tileMesh;
            }
        }

        public static Mesh BeveledDieMesh
        {
            get
            {
                if (_dieMesh != null) return _dieMesh;
                _dieMesh = BuildRoundedCube("BeveledDieMesh", 1.20f, 0.19f);
                return _dieMesh;
            }
        }

        public static Mesh CenterWedgeMesh
        {
            get
            {
                if (_wedgeMesh != null) return _wedgeMesh;
                _wedgeMesh = BuildTriangleWedge("CenterWedgeMesh", 1.38f, 0.12f);
                return _wedgeMesh;
            }
        }

        private static Mesh BuildLathe(string name, Vector2[] profile, int segments)
        {
            var verts = new List<Vector3>();
            var norms = new List<Vector3>();
            var uvs = new List<Vector2>();
            var tris = new List<int>();

            int rows = profile.Length;
            // Compute smooth 2D profile normals
            var pNorms = new Vector2[rows];
            for (int r = 0; r < rows; r++)
            {
                Vector2 prev = profile[Mathf.Max(0, r - 1)];
                Vector2 next = profile[Mathf.Min(rows - 1, r + 1)];
                Vector2 tangent = (next - prev).normalized;
                pNorms[r] = new Vector2(tangent.y, -tangent.x).normalized;
                if (pNorms[r].sqrMagnitude < 0.001f) pNorms[r] = Vector2.up;
            }

            for (int r = 0; r < rows; r++)
            {
                float rad = profile[r].x;
                float y = profile[r].y;
                for (int s = 0; s <= segments; s++)
                {
                    float u = (float)s / segments;
                    float ang = u * Mathf.PI * 2f;
                    float ca = Mathf.Cos(ang);
                    float sa = Mathf.Sin(ang);
                    verts.Add(new Vector3(ca * rad, y, sa * rad));
                    var n = new Vector3(ca * pNorms[r].x, pNorms[r].y, sa * pNorms[r].x).normalized;
                    norms.Add(n);
                    uvs.Add(new Vector2(u, (float)r / (rows - 1)));
                }
            }

            int stride = segments + 1;
            for (int r = 0; r < rows - 1; r++)
            {
                for (int s = 0; s < segments; s++)
                {
                    int i0 = r * stride + s;
                    int i1 = i0 + 1;
                    int i2 = i0 + stride;
                    int i3 = i2 + 1;
                    // Outward winding verified in Unity LH coordinates (+Y x +Z = +X)
                    tris.Add(i0); tris.Add(i2); tris.Add(i1);
                    tris.Add(i1); tris.Add(i2); tris.Add(i3);
                }
            }

            var mesh = new Mesh { name = name };
            mesh.SetVertices(verts);
            mesh.SetUVs(0, uvs);
            mesh.SetTriangles(tris, 0);
            mesh.RecalculateNormals();
            mesh.RecalculateBounds();
            return mesh;
        }

        private static Mesh BuildChamferedBox(string name, Vector3 size, float bevel)
        {
            float hx = size.x * 0.5f;
            float hy = size.y * 0.5f;
            float hz = size.z * 0.5f;
            float ix = hx - bevel;
            float iz = hz - bevel;
            float iy = hy - bevel * 0.45f;

            // Octagonal chamfered profile extruded vertically with beveled top & bottom caps
            Vector3[] topOuter =
            {
                new Vector3(-ix, iy,  hz), new Vector3( ix, iy,  hz),
                new Vector3( hx, iy,  iz), new Vector3( hx, iy, -iz),
                new Vector3( ix, iy, -hz), new Vector3(-ix, iy, -hz),
                new Vector3(-hx, iy, -iz), new Vector3(-hx, iy,  iz),
            };
            Vector3[] topInner = new Vector3[8];
            Vector3[] botOuter = new Vector3[8];
            for (int i = 0; i < 8; i++)
            {
                topInner[i] = new Vector3(topOuter[i].x * 0.90f, hy, topOuter[i].z * 0.90f);
                botOuter[i] = new Vector3(topOuter[i].x, -hy, topOuter[i].z);
            }

            var verts = new List<Vector3>();
            var tris = new List<int>();

            void AddQuad(Vector3 a, Vector3 b, Vector3 c, Vector3 d)
            {
                int i = verts.Count;
                verts.Add(a); verts.Add(b); verts.Add(c); verts.Add(d);
                tris.Add(i); tris.Add(i + 1); tris.Add(i + 2);
                tris.Add(i); tris.Add(i + 2); tris.Add(i + 3);
            }

            // Sides + beveled top collar (outward winding)
            for (int i = 0; i < 8; i++)
            {
                int next = (i + 1) % 8;
                AddQuad(botOuter[i], botOuter[next], topOuter[next], topOuter[i]);
                AddQuad(topOuter[i], topOuter[next], topInner[next], topInner[i]);
            }

            // Flat top cap fan facing +Y
            int centerIdx = verts.Count;
            verts.Add(new Vector3(0f, hy, 0f));
            int ringStart = verts.Count;
            for (int i = 0; i < 8; i++) verts.Add(topInner[i]);
            for (int i = 0; i < 8; i++)
            {
                int next = (i + 1) % 8;
                tris.Add(centerIdx); tris.Add(ringStart + i); tris.Add(ringStart + next);
            }

            var mesh = new Mesh { name = name };
            mesh.SetVertices(verts);
            mesh.SetTriangles(tris, 0);
            mesh.RecalculateNormals();
            mesh.RecalculateBounds();
            return mesh;
        }

        private static Mesh BuildRoundedCube(string name, float size, float radius)
        {
            const int div = 8;
            var verts = new List<Vector3>();
            var norms = new List<Vector3>();
            var tris = new List<int>();
            float half = size * 0.5f;
            float inner = half - radius;

            Vector3[] faces = { Vector3.up, Vector3.down, Vector3.forward, Vector3.back, Vector3.right, Vector3.left };
            Vector3[] ups = { Vector3.forward, Vector3.back, Vector3.up, Vector3.up, Vector3.up, Vector3.up };

            for (int f = 0; f < 6; f++)
            {
                Vector3 n = faces[f];
                Vector3 u = Vector3.Cross(ups[f], n).normalized;
                Vector3 v = ups[f];
                int baseIdx = verts.Count;

                for (int y = 0; y <= div; y++)
                {
                    float fy = (y / (float)div) * 2f - 1f;
                    for (int x = 0; x <= div; x++)
                    {
                        float fx = (x / (float)div) * 2f - 1f;
                        Vector3 raw = n * half + u * (fx * half) + v * (fy * half);
                        Vector3 clamped = new Vector3(
                            Mathf.Clamp(raw.x, -inner, inner),
                            Mathf.Clamp(raw.y, -inner, inner),
                            Mathf.Clamp(raw.z, -inner, inner));
                        Vector3 diff = (raw - clamped);
                        Vector3 pos = diff.sqrMagnitude > 0.00001f ? clamped + diff.normalized * radius : raw;
                        Vector3 smoothN = diff.sqrMagnitude > 0.00001f ? diff.normalized : n;
                        verts.Add(pos);
                        norms.Add(smoothN);
                    }
                }
                int stride = div + 1;
                for (int y = 0; y < div; y++)
                {
                    for (int x = 0; x < div; x++)
                    {
                        int i0 = baseIdx + y * stride + x;
                        tris.Add(i0); tris.Add(i0 + stride); tris.Add(i0 + 1);
                        tris.Add(i0 + 1); tris.Add(i0 + stride); tris.Add(i0 + stride + 1);
                    }
                }
            }

            // Ensure normals point outward from center
            for (int i = 0; i < verts.Count; i++)
            {
                if (Vector3.Dot(norms[i], verts[i]) < 0f) norms[i] = -norms[i];
            }
            // Flip winding if needed
            for (int i = 0; i < tris.Count; i += 3)
            {
                Vector3 a = verts[tris[i]], b = verts[tris[i + 1]], c = verts[tris[i + 2]];
                Vector3 fn = Vector3.Cross(b - a, c - a);
                if (Vector3.Dot(fn, a + b + c) < 0f)
                {
                    (tris[i + 1], tris[i + 2]) = (tris[i + 2], tris[i + 1]);
                }
            }

            var mesh = new Mesh { name = name };
            mesh.SetVertices(verts);
            mesh.SetNormals(norms);
            mesh.SetTriangles(tris, 0);
            mesh.RecalculateBounds();
            return mesh;
        }

        private static Mesh BuildTriangleWedge(string name, float halfSpan, float height)
        {
            // Right triangle pointing toward (0,0,0) along +Z side
            Vector3 p0 = new Vector3(0f, height, 0f);
            Vector3 p1 = new Vector3(-halfSpan, height, halfSpan);
            Vector3 p2 = new Vector3(halfSpan, height, halfSpan);
            Vector3 b0 = new Vector3(0f, 0f, 0f);
            Vector3 b1 = new Vector3(-halfSpan, 0f, halfSpan);
            Vector3 b2 = new Vector3(halfSpan, 0f, halfSpan);

            var verts = new[]
            {
                p0, p1, p2,
                b1, p1, p2, b1, p2, b2,
                b0, p0, p1, b0, p1, b1,
                b2, p2, p0, b2, p0, b0,
            };
            var tris = new int[verts.Length];
            for (int i = 0; i < tris.Length; i++) tris[i] = i;

            var mesh = new Mesh { name = name };
            mesh.SetVertices(verts);
            mesh.SetTriangles(tris, 0);
            mesh.RecalculateNormals();
            mesh.RecalculateBounds();
            return mesh;
        }
    }
}
