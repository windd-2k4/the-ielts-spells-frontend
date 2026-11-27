# Spellie 3D asset contract

The Tripo source model is intentionally not committed: its raw export has about
1.97 million faces and 1.03 million vertices, which is too expensive for the
Speaking room.

Provide the optimized production asset at:

```text
/models/spellie/spellie-optimized.glb
```

Asset budget:

- GLB size: at most 5 MB.
- Geometry: at most 100,000 triangles.
- Textures: at most 2K, WebP/KTX2 preferred.
- Draw calls: at most 50.
- Keep only the idle/talking animation clips needed by the examiner.

Runtime configuration:

```dotenv
NEXT_PUBLIC_SPELLIE_3D_ENABLED=false
NEXT_PUBLIC_SPELLIE_3D_MODEL_URL=/models/spellie/spellie-optimized.glb
```

`SpellieExaminer3D` dynamically loads `@google/model-viewer` only when the flag
is enabled and WebGL is available. A missing or invalid GLB falls back to the
existing 2D examiner image without interrupting the exam.
