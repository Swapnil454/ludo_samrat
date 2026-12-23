using UnityEngine;

namespace MobileLudo.Visuals
{
    /// <summary>
    /// Refined luxury procedural URP PBR texture & material factory.
    /// Tuned for rich velvet-satin contrast with zero harsh light-glare hotspots.
    /// </summary>
    public static class MaterialFactory
    {
        private static Shader _litShader;
        private static Shader _particleShader;
        private static Texture2D _glowTex;
        private static Texture2D _woodTex;
        private static Texture2D _marbleTex;
        private static Texture2D _ivoryTex;
        private static Texture2D _cushionTex;

        private static Shader LitShader =>
            _litShader ??= Shader.Find("Universal Render Pipeline/Lit")
                ?? Shader.Find("Standard")
                ?? Shader.Find("Sprites/Default");

        private static Shader ParticleShader =>
            _particleShader ??= Shader.Find("Universal Render Pipeline/Particles/Unlit")
                ?? Shader.Find("Particles/Standard Unlit")
                ?? Shader.Find("Sprites/Default");

        public static Texture2D SoftGlowTexture
        {
            get
            {
                if (_glowTex != null) return _glowTex;
                const int size = 64;
                _glowTex = new Texture2D(size, size, TextureFormat.RGBA32, false);
                _glowTex.wrapMode = TextureWrapMode.Clamp;
                float center = (size - 1) * 0.5f;
                for (int y = 0; y < size; y++)
                {
                    for (int x = 0; x < size; x++)
                    {
                        float dx = (x - center) / center;
                        float dy = (y - center) / center;
                        float d = Mathf.Sqrt(dx * dx + dy * dy);
                        float a = Mathf.Clamp01(1f - d);
                        a = a * a * a;
                        _glowTex.SetPixel(x, y, new Color(1f, 1f, 1f, a));
                    }
                }
                _glowTex.Apply();
                return _glowTex;
            }
        }

        public static Texture2D WalnutWoodTexture
        {
            get
            {
                if (_woodTex != null) return _woodTex;
                const int w = 256, h = 256;
                _woodTex = new Texture2D(w, h, TextureFormat.RGBA32, true);
                var baseDark = new Color(0.10f, 0.052f, 0.028f);
                var baseLight = new Color(0.25f, 0.135f, 0.068f);
                for (int y = 0; y < h; y++)
                {
                    for (int x = 0; x < w; x++)
                    {
                        float nx = x / (float)w;
                        float ny = y / (float)h;
                        float n = Mathf.PerlinNoise(nx * 5f, ny * 2.2f);
                        float ring = Mathf.Sin((ny * 24f + n * 4.8f) * Mathf.PI) * 0.5f + 0.5f;
                        float fine = Mathf.PerlinNoise(nx * 36f, ny * 7f) * 0.22f;
                        _woodTex.SetPixel(x, y, Color.Lerp(baseDark, baseLight, Mathf.Clamp01(ring * 0.76f + fine)));
                    }
                }
                _woodTex.Apply(true, false);
                _woodTex.filterMode = FilterMode.Trilinear;
                return _woodTex;
            }
        }

        public static Texture2D DarkMarbleTexture
        {
            get
            {
                if (_marbleTex != null) return _marbleTex;
                const int size = 512;
                _marbleTex = new Texture2D(size, size, TextureFormat.RGBA32, true);
                var deep = new Color(0.045f, 0.065f, 0.11f);
                var mid = new Color(0.082f, 0.118f, 0.188f);
                var veinGold = new Color(0.46f, 0.36f, 0.19f);
                for (int y = 0; y < size; y++)
                {
                    for (int x = 0; x < size; x++)
                    {
                        float nx = x / (float)size;
                        float ny = y / (float)size;
                        float fbm = Mathf.PerlinNoise(nx * 3.5f, ny * 3.5f) * 0.56f
                                  + Mathf.PerlinNoise(nx * 7.5f, ny * 7.5f) * 0.28f
                                  + Mathf.PerlinNoise(nx * 16f, ny * 16f) * 0.16f;
                        var c = Color.Lerp(deep, mid, fbm);
                        // Smooth anti-aliased thin gold mineral veins
                        float wave = Mathf.Abs(Mathf.Sin((nx * 3.2f + ny * 2.1f + fbm * 2.4f) * Mathf.PI));
                        float veinMask = Mathf.SmoothStep(0.055f, 0.0f, wave);
                        c = Color.Lerp(c, veinGold, veinMask * 0.55f);
                        _marbleTex.SetPixel(x, y, c);
                    }
                }
                _marbleTex.Apply(true, false);
                _marbleTex.filterMode = FilterMode.Trilinear;
                return _marbleTex;
            }
        }

