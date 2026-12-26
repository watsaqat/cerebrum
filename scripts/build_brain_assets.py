#!/usr/bin/env python3
"""
Build real human MRI 3D brain assets from FreeSurfer fsaverage / fsaverage6.

Outputs in public/assets/brain/:
  - cortex_lh.bin
  - cortex_rh.bin
  - subcortical.bin
  - manifest.json

Coordinate transform (FreeSurfer tkregister surface RAS mm -> Three.js Y-up cm, det = +1):
  tx = -(rx - cx) / 10.0   (+X = Anatomical Left, -X = Anatomical Right)
  ty = +(rz - cz) / 10.0   (+Y = Superior / Up)
  tz = +(ry - cy) / 10.0   (+Z = Anterior / Frontal facing camera)

Sign conventions:
  sulc (Uint8): 0 = gyral crown, 255 = deepest sulcal fundus
  curv (Uint8): 0 = convex crown, 255 = concave valley
  normals (Int8): [-1, 1] -> [-127, 127], outward-facing
"""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path
from typing import Dict, List, Tuple

import nibabel as nib
import numpy as np
from scipy import sparse
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "public" / "assets" / "brain"

CANONICAL_DK_REGIONS = [
    "bankssts",
    "caudalanteriorcingulate",
    "caudalmiddlefrontal",
    "cuneus",
    "entorhinal",
    "fusiform",
    "inferiorparietal",
    "inferiortemporal",
    "isthmuscingulate",
    "lateraloccipital",
    "lateralorbitofrontal",
    "lingual",
    "medialorbitofrontal",
    "middletemporal",
    "parahippocampal",
    "paracentral",
    "parsopercularis",
    "parsorbitalis",
    "parstriangularis",
    "pericalcarine",
    "postcentral",
    "posteriorcingulate",
    "precentral",
    "precuneus",
    "rostralanteriorcingulate",
    "rostralmiddlefrontal",
    "superiorfrontal",
    "superiorparietal",
    "superiortemporal",
    "supramarginal",
    "frontalpole",
    "temporalpole",
    "transversetemporal",
    "insula",
]

# 19 subcortical / cerebellar / ventricular / commissural structures from aseg.mgz
SUBCORTICAL_SPECS: List[Tuple[str, str, List[int], int, float]] = [
    # (id, display_name, aseg_labels, step_size, gaussian_sigma)
    ("left_thalamus", "Left Thalamus", [10], 1, 0.8),
    ("right_thalamus", "Right Thalamus", [49], 1, 0.8),
    ("left_hippocampus", "Left Hippocampus", [17], 1, 0.8),
    ("right_hippocampus", "Right Hippocampus", [53], 1, 0.8),
    ("left_amygdala", "Left Amygdala", [18], 1, 0.75),
    ("right_amygdala", "Right Amygdala", [54], 1, 0.75),
    ("left_caudate", "Left Caudate Nucleus", [11], 1, 0.8),
    ("right_caudate", "Right Caudate Nucleus", [50], 1, 0.8),
    ("left_putamen", "Left Putamen", [12], 1, 0.8),
    ("right_putamen", "Right Putamen", [51], 1, 0.8),
    ("left_pallidum", "Left Globus Pallidus", [13], 1, 0.75),
    ("right_pallidum", "Right Globus Pallidus", [52], 1, 0.75),
    ("left_accumbens", "Left Nucleus Accumbens", [26], 1, 0.7),
    ("right_accumbens", "Right Nucleus Accumbens", [58], 1, 0.7),
    ("left_cerebellum", "Left Cerebellar Hemisphere", [7, 8], 2, 0.9),
    ("right_cerebellum", "Right Cerebellar Hemisphere", [46, 47], 2, 0.9),
    ("brainstem", "Brainstem", [16], 2, 0.85),
    ("ventricles", "Ventricular System (CSF)", [4, 5, 14, 15, 43, 44], 2, 0.75),
    ("corpus_callosum", "Corpus Callosum", [251, 252, 253, 254, 255], 1, 0.8),
]


def align4(offset: int) -> int:
    return (offset + 3) & ~3


def pad4(buf: bytearray) -> None:
    rem = len(buf) % 4
    if rem:
        buf.extend(b"\x00" * (4 - rem))


def transform_ras_to_three(coords_mm: np.ndarray, centroid_mm: np.ndarray) -> np.ndarray:
    """
    FreeSurfer tkregister RAS (mm) -> Three.js Y-up (cm), det = +1 rotation.
      tx = -(rx - cx) / 10.0  (+X = Anatomical Left)
      ty = +(rz - cz) / 10.0  (+Y = Superior/Up)
      tz = +(ry - cy) / 10.0  (+Z = Anterior/Frontal)
    """
    d = coords_mm.astype(np.float64) - centroid_mm.astype(np.float64)
    out = np.empty_like(d, dtype=np.float32)
    out[:, 0] = -d[:, 0] / 10.0
    out[:, 1] = d[:, 2] / 10.0
    out[:, 2] = d[:, 1] / 10.0
    return out


