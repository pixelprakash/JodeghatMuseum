using System;
using TMPro;
using UnityEngine;

namespace Jodeghat
{
    public class PanelButton : MonoBehaviour, IPointerTarget
    {
        public static readonly Color Normal = new Color(0.16f, 0.16f, 0.18f, 0.95f);
        public static readonly Color Hover = new Color(0.85f, 0.55f, 0.15f, 1f);
        public static readonly Color Active = new Color(0.35f, 0.25f, 0.1f, 1f);

        Renderer bg;
        public TextMeshPro Label { get; private set; }
        Action onClick;
        bool active;

        public void Init(Renderer background, TextMeshPro label, Action click)
        {
            bg = background; Label = label; onClick = click;
        }

        public void SetActive(bool on) { active = on; UIFactory.SetColor(bg, on ? Active : Normal); }

        public void OnHoverEnter() => UIFactory.SetColor(bg, Hover);
        public void OnHoverExit() => UIFactory.SetColor(bg, active ? Active : Normal);
        public void OnSelect() => onClick?.Invoke();
    }
}