        public static Texture2D IvoryTileTexture
        {
            get
            {
                if (_ivoryTex != null) return _ivoryTex;
                const int size = 128;
                _ivoryTex = new Texture2D(size, size, TextureFormat.RGBA32, true);
                var warm = new Color(0.95f, 0.91f, 0.84f);
                var cream = new Color(0.88f, 0.83f, 0.74f);
                var rim = new Color(0.75f, 0.60f, 0.32f);
                for (int y = 0; y < size; y++)
                {
                    for (int x = 0; x < size; x++)
                    {
                        float nx = x / (float)size;
                        float ny = y / (float)size;
                        float n = Mathf.PerlinNoise(nx * 4.5f, ny * 4.5f);
                        var c = Color.Lerp(cream, warm, n);
                        if (x < 3 || y < 3 || x >= size - 3 || y >= size - 3)
                        {
                            c = Color.Lerp(c, rim, 0.52f);
                        }
                        _ivoryTex.SetPixel(x, y, c);
                    }
                }
                _ivoryTex.Apply(true, false);
                _ivoryTex.filterMode = FilterMode.Trilinear;
                return _ivoryTex;
            }
        }

        public static Texture2D CreamCushionTexture
        {
            get
            {
                if (_cushionTex != null) return _cushionTex;
                const int size = 256;
                _cushionTex = new Texture2D(size, size, TextureFormat.RGBA32, true);
                var centerCol = new Color(0.97f, 0.94f, 0.88f);
                var edgeCol = new Color(0.87f, 0.81f, 0.72f);
                for (int y = 0; y < size; y++)
                {
                    for (int x = 0; x < size; x++)
                    {
                        float dx = (x / (float)(size - 1)) * 2f - 1f;
                        float dy = (y / (float)(size - 1)) * 2f - 1f;
                        float r = Mathf.Clamp01(Mathf.Sqrt(dx * dx + dy * dy) * 0.78f);
                        float sheen = Mathf.PerlinNoise(x * 0.03f, y * 0.03f) * 0.06f;
                        _cushionTex.SetPixel(x, y, Color.Lerp(centerCol, edgeCol, r + sheen));
                    }
                }
                _cushionTex.Apply(true, false);
                _cushionTex.filterMode = FilterMode.Trilinear;
                return _cushionTex;
            }
        }

        public static Material CreatePBR(
            string name,
            Color color,
            float smoothness = 0.58f,
            float metallic = 0.08f,
            Color? emission = null,
            Texture2D mainTex = null,
            Vector2? tiling = null)
        {
            var mat = new Material(LitShader) { name = name };
            if (mat.HasProperty("_BaseColor")) mat.SetColor("_BaseColor", color);
            if (mat.HasProperty("_Color")) mat.SetColor("_Color", color);
            if (mat.HasProperty("_Smoothness")) mat.SetFloat("_Smoothness", smoothness);
            if (mat.HasProperty("_Glossiness")) mat.SetFloat("_Glossiness", smoothness);
            if (mat.HasProperty("_Metallic")) mat.SetFloat("_Metallic", metallic);

            if (mainTex != null)
            {
                if (mat.HasProperty("_BaseMap")) mat.SetTexture("_BaseMap", mainTex);
                if (mat.HasProperty("_MainTex")) mat.SetTexture("_MainTex", mainTex);
                if (tiling.HasValue)
                {
                    if (mat.HasProperty("_BaseMap")) mat.SetTextureScale("_BaseMap", tiling.Value);
                    if (mat.HasProperty("_MainTex")) mat.SetTextureScale("_MainTex", tiling.Value);
                }
            }

            if (emission.HasValue && mat.HasProperty("_EmissionColor"))
            {
                mat.EnableKeyword("_EMISSION");
                mat.SetColor("_EmissionColor", emission.Value);
            }
            return mat;
        }

        public static Material CreateAdditiveGlow(string name, Color tint)
        {
            var mat = new Material(ParticleShader) { name = name };
            if (mat.HasProperty("_BaseMap")) mat.SetTexture("_BaseMap", SoftGlowTexture);
            if (mat.HasProperty("_MainTex")) mat.SetTexture("_MainTex", SoftGlowTexture);
            if (mat.HasProperty("_BaseColor")) mat.SetColor("_BaseColor", tint);
            if (mat.HasProperty("_Color")) mat.SetColor("_Color", tint);
            if (mat.HasProperty("_Surface")) mat.SetFloat("_Surface", 1f);
            if (mat.HasProperty("_Blend")) mat.SetFloat("_Blend", 2f);
            if (mat.HasProperty("_SrcBlend")) mat.SetInt("_SrcBlend", (int)UnityEngine.Rendering.BlendMode.SrcAlpha);
            if (mat.HasProperty("_DstBlend")) mat.SetInt("_DstBlend", (int)UnityEngine.Rendering.BlendMode.One);
            if (mat.HasProperty("_ZWrite")) mat.SetInt("_ZWrite", 0);
            mat.renderQueue = 3000;
            return mat;
        }
    }
}