def compute_vertex_normals(verts: np.ndarray, faces: np.ndarray) -> np.ndarray:
    v0 = verts[faces[:, 0]].astype(np.float64)
    v1 = verts[faces[:, 1]].astype(np.float64)
    v2 = verts[faces[:, 2]].astype(np.float64)
    fn = np.cross(v1 - v0, v2 - v0)
    normals = np.zeros((len(verts), 3), dtype=np.float64)
    np.add.at(normals, faces[:, 0], fn)
    np.add.at(normals, faces[:, 1], fn)
    np.add.at(normals, faces[:, 2], fn)
    norms = np.linalg.norm(normals, axis=1, keepdims=True)
    norms = np.where(norms < 1e-12, 1.0, norms)
    return (normals / norms).astype(np.float32)


def signed_volume(verts: np.ndarray, faces: np.ndarray) -> float:
    v0 = verts[faces[:, 0]].astype(np.float64)
    v1 = verts[faces[:, 1]].astype(np.float64)
    v2 = verts[faces[:, 2]].astype(np.float64)
    return float(np.sum(np.einsum("ij,ij->i", v0, np.cross(v1, v2))) / 6.0)


def ensure_outward_winding(
    verts: np.ndarray, faces: np.ndarray, name: str, closed: bool = True
) -> Tuple[np.ndarray, np.ndarray]:
    faces = np.asarray(faces, dtype=np.int32).copy()
    normals = compute_vertex_normals(verts, faces)
    centroid = verts.mean(axis=0)
    dot_mean = float(np.mean(np.sum(normals * (verts - centroid), axis=1)))
    vol = signed_volume(verts, faces) if closed else dot_mean
    if (closed and vol < 0.0) or (not closed and dot_mean < 0.0):
        faces = faces[:, [0, 2, 1]].copy()
        normals = compute_vertex_normals(verts, faces)
        vol = signed_volume(verts, faces) if closed else dot_mean
        dot_mean = float(np.mean(np.sum(normals * (verts - centroid), axis=1)))
        print(f"  [winding] Flipped {name}: vol={vol:.3f}, dot_mean={dot_mean:.4f}")
    else:
        print(f"  [winding] OK {name}: vol={vol:.3f}, dot_mean={dot_mean:.4f}")
    return faces, normals


def filter_degenerate_faces(faces: np.ndarray, verts: np.ndarray) -> np.ndarray:
    a, b, c = faces[:, 0], faces[:, 1], faces[:, 2]
    distinct = (a != b) & (b != c) & (a != c)
    faces = faces[distinct]
    v0, v1, v2 = verts[faces[:, 0]], verts[faces[:, 1]], verts[faces[:, 2]]
    area2 = np.linalg.norm(np.cross(v1 - v0, v2 - v0), axis=1)
    return faces[area2 > 1e-10]


def build_umbrella_matrix(n_verts: int, faces: np.ndarray) -> sparse.csr_matrix:
    i = np.concatenate([faces[:, 0], faces[:, 1], faces[:, 2], faces[:, 1], faces[:, 2], faces[:, 0]])
    j = np.concatenate([faces[:, 1], faces[:, 2], faces[:, 0], faces[:, 0], faces[:, 1], faces[:, 2]])
    # Deduplicate undirected edges
    data = np.ones(len(i), dtype=np.float64)
    adj = sparse.csr_matrix((data, (i, j)), shape=(n_verts, n_verts))
    adj.data[:] = 1.0
    deg = np.asarray(adj.sum(axis=1)).ravel()
    inv_deg = np.where(deg > 0, 1.0 / deg, 0.0)
    w = sparse.diags(inv_deg) @ adj
    return w.tocsr()


def taubin_smooth(
    verts: np.ndarray,
    faces: np.ndarray,
    iterations: int = 12,
    lam: float = 0.5,
    mu: float = -0.53,
) -> np.ndarray:
    v = verts.astype(np.float64).copy()
    w = build_umbrella_matrix(len(v), faces)
    for _ in range(iterations):
        v = v + lam * (w @ v - v)
        v = v + mu * (w @ v - v)
    return v.astype(np.float32)


def pack_int8_normals(normals: np.ndarray) -> np.ndarray:
    return np.round(np.clip(normals, -1.0, 1.0) * 127.0).astype(np.int8)


