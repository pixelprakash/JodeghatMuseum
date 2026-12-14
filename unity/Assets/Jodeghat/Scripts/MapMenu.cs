using System.Collections.Generic;
using UnityEngine;
using UnityEngine.InputSystem;

namespace Jodeghat
{
    // Gallery map: every node as a button at its (mapX, mapY), over an optional floor plan.
    public class MapMenu : MonoBehaviour
    {
        public TourManager tour;
        public Transform head;
        public float distance = 1.7f;
        public Vector2 size = new Vector2(1.6f, 1.1f);
        public InputAction toggleAction = new InputAction("ToggleMap", InputActionType.Button);

        Transform panel;
        readonly Dictionary<string, PanelButton> buttons = new Dictionary<string, PanelButton>();

        public bool IsOpen => panel && panel.gameObject.activeSelf;

        void OnEnable()
        {
            if (toggleAction.bindings.Count == 0)
            {
                toggleAction.AddBinding("<XRController>{LeftHand}/primaryButton");   // X
                toggleAction.AddBinding("<XRController>{RightHand}/secondaryButton"); // B
                toggleAction.AddBinding("<Keyboard>/m");
            }
            toggleAction.performed += OnToggle;
            toggleAction.Enable();
        }

        void OnDisable()
        {
            toggleAction.performed -= OnToggle;
            toggleAction.Disable();
        }

        void OnToggle(InputAction.CallbackContext _) { if (IsOpen) Hide(); else Show(); }

        void Build()
        {
            panel = new GameObject("MapMenu").transform;
            panel.SetParent(transform, false);
            float w = size.x, h = size.y;
            UIFactory.Quad(panel, "Bg", size, new Color(0.05f, 0.05f, 0.06f, 0.94f), new Vector3(0, 0, 0.02f));
            UIFactory.Text(panel, tour.Data.title ?? "Gallery map", 0.055f, new Vector2(w - 0.4f, 0.1f),
                           new Vector3(0, h / 2 - 0.08f, 0)).fontStyle = TMPro.FontStyles.Bold;

            var area = new Rect(-w / 2 + 0.1f, -h / 2 + 0.1f, w - 0.2f, h - 0.3f);
            var plan = string.IsNullOrEmpty(tour.Data.mapImage) ? null : Resources.Load<Texture>(tour.Data.mapImage);
            if (plan) UIFactory.Quad(panel, "FloorPlan", area.size, new Color(1, 1, 1, 0.55f),
                                     new Vector3(area.center.x, area.center.y, 0.01f), plan);

            var bs = new Vector2(0.3f, 0.08f);
            foreach (var n in tour.Data.nodes)
            {
                var id = n.id;
                var pos = new Vector3(area.xMin + n.mapX * area.width, area.yMin + n.mapY * area.height, 0);
                buttons[id] = UIFactory.Button(panel, n.title, bs, pos, () => { Hide(); tour.RequestGoTo(id); });
            }
            UIFactory.Button(panel, "Close", new Vector2(0.22f, 0.08f), new Vector3(w / 2 - 0.16f, h / 2 - 0.08f, 0), Hide);
            panel.gameObject.SetActive(false);
        }

        public void Show()
        {
            if (tour.Busy) return;
            if (!panel) Build();
            var fwd = head.forward; fwd.y = 0;
            if (fwd.sqrMagnitude < 0.01f) fwd = Vector3.forward;
            UIFactory.PlaceFacing(panel, head.position, Quaternion.AngleAxis(10f, Vector3.Cross(Vector3.up, fwd)) * fwd.normalized, distance);
            foreach (var kv in buttons) kv.Value.SetActive(tour.Current != null && kv.Key == tour.Current.id);
            panel.gameObject.SetActive(true);
        }

        public void Hide() { if (panel) panel.gameObject.SetActive(false); }
    }
}
