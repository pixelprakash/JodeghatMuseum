using UnityEditor;
using UnityEngine;

namespace Jodeghat.EditorTools
{
    // Any image dropped into a Resources/Panoramas folder gets Quest-friendly settings automatically:
    // no mipmaps, repeat horizontally, ASTC on Android, capped size.
    public class PanoramaImportSettings : AssetPostprocessor
    {
        // 4096 is safe on Quest 2. Quest 3/3S can take 8192 (keeps a 5.7K/6K source at full width).
        public const int MaxSize = 4096;
        public const TextureImporterFormat AndroidFormat = TextureImporterFormat.ASTC_6x6;

        void OnPreprocessTexture()
        {
            var path = assetPath.Replace('\\', '/');
            if (!path.Contains("/Resources/Panoramas/")) return;

            var ti = (TextureImporter)assetImporter;
            ti.textureType = TextureImporterType.Default;
            ti.textureShape = TextureImporterShape.Texture2D;
            ti.sRGBTexture = true;
            ti.mipmapEnabled = false;
            ti.npotScale = TextureImporterNPOTScale.None;
            ti.wrapModeU = TextureWrapMode.Repeat;
            ti.wrapModeV = TextureWrapMode.Clamp;
            ti.filterMode = FilterMode.Bilinear;
            ti.anisoLevel = 0;
            ti.isReadable = false;
            ti.alphaSource = TextureImporterAlphaSource.None;
            ti.maxTextureSize = MaxSize;

            var android = ti.GetPlatformTextureSettings("Android");
            android.overridden = true;
            android.maxTextureSize = MaxSize;
            android.format = AndroidFormat;
            android.compressionQuality = (int)TextureCompressionQuality.Normal;
            ti.SetPlatformTextureSettings(android);
        }
    }
}
