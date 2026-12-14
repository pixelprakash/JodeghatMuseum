using UnityEngine;
using UnityEngine.InputSystem;

namespace Jodeghat
{
    // Hold the left menu button (or R on a keyboard) for a few seconds to return to the entrance
    // between visitors. Long hold so visitors don't trigger it by accident.
    public class StaffReset : MonoBehaviour
    {
        public TourManager tour;
        public float holdSeconds = 3f;
        public InputAction resetAction = new InputAction("StaffReset", InputActionType.Button);

        float held;
        bool fired;

        void OnEnable()
        {
            if (resetAction.bindings.Count == 0)
            {
                resetAction.AddBinding("<XRController>{LeftHand}/menuButton");
                resetAction.AddBinding("<Keyboard>/r");
            }
            resetAction.Enable();
        }

        void OnDisable() => resetAction.Disable();

        void Update()
        {
            if (resetAction.IsPressed())
            {
                held += Time.unscaledDeltaTime;
                if (!fired && held >= holdSeconds)
                {
                    fired = true;
                    Debug.Log("[Jodeghat] Staff reset");
                    tour.ResetTour();
                }
            }
            else { held = 0f; fired = false; }
        }
    }
}