def robust_normalize_u8(values: np.ndarray, low_pct: float = 2.0, high_pct: float = 98.0) -> np.ndarray:
    lo = float(np.percentile(values, low_pct))
    hi = float(np.percentile(values, high_pct))
    if hi - lo < 1e-8:
        return np.full(len(values), 128, dtype=np.uint8)
    norm = np.clip((values - lo) / (hi - lo), 0.0, 1.0)
    return np.round(norm * 255.0).astype(np.uint8)


def verify_and_orient_sulc(
    sulc: np.ndarray, pial_verts: np.ndarray, label: str
) -> np.ndarray:
    """
    Guarantee CONVENTION: 0 = gyral crown, 255 = deepest sulcal fundus.
    Gyral crowns lie further from the hemisphere centroid than deep sulcal fundi.
    Therefore, sulc should be NEGATIVELY correlated with radial distance from centroid
    (i.e. higher sulc -> smaller radius -> deeper inside a sulcus).
    """
    centroid = pial_verts.mean(axis=0)
    rad = np.linalg.norm(pial_verts - centroid, axis=1)
    # Also compare top vs bottom decile of sulc
    s = np.asarray(sulc, dtype=np.float64).copy()
    corr = float(np.corrcoef(s, rad)[0, 1])
    hi_rad = float(rad[s >= np.percentile(s, 85)].mean())
    lo_rad = float(rad[s <= np.percentile(s, 15)].mean())
    print(f"  [sulc check {label}] raw corr(sulc, radius)={corr:+.4f}, rad(hi_sulc)={hi_rad:.3f}, rad(lo_sulc)={lo_rad:.3f}")
    if corr > 0.0:
        s = -s
        corr = -corr
        hi_rad, lo_rad = lo_rad, hi_rad
        print(f"  [sulc check {label}] FLIPPED sign so 0=crown, 255=deep sulcus (new corr={corr:+.4f})")
    else:
        print(f"  [sulc check {label}] Sign verified OK (0=crown, 255=deep sulcus)")
    return robust_normalize_u8(s, 2.0, 98.0)


def verify_and_orient_curv(
    curv: np.ndarray, pial_verts: np.ndarray, faces: np.ndarray, normals: np.ndarray, label: str
) -> np.ndarray:
    """
    Guarantee CONVENTION: 0 = convex gyral crown, 255 = concave sulcal valley.
    For discrete Laplacian L(v) = avg(neighbors) - v:
      - On a CONVEX crown, neighbors lie inward -> dot(L(v), outward_normal) < 0.
      - On a CONCAVE valley, neighbors lie outward -> dot(L(v), outward_normal) > 0.
    So curv should be POSITIVELY correlated with dot(L(v), outward_normal).
    """
    w = build_umbrella_matrix(len(pial_verts), faces)
    lap = (w @ pial_verts.astype(np.float64)) - pial_verts.astype(np.float64)
    concavity = np.sum(lap * normals.astype(np.float64), axis=1)
    c = np.asarray(curv, dtype=np.float64).copy()
    corr = float(np.corrcoef(c, concavity)[0, 1])
    print(f"  [curv check {label}] raw corr(curv, concavity)={corr:+.4f}")
    if corr < 0.0:
        c = -c
        corr = -corr
        print(f"  [curv check {label}] FLIPPED sign so 0=convex crown, 255=concave valley (new corr={corr:+.4f})")
    else:
        print(f"  [curv check {label}] Sign verified OK (0=convex crown, 255=concave valley)")
    return robust_normalize_u8(c, 2.0, 98.0)


