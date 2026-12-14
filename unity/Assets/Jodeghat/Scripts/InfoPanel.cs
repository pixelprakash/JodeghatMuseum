using System.Collections;
using TMPro;
using UnityEngine;

namespace Jodeghat
{
    // Exhibit card: title, description (English / Telugu) and narration audio.
    public class InfoPanel : MonoBehaviour
    {
        public Transform head;
        public AudioSource audioSource;
        public float distance = 1.8f;
        public Vector2 size = new Vector2(1.3f, 0.85f);

        Transform panel;
        TextMeshPro title, body;
        MeshRenderer teluguImage;
        PanelButton enBtn, teBtn;
        ExhibitData current;
        bool telugu;

        public bool IsOpen => panel && panel.gameObject.activeSelf;

        void Awake()
        {
            if (!audioSource) audioSource = gameObject.AddComponent<AudioSource>();
            audioSource.playOnAwake = false;
            audioSource.spatialBlend = 0f;
        }

        void Build()
        {
            panel = new GameObject("InfoPanel").transform;
            panel.SetParent(transform, false);
            float w = size.x, h = size.y;
            UIFactory.Quad(panel, "Bg", size, new Color(0.05f, 0.05f, 0.06f, 0.92f), new Vector3(0, 0, 0.01f));
            title = UIFactory.Text(panel, "", 0.06f, new Vector2(w - 0.1f, 0.12f), new Vector3(0, h / 2 - 0.09f, 0));
            title.fontStyle = FontStyles.Bold;
            body = UIFactory.Text(panel, "", 0.035f, new Vector2(w - 0.12f, h - 0.36f), new Vector3(0, 0.0f, 0),
                                  TextAlignmentOptions.TopLeft);
            teluguImage = UIFactory.Quad(panel, "TeluguTextImage", new Vector2(w - 0.12f, h - 0.36f), Color.white, Vector3.zero);
            teluguImage.gameObject.SetActive(false);

            float by = -h / 2 + 0.09f;
            var bs = new Vector2(0.36f, 0.1f);
            enBtn = UIFactory.Button(panel, "English", bs, new Vector3(-0.42f, by, 0), () => SetLanguage(false));
            teBtn = UIFactory.Button(panel, "Telugu", bs, new Vector3(0f, by, 0), () => SetLanguage(true));
            UIFactory.Button(panel, "Close", bs, new Vector3(0.42f, by, 0), Hide);
            if (UIFactory.TeluguFont) { teBtn.Label.font = UIFactory.TeluguFont; teBtn.Label.text = "తెలుగు"; }
            panel.gameObject.SetActive(false);
        }

        public void Show(ExhibitData ex, float worldYaw)
        {
            if (!panel) Build();
            current = ex;
            // Slightly below eye level, in the direction of the exhibit.
            UIFactory.PlaceFacing(panel, head.position, UIFactory.Dir(worldYaw, -8f), distance);
            panel.gameObject.SetActive(true);
            title.text = ex.title;
            SetLanguage(telugu);
        }

        public void Hide()
        {
            if (audioSource) audioSource.Stop();
            if (panel) panel.gameObject.SetActive(false);
        }

        void SetLanguage(bool te)
        {
            telugu = te;
            enBtn.SetActive(!te);
            teBtn.SetActive(te);

            Texture img = te && !string.IsNullOrEmpty(current.textImageTe) ? Resources.Load<Texture>(current.textImageTe) : null;
            teluguImage.gameObject.SetActive(img);
            body.gameObject.SetActive(!img);
            if (img) UIFactory.SetColor(teluguImage, Color.white, img);
            else
            {
                body.font = te && UIFactory.TeluguFont ? UIFactory.TeluguFont : UIFactory.Font ? UIFactory.Font : body.font;
                body.text = te && !string.IsNullOrEmpty(current.textTe) ? current.textTe : current.text;
            }

            StopAllCoroutines();
            StartCoroutine(PlayAudio(te ? current.audioTe : current.audioEn));
        }

        IEnumerator PlayAudio(string path)
        {
            audioSource.Stop();
            if (string.IsNullOrEmpty(path)) yield break;
            var req = Resources.LoadAsync<AudioClip>(path);
            yield return req;
            if (req.asset is AudioClip clip) { audioSource.clip = clip; audioSource.Play(); }
            else Debug.LogWarning($"[Jodeghat] Audio '{path}' not found in Resources.");
        }
    }
}
