// Equirectangular panorama as a skybox, with yaw offset and exposure (for fade to black).
// Mapping: image centre (u = 0.5) = world +Z, yaw grows to the right (+X).
// Works in Built-in and URP, single-pass instanced stereo on Quest.
Shader "Jodeghat/EquirectSkybox"
{
    Properties
    {
        _MainTex ("Equirect panorama", 2D) = "grey" {}
        _Exposure ("Exposure", Range(0, 1)) = 1
        _Yaw ("Yaw offset (deg)", Float) = 0
    }
    SubShader
    {
        Tags { "Queue"="Background" "RenderType"="Background" "PreviewType"="Skybox" }
        Cull Off ZWrite Off

        Pass
        {
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma target 3.0
            #include "UnityCG.cginc"

            sampler2D _MainTex;
            half _Exposure;
            float _Yaw;

            struct appdata { float4 vertex : POSITION; UNITY_VERTEX_INPUT_INSTANCE_ID };
            struct v2f { float4 pos : SV_POSITION; float3 dir : TEXCOORD0; UNITY_VERTEX_OUTPUT_STEREO };

            v2f vert (appdata v)
            {
                v2f o;
                UNITY_SETUP_INSTANCE_ID(v);
                UNITY_INITIALIZE_OUTPUT(v2f, o);
                UNITY_INITIALIZE_VERTEX_OUTPUT_STEREO(o);
                o.pos = UnityObjectToClipPos(v.vertex);
                o.dir = v.vertex.xyz;
                return o;
            }

            half4 frag (v2f i) : SV_Target
            {
                float3 d = normalize(i.dir);
                float yaw = atan2(d.x, d.z) - radians(_Yaw);
                float u = frac(0.5 + yaw / (2.0 * UNITY_PI));
                float v = 0.5 + asin(clamp(d.y, -1.0, 1.0)) / UNITY_PI;
                // lod 0 + no mipmaps: avoids the seam where u wraps from 1 to 0
                half4 c = tex2Dlod(_MainTex, float4(u, v, 0, 0));
                c.rgb *= _Exposure;
                return c;
            }
            ENDCG
        }
    }
    Fallback Off
}
