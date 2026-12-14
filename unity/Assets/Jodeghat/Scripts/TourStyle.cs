using TMPro;
using UnityEngine;

namespace Jodeghat
{
    // Holds the shared materials/fonts for runtime-built UI. Runs before the other tour scripts.
    [DefaultExecutionOrder(-100)]
    public class TourStyle : MonoBehaviour
    {
        [Tooltip("Material using Jodeghat/UnlitColor.")]
        public Material unlitMaterial;
        public TMP_FontAsset font;
        [Tooltip("Optional TMP font asset generated from a Telugu font (e.g. Noto Sans Telugu). See README for shaping caveats.")]
        public TMP_FontAsset teluguFont;

        void Awake()
        {
            UIFactory.UnlitMaterial = unlitMaterial;
            UIFactory.Font = font;
            UIFactory.TeluguFont = teluguFont;
        }
    }
}