def read_annot_mapped(
    annot_path: Path,
    region_list: List[str],
    n_target: int,
    fs_pial_mm: np.ndarray,
    fs6_pial_mm: np.ndarray,
    fs_sphere_path: Path | None,
    fs6_sphere_path: str | None,
    hemi: str,
) -> np.ndarray:
    labels, _ctab, raw_names = nib.freesurfer.read_annot(str(annot_path))
    decoded = [
        (n.decode("utf-8") if isinstance(n, (bytes, bytearray)) else str(n)).strip().lower()
        for n in raw_names
    ]
    name_to_canonical_id: Dict[str, int] = {r: idx for idx, r in enumerate(region_list)}

    # Check if first n_target vertices of fsaverage match fsaverage6 directly
    max_pial_diff = float(np.max(np.linalg.norm(fs6_pial_mm - fs_pial_mm[:n_target], axis=1)))
    if max_pial_diff < 1.0:
        print(f"  [aparc {hemi}] Direct prefix match! max |fs6 - fs[:{n_target}]| = {max_pial_diff:.4f} mm")
        mapped_labels = labels[:n_target]
    elif fs_sphere_path is not None and fs6_sphere_path is not None and fs_sphere_path.exists():
        print(f"  [aparc {hemi}] Prefix diff {max_pial_diff:.3f} mm >= 1.0; using sphere cKDTree")
        fs_sph, _ = load_surface_pair(fs_sphere_path)
        fs6_sph, _ = load_surface_pair(fs6_sphere_path)
        # Normalize both spheres to unit radius so nearest-neighbor is purely angular
        fs_sph_u = fs_sph / np.maximum(np.linalg.norm(fs_sph, axis=1, keepdims=True), 1e-8)
        fs6_sph_u = fs6_sph / np.maximum(np.linalg.norm(fs6_sph, axis=1, keepdims=True), 1e-8)
        tree = cKDTree(fs_sph_u)
        dists, idx = tree.query(fs6_sph_u, k=1)
        print(f"  [aparc {hemi}] Sphere NN angular dist: max={dists.max():.5f}, median={np.median(dists):.5f}")
        mapped_labels = labels[idx]
    else:
        print(f"  [aparc {hemi}] Prefix diff {max_pial_diff:.3f} mm >= 1.0; using pial cKDTree")
        tree = cKDTree(fs_pial_mm)
        _, idx = tree.query(fs6_pial_mm, k=1)
        mapped_labels = labels[idx]

    out_ids = np.zeros(n_target, dtype=np.uint8)
    for local_idx, name in enumerate(decoded):
        cid = name_to_canonical_id.get(name, 0)
        out_ids[mapped_labels == local_idx] = cid
    # Negative labels (unlabeled medial wall) -> 0 ('unknown')
    out_ids[mapped_labels < 0] = 0
    return out_ids


def load_scalar_fs6(
    fs6_val: np.ndarray | str | None,
    fs_path: Path,
    n_target: int,
    fs_pial_mm: np.ndarray,
    fs6_pial_mm: np.ndarray,
    label: str,
) -> np.ndarray:
    fs_data = nib.freesurfer.read_morph_data(str(fs_path)).astype(np.float64)
    if fs6_val is not None:
        if isinstance(fs6_val, (str, Path)):
            p = str(fs6_val)
            if ".gii" in p:
                arr = nib.load(p).darrays[0].data.astype(np.float64)
            else:
                arr = nib.freesurfer.read_morph_data(p).astype(np.float64)
        else:
            arr = np.asarray(fs6_val, dtype=np.float64)
        if len(arr) == n_target and np.all(np.isfinite(arr)):
            print(f"  [scalar {label}] Loaded fsaverage6 directly ({len(arr)} verts)")
            return arr

    max_pial_diff = float(np.max(np.linalg.norm(fs6_pial_mm - fs_pial_mm[:n_target], axis=1)))
    if max_pial_diff < 1.0:
        print(f"  [scalar {label}] Mapped from fsaverage[:{n_target}] (max diff {max_pial_diff:.4f} mm)")
        return fs_data[:n_target]
    print(f"  [scalar {label}] Mapped via pial cKDTree (max diff {max_pial_diff:.3f} mm)")
    tree = cKDTree(fs_pial_mm)
    _, idx = tree.query(fs6_pial_mm, k=1)
    return fs_data[idx]


def fetch_freesurfer_data():
    import mne
    from nilearn import datasets as nld

    print("[1/5] Fetching FreeSurfer fsaverage (MNE) & fsaverage6 (nilearn)...")
    fs_dir = Path(mne.datasets.fetch_fsaverage(verbose=True))
    fs6 = nld.fetch_surf_fsaverage("fsaverage6")
    return fs_dir, fs6


def load_surface_pair(path_like) -> Tuple[np.ndarray, np.ndarray]:
    p = str(path_like)
    if ".gii" in p:
        g = nib.load(p)
        coords = g.darrays[0].data.astype(np.float64)
        faces = g.darrays[1].data.astype(np.int32)
        return coords, faces
    coords, faces = nib.freesurfer.read_geometry(p)
    return coords.astype(np.float64), faces.astype(np.int32)


