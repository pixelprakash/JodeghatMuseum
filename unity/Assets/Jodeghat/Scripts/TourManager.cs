using System;
using System.Collections;
using System.Collections.Generic;
using UnityEngine;

namespace Jodeghat
{
    // Owns the tour graph, node navigation, fades and texture streaming.
    public class TourManager : MonoBehaviour
    {
        [Tooltip("Defaults to Resources/tour.json when empty.")]
        public TextAsset tourJson;
        public PanoramaSkybox sky;
        public HotspotLayer hotspots;
        public InfoPanel infoPanel;
        public MapMenu mapMenu;
        [Min(0.05f)] public float fadeDuration = 0.35f;

        public TourData Data { get; private set; }
        public NodeData Current { get; private set; }
        public bool Busy { get; private set; }
        public event Action<NodeData> NodeChanged;

        readonly Dictionary<string, NodeData> byId = new Dictionary<string, NodeData>();
        readonly Dictionary<string, Texture> cache = new Dictionary<string, Texture>();
        readonly Dictionary<string, ResourceRequest> loading = new Dictionary<string, ResourceRequest>();
        Coroutine running;

        public IReadOnlyDictionary<string, NodeData> Nodes => byId;

        void Awake()
        {
            if (tourJson == null) tourJson = Resources.Load<TextAsset>("tour");
            if (tourJson == null) { Debug.LogError("[Jodeghat] No tour.json found in Resources."); enabled = false; return; }
            Data = JsonUtility.FromJson<TourData>(tourJson.text);
            foreach (var n in Data.nodes)
            {
                if (byId.ContainsKey(n.id)) Debug.LogWarning($"[Jodeghat] Duplicate node id '{n.id}'");
                byId[n.id] = n;
            }
            if (string.IsNullOrEmpty(Data.startNode) && Data.nodes.Count > 0) Data.startNode = Data.nodes[0].id;
        }

        void Start()
        {
            if (enabled) running = StartCoroutine(GoTo(Data.startNode, true));
        }

        public void RequestGoTo(string id)
        {
            if (Busy || Current?.id == id) return;
            if (!byId.ContainsKey(id)) { Debug.LogWarning($"[Jodeghat] Unknown node '{id}'"); return; }
            running = StartCoroutine(GoTo(id, false));
        }

        // Staff reset: back to the entrance, all panels closed, audio stopped.
        public void ResetTour()
        {
            if (running != null) StopCoroutine(running);
            Busy = false;
            Current = null;
            running = StartCoroutine(GoTo(Data.startNode, false));
        }

        IEnumerator GoTo(string id, bool instant)
        {
            Busy = true;
            var node = byId[id];
            if (infoPanel) infoPanel.Hide();
            if (mapMenu) mapMenu.Hide();
            hotspots.Clear();

            if (!instant) yield return sky.FadeTo(0f, fadeDuration);
            else sky.SetExposure(0f);

            Texture tex = null;
            yield return Load(node.panorama, t => tex = t);
            if (tex == null) Debug.LogError($"[Jodeghat] Panorama '{node.panorama}' not found in Resources.");

            sky.SetPanorama(tex, node.yawOffset);
            Current = node;
            hotspots.Build(node);
            NodeChanged?.Invoke(node);

            yield return sky.FadeTo(1f, fadeDuration);
            Busy = false;

            PreloadNeighbours(node);
            Evict(node);
        }

        IEnumerator Load(string path, Action<Texture> done)
        {
            if (string.IsNullOrEmpty(path)) { done(null); yield break; }
            if (cache.TryGetValue(path, out var t) && t != null) { done(t); yield break; }
            if (!loading.TryGetValue(path, out var req))
            {
                req = Resources.LoadAsync<Texture2D>(path);
                loading[path] = req;
            }
            while (!req.isDone) yield return null;
            loading.Remove(path);
            cache[path] = req.asset as Texture;
            done(cache[path]);
        }

        void PreloadNeighbours(NodeData node)
        {
            foreach (var l in node.links)
                if (byId.TryGetValue(l.target, out var n))
                    StartCoroutine(Load(n.panorama, _ => { }));
        }

        // Keep only the current panorama and its neighbours in memory.
        void Evict(NodeData node)
        {
            var keep = new HashSet<string> { node.panorama };
            foreach (var l in node.links)
                if (byId.TryGetValue(l.target, out var n)) keep.Add(n.panorama);

            var drop = new List<string>();
            foreach (var kv in cache)
                if (!keep.Contains(kv.Key)) drop.Add(kv.Key);
            foreach (var path in drop)
            {
                if (cache[path] != null) Resources.UnloadAsset(cache[path]);
                cache.Remove(path);
            }
        }

        public string TitleOf(string id) => byId.TryGetValue(id, out var n) ? n.title : id;
    }
}
