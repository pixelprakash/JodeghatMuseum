using System;
using UnityEngine;

namespace Jodeghat
{
    public class Hotspot : MonoBehaviour, IPointerTarget
    {
        Renderer visual;
        Color color;
        Action onSelect;
        Vector3 baseScale;
        float target = 1f, current = 1f;

        public void Init(Renderer r, Color c, Action select)
        {
            visual = r; color = c; onSelect = select; baseScale = r.transform.localScale;
        }

        void Update()
        {
            // gentle pulse so visitors notice hotspots, grows on hover
            float pulse = 1f + Mathf.Sin(Time.time * 3f) * 0.04f;
            current = Mathf.MoveTowards(current, target, Time.deltaTime * 3f);
            visual.transform.localScale = baseScale * current * pulse;
        }

        public void OnHoverEnter() { target = 1.25f; UIFactory.SetColor(visual, Color.white); }
        public void OnHoverExit() { target = 1f; UIFactory.SetColor(visual, color); }
        public void OnSelect() => onSelect?.Invoke();
    }
}