def pack_cortex_bin(
    out_path: Path,
    pial_pos: np.ndarray,
    infl_pos: np.ndarray,
    pial_nrm: np.ndarray,
    infl_nrm: np.ndarray,
    sulc_u8: np.ndarray,
    curv_u8: np.ndarray,
    region_u8: np.ndarray,
    faces: np.ndarray,
) -> Dict:
    n_verts = int(len(pial_pos))
    n_tris = int(len(faces))
    use_u16 = n_verts < 65535
    index_type = "uint16" if use_u16 else "uint32"
    idx_arr = faces.astype(np.uint16 if use_u16 else np.uint32).ravel()

    buf = bytearray()

    def write_section(arr: np.ndarray) -> Tuple[int, int]:
        pad4(buf)
        offset = len(buf)
        raw = arr.tobytes()
        buf.extend(raw)
        return offset, len(raw)

    off_pial_pos, len_pial_pos = write_section(pial_pos.astype(np.float32))
    off_infl_pos, len_infl_pos = write_section(infl_pos.astype(np.float32))
    off_pial_nrm, len_pial_nrm = write_section(pack_int8_normals(pial_nrm))
    off_infl_nrm, len_infl_nrm = write_section(pack_int8_normals(infl_nrm))
    off_sulc, len_sulc = write_section(sulc_u8.astype(np.uint8))
    off_curv, len_curv = write_section(curv_u8.astype(np.uint8))
    off_region, len_region = write_section(region_u8.astype(np.uint8))
    off_idx, len_idx = write_section(idx_arr)
    pad4(buf)

    out_path.write_bytes(buf)

    bbox_min = [round(float(x), 4) for x in pial_pos.min(axis=0)]
    bbox_max = [round(float(x), 4) for x in pial_pos.max(axis=0)]
    pial_centroid = [round(float(x), 4) for x in pial_pos.mean(axis=0)]
    infl_centroid = [round(float(x), 4) for x in infl_pos.mean(axis=0)]

    return {
        "file": out_path.name,
        "byteLength": len(buf),
        "vertexCount": n_verts,
        "indexCount": int(len(idx_arr)),
        "triangleCount": n_tris,
        "indexType": index_type,
        "offsets": {
            "pialPositions": off_pial_pos,
            "inflatedPositions": off_infl_pos,
            "pialNormals": off_pial_nrm,
            "inflatedNormals": off_infl_nrm,
            "sulc": off_sulc,
            "curv": off_curv,
            "regionId": off_region,
            "indices": off_idx,
        },
        "pialCentroid": pial_centroid,
        "inflatedCentroid": infl_centroid,
        "boundingBox": {
            "min": bbox_min,
            "max": bbox_max,
        },
    }


def extract_subcortical(aseg_path: Path, brain_centroid_mm: np.ndarray, out_path: Path) -> Dict[str, Dict]:
    print("[4/5] Extracting 19 subcortical/cerebellar/ventricular meshes from aseg.mgz...")
    img = nib.load(str(aseg_path))
    data = np.asarray(img.dataobj)
    # CRITICAL: FreeSurfer tkregister vox2ras_tkr (NEVER img.affine!)
    M = img.header.get_vox2ras_tkr().astype(np.float64)
    print(f"  aseg shape={data.shape}, vox2ras_tkr diag={np.round(np.diag(M), 3).tolist()}")

    buf = bytearray()
    info_map: Dict[str, Dict] = {}

    def write_section(arr: np.ndarray) -> Tuple[int, int]:
        pad4(buf)
        offset = len(buf)
        raw = arr.tobytes()
        buf.extend(raw)
        return offset, len(raw)

    for struct_id, display_name, labels, step_size, sigma in SUBCORTICAL_SPECS:
        mask = np.isin(data, labels)
        vox_count = int(mask.sum())
        if vox_count == 0:
            raise RuntimeError(f"Empty aseg mask for {struct_id} (labels={labels})")

        nz = np.argwhere(mask)
        pad = 3
        i0, j0, k0 = np.maximum(nz.min(axis=0) - pad, 0)
        i1, j1, k1 = np.minimum(nz.max(axis=0) + pad + 1, data.shape)

        crop = mask[i0:i1, j0:j1, k0:k1].astype(np.float32)
        smooth = gaussian_filter(crop, sigma=sigma)

        # Pad outer boundary by 1 zero voxel so every surface is guaranteed closed & watertight
        smooth_padded = np.pad(smooth, pad_width=1, mode="constant", constant_values=0.0)
        verts_crop, faces, _nrm, _vals = marching_cubes(
            smooth_padded, level=0.45, spacing=(1.0, 1.0, 1.0), step_size=step_size
        )
        # Shift back from padded crop coordinates to full aseg voxel indices
        verts_vox = verts_crop - 1.0 + np.array([i0, j0, k0], dtype=np.float64)
        faces = faces.astype(np.int32)

        # Apply 12 iterations Taubin smoothing in voxel space (uniform isotropic 1mm grid)
        verts_vox = taubin_smooth(verts_vox, faces, iterations=12, lam=0.5, mu=-0.53).astype(np.float64)

        # Transform voxel -> FreeSurfer tkregister surface RAS mm -> Three.js Y-up cm
        ones = np.ones((len(verts_vox), 1), dtype=np.float64)
        verts_ras = (np.hstack([verts_vox, ones]) @ M.T)[:, :3]
        verts_three = transform_ras_to_three(verts_ras, brain_centroid_mm)

        assert np.all(np.isfinite(verts_three)), f"Non-finite vertices in {struct_id}"
        faces = filter_degenerate_faces(faces, verts_three)
        faces, normals = ensure_outward_winding(verts_three, faces, struct_id, closed=True)

        # If vertex count > 3500 for cerebellum/large structures we already used step_size=2; check stats
        n_verts = int(len(verts_three))
        n_tris = int(len(faces))
        assert faces.min() >= 0 and faces.max() < n_verts, f"Invalid face indices in {struct_id}"

        use_u16 = n_verts < 65535
        index_type = "uint16" if use_u16 else "uint32"
        idx_arr = faces.astype(np.uint16 if use_u16 else np.uint32).ravel()

        off_pos, len_pos = write_section(verts_three.astype(np.float32))
        off_nrm, len_nrm = write_section(pack_int8_normals(normals))
        off_idx, len_idx = write_section(idx_arr)

        centroid = [round(float(x), 4) for x in verts_three.mean(axis=0)]
        bmin = [round(float(x), 4) for x in verts_three.min(axis=0)]
        bmax = [round(float(x), 4) for x in verts_three.max(axis=0)]

        info_map[struct_id] = {
            "id": struct_id,
            "name": display_name,
            "labelIds": labels,
            "vertexCount": n_verts,
            "indexCount": int(len(idx_arr)),
            "triangleCount": n_tris,
            "indexType": index_type,
            "offsets": {
                "positions": off_pos,
                "normals": off_nrm,
                "indices": off_idx,
            },
            "centroid": centroid,
            "boundingBox": {
                "min": bmin,
                "max": bmax,
            },
        }
        print(
            f"  {struct_id:18s}: vox={vox_count:6d}  verts={n_verts:5d}  tris={n_tris:5d}  "
            f"centroid=({centroid[0]:+.2f}, {centroid[1]:+.2f}, {centroid[2]:+.2f})"
        )

    pad4(buf)
    out_path.write_bytes(buf)
    print(f"  Wrote {out_path} ({len(buf):,} bytes = {len(buf) / 1024:.1f} KB)")
    return info_map


