using UnityEngine;
using UnityEngine.InputSystem;
using UnityEngine.XR;

namespace Jodeghat
{
    // Desk testing without a headset: hold right mouse button and drag to look around.
    // Disables itself when an XR headset is active.
    public class EditorMouseLook : MonoBehaviour
    {
        public float sensitivity = 0.15f;
        float yaw, pitch;

        void Start() { var e = transform.eulerAngles; yaw = e.y; pitch = e.x; }

        void Update()
        {
            if (XRSettings.isDeviceActive || Mouse.current == null) return;
            if (!Mouse.current.rightButton.isPressed) return;
            var d = Mouse.current.delta.ReadValue() * sensitivity;
            yaw += d.x;
            pitch = Mathf.Clamp(pitch - d.y, -89f, 89f);
            transform.rotation = Quaternion.Euler(pitch, yaw, 0f);
        }
    }
}
