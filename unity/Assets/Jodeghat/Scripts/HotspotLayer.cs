using System.Collections.Generic;
using TMPro;
using UnityEngine;

namespace Jodeghat
{
    // Spawns navigation and exhibit hotspots for the current node on a sphere around the head.
    public class HotspotLayer : MonoBehaviour
    {
        public TourManager tour;
        public InfoPanel infoPanel;
        public Transform head;
        public float radius = 4f;
        public float linkSize = 0.5f;
        public float exhibitSize = 0.4f;
        public Color linkColor = new Color(1f, 0.72f, 0.2f, 0.95f);
        public Color exhibitColor = new Color(0.35f, 0.8f, 1f, 0.95f);

        readonly List<GameObject> spawned = new List<GameObject>();

        void LateUpdate()
        {
            // Panorama is centred on the eye, so keep hotspots centred on the eye too.
            if (head) transform.position = head.position;
            transform.rotation = Quaternion.identity;
        }

        public void Clear()
        {
            foreach (var go in spawned) if (go) Destroy(go);
            spawned.Clear();
        }

        public void Build(NodeData node)
        {
            Clear();
            foreach (var l in node.links)
            {
                var link = l;
                string label = string.IsNullOrEmpty(link.label) ? tour.TitleOf(link.target) : link.label;
                Spawn("Link → " + link.target, link.yaw + node.yawOffset, link.pitch, label, linkColor, linkSize,
                      UIFactory.Ring, () => tour.RequestGoTo(link.target));
            }
            foreach (var e in node.exhibits)
            {
                var ex = e;
                float yaw = ex.yaw + node.yawOffset;
                var go = Spawn("Exhibit " + ex.id, yaw, ex.pitch, ex.title, exhibitColor, exhibitSize,
                               UIFactory.Circle, () => infoPanel.Show(ex, yaw));
                var i = UIFactory.Text(go.transform, "i", exhibitSize * 0.5f, new Vector2(exhibitSize, exhibitSize), Vector3.zero);
                i.fontStyle = FontStyles.Bold;
                i.color = new Color(0.05f, 0.1f, 0.15f);
            }
        }

        GameObject Spawn(string name, float yaw, float pitch, string label, Color color, float size,
                         Texture tex, System.Action onSelect)
        {
            var root = new GameObject(name);
            root.transform.SetParent(transform, false);
            var dir = UIFactory.Dir(yaw, pitch);
            root.transform.localPosition = dir * radius;
            root.transform.localRotation = Quaternion.LookRotation(dir, Vector3.up);

            var col = root.AddComponent<SphereCollider>();
            col.radius = size * 0.7f;    // a bit bigger than the visual: easier to hit

            var visual = UIFactory.Quad(root.transform, "Visual", new Vector2(size, size), color, Vector3.zero, tex);
            if (!string.IsNullOrEmpty(label))
            {
                var bg = UIFactory.Quad(root.transform, "LabelBg", new Vector2(size * 3.2f, size * 0.42f),
                                        new Color(0, 0, 0, 0.6f), new Vector3(0, -size * 0.85f, 0.001f));
                UIFactory.Text(root.transform, label, size * 0.2f, new Vector2(size * 3.1f, size * 0.42f),
                               new Vector3(0, -size * 0.85f, 0));
            }

            root.AddComponent<Hotspot>().Init(visual, color, onSelect);
            spawned.Add(root);
            return root;
        }
    }
}
