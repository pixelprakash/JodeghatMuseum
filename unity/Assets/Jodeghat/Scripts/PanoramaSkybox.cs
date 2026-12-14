using System.Collections;
using UnityEngine;

namespace Jodeghat
{
    // Shows the current equirect panorama as the skybox and fades it to/from black.
    public class PanoramaSkybox : MonoBehaviour
    {
        [Tooltip("A material using the Jodeghat/EquirectSkybox shader.")]
        public Material skyboxMaterial;

        static readonly int MainTex = Shader.PropertyToID("_MainTex");
        static readonly int Exposure = Shader.PropertyToID("_Exposure");
        static readonly int Yaw = Shader.PropertyToID("_Yaw");

        Material mat;
        float exposure = 1f;

        void Awake()
        {
            mat = new Material(skyboxMaterial);
            RenderSettings.skybox = mat;
            foreach (var cam in Camera.allCameras) cam.clearFlags = CameraClearFlags.Skybox;
        }

        public void SetPanorama(Texture tex, float yawOffset)
        {
            mat.SetTexture(MainTex, tex);
            mat.SetFloat(Yaw, yawOffset);
        }

        public void SetExposure(float e)
        {
            exposure = e;
            mat.SetFloat(Exposure, e);
        }

        public IEnumerator FadeTo(float target, float duration)
        {
            float start = exposure, t = 0f;
            while (t < duration)
            {
                t += Time.unscaledDeltaTime;
                SetExposure(Mathf.Lerp(start, target, Mathf.SmoothStep(0f, 1f, t / duration)));
                yield return null;
            }
            SetExposure(target);
        }
    }
}