def run_alignment_checks(
    lh_info: Dict,
    rh_info: Dict,
    lh_infl_min_x: float,
    rh_infl_max_x: float,
    sub_map: Dict[str, Dict],
) -> None:
    print("\n[5/5] MANDATORY ALIGNMENT SELF-CHECKS")

    lh_cx = lh_info["pialCentroid"][0]
    rh_cx = rh_info["pialCentroid"][0]
    print(f"  LH cortex centroid: {lh_info['pialCentroid']} (expect +X)")
    print(f"  RH cortex centroid: {rh_info['pialCentroid']} (expect -X)")
    assert lh_cx > 1.0, f"Expected LH +X, got {lh_cx}"
    assert rh_cx < -1.0, f"Expected RH -X, got {rh_cx}"

    # Inflated separation check (no overlap across x=0)
    print(f"  Inflated X range: LH minX={lh_infl_min_x:+.3f}, RH maxX={rh_infl_max_x:+.3f} (expect LH>0, RH<0)")
    assert lh_infl_min_x > 0.0 and rh_infl_max_x < 0.0, "Inflated hemispheres overlap across x=0!"

    for side in ("left", "right"):
        thal = sub_map[f"{side}_thalamus"]["centroid"]
        dist = float(np.linalg.norm(thal))
        print(f"  {side}_thalamus centroid: {thal}, dist={dist:.3f} cm")
        assert 0.6 <= abs(thal[0]) <= 2.2, f"{side}_thalamus |x|={abs(thal[0])} outside [0.6, 2.2]"
        assert -1.5 <= thal[1] <= 1.5, f"{side}_thalamus y={thal[1]} outside [-1.5, 1.5]"
        assert dist < 2.5, f"{side}_thalamus dist={dist} >= 2.5 cm"

    for side in ("left", "right"):
        cb = sub_map[f"{side}_cerebellum"]["centroid"]
        print(f"  {side}_cerebellum centroid: {cb}")
        assert cb[1] < -2.0, f"{side}_cerebellum y={cb[1]} not < -2.0"
        assert cb[2] < -2.0, f"{side}_cerebellum z={cb[2]} not < -2.0"

    bs_min_y = sub_map["brainstem"]["boundingBox"]["min"][1]
    print(f"  brainstem min_y: {bs_min_y:.3f} cm (expect < -4.0)")
    assert bs_min_y < -4.0, f"brainstem min_y={bs_min_y} not < -4.0"

    # Extra sanity: corpus callosum midline, hippocampus posterior-inferior to amygdala
    cc = sub_map["corpus_callosum"]["centroid"]
    print(f"  corpus_callosum centroid: {cc} (expect near x=0)")
    assert abs(cc[0]) < 0.8, f"corpus_callosum off midline: {cc[0]}"

    for side in ("left", "right"):
        hipp = sub_map[f"{side}_hippocampus"]["centroid"]
        amyg = sub_map[f"{side}_amygdala"]["centroid"]
        print(f"  {side}: amygdala z={amyg[2]:+.2f} vs hippocampus z={hipp[2]:+.2f} (expect amyg anterior)")
        assert amyg[2] > hipp[2], f"{side} amygdala should be anterior to hippocampus"

    print("  ALL ALIGNMENT SELF-CHECKS PASSED!\n")


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    fs_dir, fs6 = fetch_freesurfer_data()

    print("[2/5] Loading FreeSurfer fsaverage & fsaverage6 cortical surfaces...")
    fs_pial_lh, _ = nib.freesurfer.read_geometry(str(fs_dir / "surf" / "lh.pial"))
    fs_pial_rh, _ = nib.freesurfer.read_geometry(str(fs_dir / "surf" / "rh.pial"))
    # Unified brain centroid in FreeSurfer surface RAS mm
    brain_centroid_mm = np.vstack([fs_pial_lh, fs_pial_rh]).mean(axis=0)
    print(f"  Unified brain centroid (RAS mm): {np.round(brain_centroid_mm, 3).tolist()}")

    # Determine canonical cortical region list (index 0 = 'unknown', then 34 DK regions, then corpuscallosum if present)
    cortical_region_ids = ["unknown"] + CANONICAL_DK_REGIONS + ["corpuscallosum"]
    print(f"  Canonical corticalRegionIds count: {len(cortical_region_ids)} (0=unknown, 1..34=DK, 35=corpuscallosum)")

    hemis_meta: Dict[str, Dict] = {}
    infl_bounds: Dict[str, Tuple[float, float]] = {}
    region_centroids: Dict[str, Dict[str, List[float]]] = {"lh": {}, "rh": {}}

    print("[3/5] Processing LH and RH cortical surfaces (fsaverage6)...")
    for hemi, fs_pial_full in (("lh", fs_pial_lh), ("rh", fs_pial_rh)):
        side = "left" if hemi == "lh" else "right"
        sign = 1.0 if hemi == "lh" else -1.0  # +X = Left, -X = Right

        fs6_pial_mm, faces = load_surface_pair(fs6[f"pial_{side}"])
        fs6_infl_mm, _ = load_surface_pair(fs6[f"infl_{side}"])
        n_verts = len(fs6_pial_mm)
        print(f"\n  --- Hemisphere {hemi.upper()} ({n_verts} verts, {len(faces)} faces) ---")

        pial_three = transform_ras_to_three(fs6_pial_mm, brain_centroid_mm)
        infl_raw_three = transform_ras_to_three(fs6_infl_mm, brain_centroid_mm)

        assert np.all(np.isfinite(pial_three)), f"Non-finite pial verts in {hemi}"
        assert np.all(np.isfinite(infl_raw_three)), f"Non-finite inflated verts in {hemi}"

        faces = filter_degenerate_faces(faces, pial_three)
        faces, pial_nrm = ensure_outward_winding(pial_three, faces, f"{hemi}_pial", closed=True)

        # Center inflated hemisphere around its transformed midpoint, scale ~0.78x,
        # and shift outward along X so LH (+X) and RH (-X) stay cleanly separated without overlap at x=0
        infl_centered = infl_raw_three - infl_raw_three.mean(axis=0)
        pial_centroid = pial_three.mean(axis=0)
        # First apply target scale 0.78
        scale = 0.78
        infl_scaled = infl_centered * scale
        half_x = float(max(abs(infl_scaled[:, 0].min()), abs(infl_scaled[:, 0].max())))
        # Keep offset at least 1.8 cm, and guarantee inner edge clears x=0 by >= 0.45 cm
        infl_offset_x = sign * max(1.8, half_x + 0.45)
        infl_three = infl_scaled.copy()
        infl_three[:, 0] += infl_offset_x
        infl_three[:, 1] += pial_centroid[1] * 0.25
        infl_three[:, 2] += pial_centroid[2] * 0.25
        infl_nrm = compute_vertex_normals(infl_three, faces)
        # Ensure inflated normals also point outward
        infl_dot = float(np.mean(np.sum(infl_nrm * (infl_three - infl_three.mean(axis=0)), axis=1)))
        if infl_dot < 0.0:
            infl_nrm = -infl_nrm
        print(
            f"  [inflated {hemi}] scale={scale}, offset_x={infl_offset_x:+.3f}, "
            f"x=[{infl_three[:,0].min():+.2f}, {infl_three[:,0].max():+.2f}], "
            f"y=[{infl_three[:,1].min():+.2f}, {infl_three[:,1].max():+.2f}], "
            f"z=[{infl_three[:,2].min():+.2f}, {infl_three[:,2].max():+.2f}], dot={infl_dot:.3f}"
        )

        # Load & verify sulc / curv conventions
        sulc_raw = load_scalar_fs6(
            fs6.get(f"sulc_{side}"),
            fs_dir / "surf" / f"{hemi}.sulc",
            n_verts,
            fs_pial_full,
            fs6_pial_mm,
            f"{hemi}.sulc",
        )
        curv_raw = load_scalar_fs6(
            fs6.get(f"curv_{side}"),
            fs_dir / "surf" / f"{hemi}.curv",
            n_verts,
            fs_pial_full,
            fs6_pial_mm,
            f"{hemi}.curv",
        )
        sulc_u8 = verify_and_orient_sulc(sulc_raw, pial_three, hemi)
        curv_u8 = verify_and_orient_curv(curv_raw, pial_three, faces, pial_nrm, hemi)

        # Map aparc.annot Desikan-Killiany labels
        region_u8 = read_annot_mapped(
            fs_dir / "label" / f"{hemi}.aparc.annot",
            cortical_region_ids,
            n_verts,
            fs_pial_full,
            fs6_pial_mm,
            fs_dir / "surf" / f"{hemi}.sphere",
            fs6.get(f"sphere_{side}"),
            hemi,
        )

        # Record surface centroids per region (project mean to closest actual vertex on pial surface)
        found_regions = 0
        for rid, rname in enumerate(cortical_region_ids):
            if rname == "unknown":
                continue
            mask = region_u8 == rid
            if not np.any(mask):
                continue
            pts = pial_three[mask]
            mean_pt = pts.mean(axis=0)
            # Snap to nearest vertex belonging to the region so anchors sit right on cortex
            dists = np.linalg.norm(pts - mean_pt, axis=1)
            surf_pt = pts[int(np.argmin(dists))]
            region_centroids[hemi][rname] = [round(float(x), 4) for x in surf_pt]
            found_regions += 1
        print(f"  [aparc {hemi}] Populated {found_regions} labeled regions (expected 34 DK + corpuscallosum)")

        out_bin = OUT_DIR / f"cortex_{hemi}.bin"
        meta = pack_cortex_bin(
            out_bin,
            pial_three,
            infl_three,
            pial_nrm,
            infl_nrm,
            sulc_u8,
            curv_u8,
            region_u8,
            faces,
        )
        hemis_meta[hemi] = meta
        infl_bounds[hemi] = (float(infl_three[:, 0].min()), float(infl_three[:, 0].max()))
        print(
            f"  Wrote {out_bin.name} ({meta['byteLength']:,} bytes = {meta['byteLength'] / 1024:.1f} KB, "
            f"{meta['vertexCount']} verts, {meta['triangleCount']} tris, {meta['indexType']})"
        )

    sub_bin = OUT_DIR / "subcortical.bin"
    sub_map = extract_subcortical(fs_dir / "mri" / "aseg.mgz", brain_centroid_mm, sub_bin)

    run_alignment_checks(hemis_meta["lh"], hemis_meta["rh"], infl_bounds["lh"][0], infl_bounds["rh"][1], sub_map)

    all_mins = [
        hemis_meta["lh"]["boundingBox"]["min"],
        hemis_meta["rh"]["boundingBox"]["min"],
    ] + [s["boundingBox"]["min"] for s in sub_map.values()]
    all_maxs = [
        hemis_meta["lh"]["boundingBox"]["max"],
        hemis_meta["rh"]["boundingBox"]["max"],
    ] + [s["boundingBox"]["max"] for s in sub_map.values()]
    global_bbox = {
        "min": [round(float(min(m[i] for m in all_mins)), 4) for i in range(3)],
        "max": [round(float(max(m[i] for m in all_maxs)), 4) for i in range(3)],
    }

    manifest = {
        "version": "1.0.0",
        "source": "FreeSurfer fsaverage (MNE) + fsaverage6 (nilearn), Desikan-Killiany aparc + aseg.mgz",
        "coordinateSystem": "Three.js Y-up cm from FreeSurfer tkregister RAS mm (+X=Left, +Y=Superior, +Z=Anterior, det=+1)",
        "units": "cm",
        "brainCentroidRAS": [round(float(x), 4) for x in brain_centroid_mm],
        "corticalRegionIds": cortical_region_ids,
        "hemispheres": hemis_meta,
        "regionCentroids": region_centroids,
        "subcortical": {
            "file": sub_bin.name,
            "byteLength": sub_bin.stat().st_size,
            "structures": sub_map,
        },
        "globalBoundingBox": global_bbox,
    }

    manifest_path = OUT_DIR / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"Wrote {manifest_path} ({manifest_path.stat().st_size:,} bytes)")
    print("DONE!")


if __name__ == "__main__":
    main()
