using System.IO;
using System.Linq;
using TMPro;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;

namespace Jodeghat.EditorTools
{
    public static class TourSceneBuilder
    {
        const string MatDir = "Assets/Jodeghat/Materials";

        static readonly string[] RightHandNames =
        {
            "RightHandAnchor", "RightControllerAnchor", "Right Controller", "Right Hand Controller",
            "RightHand Controller", "Right Hand", "RightHand"
        };

        [MenuItem("Jodeghat/Set Up Tour In Open Scene")]
        public static void Build()
        {
            if (FindFirst<TourManager>())
            {
                EditorUtility.DisplayDialog("Jodeghat", "This scene already has a TourManager.", "OK");
                return;
            }

            var skyMat = EnsureMaterial("PanoramaSkybox", "Jodeghat/EquirectSkybox");
            var unlitMat = EnsureMaterial("UnlitColor", "Jodeghat/UnlitColor");

            var cam = Camera.main;
            if (!cam)
            {
                var camGo = new GameObject("Main Camera") { tag = "MainCamera" };
                camGo.transform.position = new Vector3(0, 1.6f, 0);
                cam = camGo.AddComponent<Camera>();
                camGo.AddComponent<AudioListener>();
                Undo.RegisterCreatedObjectUndo(camGo, "Create camera");
                Debug.Log("[Jodeghat] No camera found: created a desk-test camera. Replace with your XR rig for the headset.");
            }
            if (!cam.GetComponent<EditorMouseLook>()) Undo.AddComponent<EditorMouseLook>(cam.gameObject);
            var head = cam.transform;

            Transform rightHand = FindAll<Transform>()
                .FirstOrDefault(t => RightHandNames.Contains(t.name));

            var root = new GameObject("Jodeghat Tour");
            Undo.RegisterCreatedObjectUndo(root, "Create Jodeghat Tour");

            var style = root.AddComponent<TourStyle>();
            style.unlitMaterial = unlitMat;
            style.font = TMP_Settings.defaultFontAsset;

            var sky = root.AddComponent<PanoramaSkybox>();
            sky.skyboxMaterial = skyMat;

            var tour = root.AddComponent<TourManager>();
            tour.tourJson = AssetDatabase.LoadAssetAtPath<TextAsset>("Assets/Jodeghat/Resources/tour.json");
            tour.sky = sky;

            var info = Child<InfoPanel>(root, "Info Panel");
            info.head = head;

            var hotspots = Child<HotspotLayer>(root, "Hotspots");
            hotspots.tour = tour; hotspots.infoPanel = info; hotspots.head = head;

            var map = Child<MapMenu>(root, "Map Menu");
            map.tour = tour; map.head = head;

            var reset = root.AddComponent<StaffReset>();
            reset.tour = tour;

            var pointer = Child<TourPointer>(root, "Pointer");
            pointer.tour = tour; pointer.head = head; pointer.rayOrigin = rightHand ? rightHand : head;

            tour.hotspots = hotspots; tour.infoPanel = info; tour.mapMenu = map;

            RenderSettings.skybox = skyMat;
            EditorSceneManager.MarkSceneDirty(root.scene);
            Selection.activeGameObject = root;
            Debug.Log($"[Jodeghat] Tour set up. Pointer ray from: {(rightHand ? rightHand.name : "head (gaze)")}.");
        }

#if UNITY_2023_1_OR_NEWER
        static T FindFirst<T>() where T : Object => Object.FindFirstObjectByType<T>();
        static T[] FindAll<T>() where T : Object => Object.FindObjectsByType<T>(FindObjectsSortMode.None);
#else
        static T FindFirst<T>() where T : Object => Object.FindObjectOfType<T>();
        static T[] FindAll<T>() where T : Object => Object.FindObjectsOfType<T>();
#endif

        static T Child<T>(GameObject parent, string name) where T : Component
        {
            var go = new GameObject(name);
            go.transform.SetParent(parent.transform, false);
            return go.AddComponent<T>();
        }

        static Material EnsureMaterial(string name, string shader)
        {
            Directory.CreateDirectory(MatDir);
            var path = $"{MatDir}/{name}.mat";
            var mat = AssetDatabase.LoadAssetAtPath<Material>(path);
            if (mat) return mat;
            mat = new Material(Shader.Find(shader));
            AssetDatabase.CreateAsset(mat, path);
            AssetDatabase.SaveAssets();
            return mat;
        }

        [MenuItem("Jodeghat/Validate tour.json")]
        public static void Validate()
        {
            var json = AssetDatabase.LoadAssetAtPath<TextAsset>("Assets/Jodeghat/Resources/tour.json");
            if (!json) { Debug.LogError("[Jodeghat] Assets/Jodeghat/Resources/tour.json not found."); return; }
            TourData data;
            try { data = JsonUtility.FromJson<TourData>(json.text); }
            catch (System.Exception e) { Debug.LogError("[Jodeghat] tour.json is not valid JSON: " + e.Message); return; }

            int problems = 0;
            var ids = data.nodes.Select(n => n.id).ToList();
            void Problem(string msg) { problems++; Debug.LogError("[Jodeghat] " + msg); }

            if (!ids.Contains(data.startNode)) Problem($"startNode '{data.startNode}' is not a node id.");
            foreach (var dup in ids.GroupBy(i => i).Where(g => g.Count() > 1)) Problem($"Duplicate node id '{dup.Key}'.");

            foreach (var n in data.nodes)
            {
                if (!Resources.Load<Texture2D>(n.panorama)) Problem($"[{n.id}] panorama '{n.panorama}' not found under a Resources folder.");
                if (n.links.Count == 0) Debug.LogWarning($"[Jodeghat] [{n.id}] has no links: visitors can only leave via the map.");
                foreach (var l in n.links)
                    if (!ids.Contains(l.target)) Problem($"[{n.id}] link to unknown node '{l.target}'.");
                foreach (var e in n.exhibits)
                {
                    if (!string.IsNullOrEmpty(e.audioEn) && !Resources.Load<AudioClip>(e.audioEn)) Problem($"[{n.id}/{e.id}] audio '{e.audioEn}' missing.");
                    if (!string.IsNullOrEmpty(e.audioTe) && !Resources.Load<AudioClip>(e.audioTe)) Problem($"[{n.id}/{e.id}] audio '{e.audioTe}' missing.");
                }
            }

            // Reachability from the start node
            var seen = new System.Collections.Generic.HashSet<string>();
            var stack = new System.Collections.Generic.Stack<string>();
            stack.Push(data.startNode);
            while (stack.Count > 0)
            {
                var id = stack.Pop();
                if (!seen.Add(id)) continue;
                var node = data.nodes.FirstOrDefault(n => n.id == id);
                if (node != null) foreach (var l in node.links) stack.Push(l.target);
            }
            foreach (var id in ids.Where(i => !seen.Contains(i)))
                Debug.LogWarning($"[Jodeghat] Node '{id}' can't be reached by hotspots from the start (only via the map).");

            Resources.UnloadUnusedAssets();
            if (problems == 0) Debug.Log($"[Jodeghat] tour.json OK: {data.nodes.Count} nodes.");
        }
    }
}
