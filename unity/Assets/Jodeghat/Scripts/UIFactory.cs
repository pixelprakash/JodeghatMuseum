using System;
using TMPro;
using UnityEngine;
using UnityEngine.Rendering;

namespace Jodeghat
{
    // Builds simple world-space UI from quads + TextMeshPro, so no Canvas/EventSystem
    // setup is needed and the same physics pointer drives everything.
    public static class UIFactory
    {
        public static Material UnlitMaterial;     // set by TourStyle
        public static TMP_FontAsset Font;         // set by TourStyle (Latin font)
        public static TMP_FontAsset TeluguFont;   // set by TourStyle (optional)

        // TextMeshPro 3D: fontSize ~ 10 per metre of cap height. Tweak if text looks off on device.
        public const float TextScale = 10f;

        static Texture2D circle, ring;

        public static Texture2D Circle => circle ? circle : circle = MakeDisc(false);
        public static Texture2D Ring => ring ? ring : ring = MakeDisc(true);

        static Texture2D MakeDisc(bool hollow)
        {
            const int s = 128;
            var tex = new Texture2D(s, s, TextureFormat.RGBA32, false) { wrapMode = TextureWrapMode.Clamp };
            var px = new Color32[s * s];
            for (int y = 0; y < s; y++)
            for (int x = 0; x < s; x++)
            {
                float d = Vector2.Distance(new Vector2(x + 0.5f, y + 0.5f), new Vector2(s / 2f, s / 2f)) / (s / 2f);
                float a = Mathf.Clamp01((1f - d) * 40f);                      // soft outer edge
                if (hollow) a *= Mathf.Clamp01((d - 0.72f) * 40f);             // ring
                else if (d > 0.78f && d < 0.86f) a *= 0.35f;                   // subtle inner line
                px[y * s + x] = new Color32(255, 255, 255, (byte)(a * 255));
            }
            tex.SetPixels32(px);
            tex.Apply(false, true);
            return tex;
        }

        public static MeshRenderer Quad(Transform parent, string name, Vector2 size, Color color,
                                        Vector3 localPos, Texture tex = null)
        {
            var go = GameObject.CreatePrimitive(PrimitiveType.Quad);
            go.name = name;
            UnityEngine.Object.DestroyImmediate(go.GetComponent<Collider>());
            go.transform.SetParent(parent, false);
            go.transform.localPosition = localPos;
            go.transform.localScale = new Vector3(size.x, size.y, 1f);
            var r = go.GetComponent<MeshRenderer>();
            if (UnlitMaterial) r.sharedMaterial = UnlitMaterial;
            r.shadowCastingMode = ShadowCastingMode.Off;
            r.receiveShadows = false;
            SetColor(r, color, tex);
            return r;
        }

        public static void SetColor(Renderer r, Color c, Texture tex = null)
        {
            var mpb = new MaterialPropertyBlock();
            r.GetPropertyBlock(mpb);
            mpb.SetColor("_Color", c);
            mpb.SetColor("_BaseColor", c);
            if (tex) mpb.SetTexture("_MainTex", tex);
            r.SetPropertyBlock(mpb);
        }

        public static TextMeshPro Text(Transform parent, string text, float heightMetres, Vector2 box,
                                       Vector3 localPos, TextAlignmentOptions align = TextAlignmentOptions.Center)
        {
            var go = new GameObject("Text");
            go.transform.SetParent(parent, false);
            go.transform.localPosition = localPos + new Vector3(0, 0, -0.005f);
            var t = go.AddComponent<TextMeshPro>();
            if (Font) t.font = Font;
            t.text = text;
            t.fontSize = heightMetres * TextScale;
            t.alignment = align;
            t.rectTransform.sizeDelta = box;
#if UNITY_6000_0_OR_NEWER
            t.textWrappingMode = TextWrappingModes.Normal;
#else
            t.enableWordWrapping = true;
#endif
            t.overflowMode = TextOverflowModes.Ellipsis;
            t.color = Color.white;
            return t;
        }

        public static PanelButton Button(Transform parent, string label, Vector2 size, Vector3 localPos, Action onClick)
        {
            var go = new GameObject("Button " + label);
            go.transform.SetParent(parent, false);
            go.transform.localPosition = localPos;
            var col = go.AddComponent<BoxCollider>();
            col.size = new Vector3(size.x, size.y, 0.02f);
            var bg = Quad(go.transform, "Bg", size, PanelButton.Normal, Vector3.zero);
            var txt = Text(go.transform, label, size.y * 0.45f, size, Vector3.zero);
            var b = go.AddComponent<PanelButton>();
            b.Init(bg, txt, onClick);
            return b;
        }

        // Places t at distance d in direction dir from origin, facing away from the viewer
        // (Quad and TextMeshPro fronts face -Z, so forward must point away from the eye).
        public static void PlaceFacing(Transform t, Vector3 origin, Vector3 dir, float d)
        {
            dir.Normalize();
            t.position = origin + dir * d;
            t.rotation = Quaternion.LookRotation(dir, Vector3.up);
        }

        public static Vector3 Dir(float yaw, float pitch) => Quaternion.Euler(-pitch, yaw, 0f) * Vector3.forward;
    }
}
