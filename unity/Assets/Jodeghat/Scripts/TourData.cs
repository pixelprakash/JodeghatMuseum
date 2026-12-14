using System;
using System.Collections.Generic;

namespace Jodeghat
{
    // Everything here is loaded from Resources/tour.json with JsonUtility.
    // Angles: yaw 0 = centre of the equirect image, positive = to the right.
    //         pitch 0 = horizon, positive = up.
    // From an equirect pixel (x, y) in a W x H image:
    //         yaw = x / W * 360 - 180,   pitch = 90 - y / H * 180

    [Serializable]
    public class TourData
    {
        public string title;
        public string startNode;
        public string mapImage;          // optional Resources path to a floor plan, e.g. "Maps/floorplan"
        public List<NodeData> nodes = new List<NodeData>();
    }

    [Serializable]
    public class NodeData
    {
        public string id;
        public string title;
        public string panorama;          // Resources path without extension, e.g. "Panoramas/entrance"
        public float yawOffset;          // rotates this panorama so all nodes share one "north"
        public float mapX;               // 0..1 position on the map menu
        public float mapY;               // 0..1 position on the map menu (0 = bottom)
        public List<LinkData> links = new List<LinkData>();
        public List<ExhibitData> exhibits = new List<ExhibitData>();
    }

    [Serializable]
    public class LinkData
    {
        public string target;            // NodeData.id to jump to
        public float yaw;
        public float pitch;
        public string label;             // optional; defaults to the target node's title
    }

    [Serializable]
    public class ExhibitData
    {
        public string id;
        public float yaw;
        public float pitch;
        public string title;
        public string text;              // English description
        public string textTe;            // Telugu description (needs a Telugu-capable font, see README)
        public string textImageTe;       // optional Resources path to a pre-rendered Telugu text image
        public string audioEn;           // optional Resources path, e.g. "Audio/kalamkari_en"
        public string audioTe;           // optional Resources path, e.g. "Audio/kalamkari_te"
    }
}
