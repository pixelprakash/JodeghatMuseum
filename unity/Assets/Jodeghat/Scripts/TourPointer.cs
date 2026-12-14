using UnityEngine;
using UnityEngine.InputSystem;

namespace Jodeghat
{
    // One pointer for hotspots and panel buttons: a controller ray with trigger to select,
    // plus optional gaze-dwell so it also works with head gaze only.
    public class TourPointer : MonoBehaviour
    {
        public TourManager tour;
        [Tooltip("Controller anchor (e.g. RightHandAnchor / Right Controller). Falls back to the camera = head gaze.")]
        public Transform rayOrigin;
        public Transform head;
        public float maxDistance = 20f;
        public LayerMask mask = ~0;

        [Header("Selection")]
        public InputAction selectAction = new InputAction("Select", InputActionType.Button);
        public bool gazeDwell = true;
        [Min(0.3f)] public float dwellSeconds = 1.6f;

        [Header("Visuals")]
        public bool showLine = true;
        public Color lineColor = new Color(1f, 0.8f, 0.4f, 0.8f);

        [Header("Authoring helper")]
        [Tooltip("In Play mode press P to log the yaw/pitch under the pointer, ready to paste into tour.json.")]
        public bool logYawPitchKey = true;

        IPointerTarget hovered;
        float dwell;
        bool dwellFired;
        LineRenderer line;
        Transform reticle;
        Renderer reticleRenderer;

        void OnEnable()
        {
            if (selectAction.bindings.Count == 0)
            {
                selectAction.AddBinding("<XRController>{RightHand}/triggerPressed");
                selectAction.AddBinding("<XRController>{LeftHand}/triggerPressed");
                selectAction.AddBinding("<XRController>{RightHand}/primaryButton");   // A
                selectAction.AddBinding("<Mouse>/leftButton");
                selectAction.AddBinding("<Keyboard>/space");
            }
            selectAction.performed += OnSelectPressed;
            selectAction.Enable();
        }

        void OnDisable()
        {
            selectAction.performed -= OnSelectPressed;
            selectAction.Disable();
        }

        void Start()
        {
            if (!head && Camera.main) head = Camera.main.transform;
            if (!rayOrigin) rayOrigin = head;

            if (showLine)
            {
                line = gameObject.AddComponent<LineRenderer>();
                line.positionCount = 2;
                line.widthCurve = AnimationCurve.Linear(0, 0.006f, 1, 0.002f);
                if (UIFactory.UnlitMaterial) line.sharedMaterial = UIFactory.UnlitMaterial;
                line.startColor = line.endColor = lineColor;
                var mpb = new MaterialPropertyBlock();
                mpb.SetColor("_Color", lineColor);
                line.SetPropertyBlock(mpb);
            }

            reticleRenderer = UIFactory.Quad(transform, "Reticle", Vector2.one * 0.05f, Color.white, Vector3.zero, UIFactory.Ring);
            reticle = reticleRenderer.transform;
        }

        bool UsingHeadGaze => rayOrigin == head;

        void Update()
        {
            if (!rayOrigin) return;
            var ray = new Ray(rayOrigin.position, rayOrigin.forward);
            IPointerTarget target = null;
            Vector3 end = ray.origin + ray.direction * 3f;

            if (!tour || !tour.Busy)
            {
                if (Physics.Raycast(ray, out var hit, maxDistance, mask, QueryTriggerInteraction.Collide))
                {
                    target = hit.collider.GetComponentInParent<IPointerTarget>();
                    end = hit.point;
                }
            }

            if (target != hovered)
            {
                hovered?.OnHoverExit();
                hovered = target;
                hovered?.OnHoverEnter();
                dwell = 0f;
                dwellFired = false;
            }

            if (hovered != null && gazeDwell && !dwellFired)
            {
                dwell += Time.deltaTime;
                if (dwell >= dwellSeconds) { dwellFired = true; Select(); }
            }

            // Visuals
            if (line)
            {
                line.enabled = !UsingHeadGaze;
                line.SetPosition(0, ray.origin);
                line.SetPosition(1, end);
            }
            float fill = hovered != null && gazeDwell && !dwellFired ? dwell / dwellSeconds : 0f;
            reticle.position = end - ray.direction * 0.02f;
            reticle.rotation = Quaternion.LookRotation(ray.direction, Vector3.up);
            float dist = Vector3.Distance(head ? head.position : ray.origin, end);
            reticle.localScale = Vector3.one * (0.02f + 0.02f * fill) * Mathf.Max(dist, 0.5f);
            UIFactory.SetColor(reticleRenderer, hovered != null ? new Color(1f, 0.75f, 0.2f) : new Color(1, 1, 1, 0.7f));

            if (logYawPitchKey && Keyboard.current != null && Keyboard.current.pKey.wasPressedThisFrame) LogYawPitch(ray.direction);
        }

        void OnSelectPressed(InputAction.CallbackContext _) { if (hovered != null) Select(); }

        void Select()
        {
            var t = hovered;
            // Clear hover first: selecting may destroy the hotspot (node change) or hide the panel.
            hovered?.OnHoverExit();
            hovered = null;
            t.OnSelect();
        }

        void LogYawPitch(Vector3 dir)
        {
            float yaw = Mathf.Atan2(dir.x, dir.z) * Mathf.Rad2Deg;
            float pitch = Mathf.Asin(Mathf.Clamp(dir.y, -1f, 1f)) * Mathf.Rad2Deg;
            if (tour && tour.Current != null) yaw = Mathf.DeltaAngle(0f, yaw - tour.Current.yawOffset);
            Debug.Log($"[Jodeghat] node '{tour?.Current?.id}': \"yaw\": {yaw:0.0}, \"pitch\": {pitch:0.0}");
        }
    }
}
