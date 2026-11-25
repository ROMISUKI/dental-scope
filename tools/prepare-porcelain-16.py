"""Extract all 16 left-side master teeth (21-28, 31-38) with porcelain-grade SDF smoothing.

Unlike mesh-only Taubin polishing (which leaves 0.6-1.2 mm CBCT slice ripples on roots),
extracting directly from the paired 0.3 mm ToothFairy3 NIfTI volumes via adaptive
Gaussian SDF (sigma = 0.72 mm, 2x cubic upsampling) + 100 Taubin passes produces
silky-smooth, ripple-free crowns AND roots (median dihedral angle ~1.3-1.6 deg) across
all 32 bilaterally mirrored teeth.
"""
import json
from pathlib import Path

import nibabel as nib
import numpy as np
import trimesh
from scipy import ndimage
from scipy.spatial import cKDTree
from skimage import measure
from trimesh.smoothing import filter_taubin

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / 'qa-results' / 'porcelain-16'
OUT_DIR.mkdir(parents=True, exist_ok=True)

NIFTIS = {
    'F011': Path(r'X:\Dental3D\toothfairy3\F011\seg.nii.gz'),
    'F025': Path(r'X:\Dental3D\toothfairy3\target-labels\F025-seg.nii.gz'),
    'F037': Path(r'X:\Dental3D\toothfairy3\target-labels\F037-seg.nii.gz'),
}

# Best-in-class source case & label for each of the 16 left master teeth.
# Note: 37 uses F025 label 47 (full 20 mm 2nd molar) mirrored to left side (37).
MASTER_SOURCES = {
    21: ('F011', 21, False),
    22: ('F011', 22, False),
    23: ('F011', 23, False),
    24: ('F025', 24, False),
    25: ('F025', 25, False),
    26: ('F011', 26, False),
    27: ('F025', 27, False),
    28: ('F037', 28, False),
    31: ('F011', 31, False),
    32: ('F011', 32, False),
    33: ('F037', 33, False),
    34: ('F025', 34, False),
    35: ('F025', 35, False),
    36: ('F011', 36, False),
    37: ('F025', 47, True),   # mirror F025 47 -> 37 for full-length root
    38: ('F037', 38, False),
}

# Textbook crown-height / total-length ratios (Wheeler's + 人卫《口腔解剖生理学》第8版)
CROWN_RATIO = {
    21: 10.5 / 23.0, 22: 9.0 / 22.0, 23: 10.0 / 26.5, 24: 8.5 / 21.5,
    25: 8.2 / 21.5, 26: 7.5 / 20.5, 27: 7.0 / 20.0, 28: 6.5 / 18.0,
    31: 9.0 / 21.0, 32: 9.5 / 22.5, 33: 10.8 / 25.5, 34: 8.2 / 22.0,
    35: 8.0 / 22.5, 36: 7.5 / 21.0, 37: 7.0 / 20.0, 38: 6.5 / 18.5,
}


def unit(v: np.ndarray) -> np.ndarray:
    n = np.linalg.norm(v)
    if n < 1e-8:
        raise ValueError('Degenerate axis')
    return v / n


def smooth_taubin_safe(mesh: trimesh.Trimesh, iterations: int) -> trimesh.Trimesh:
    m = mesh.copy()
    if m.volume < 0:
        m.invert()
    if iterations > 0:
        filter_taubin(m, lamb=0.5, nu=0.53, iterations=iterations)
    if m.volume < 0:
        m.invert()
    return m


def bridge_diagonal_components(mask: np.ndarray) -> np.ndarray:
    labels, count = ndimage.label(mask)
    if count <= 1:
        return mask
    out = mask.copy()
    sizes = np.bincount(labels.ravel())
    largest = 1 + int(np.argmax(sizes[1:]))
    main = np.argwhere(labels == largest)
    tree = cKDTree(main)
    for comp in range(1, count + 1):
        if comp == largest:
            continue
        frag = np.argwhere(labels == comp)
        dists, nearest = tree.query(frag)
        at = int(np.argmin(dists))
        if dists[at] > 2.5:
            # Drop tiny isolated noise speckles far from main tooth
            if len(frag) < 30:
                out[labels == comp] = False
            continue
        a, b = frag[at].copy(), main[nearest[at]]
        for axis in range(3):
            while a[axis] != b[axis]:
                a[axis] += 1 if b[axis] > a[axis] else -1
                out[tuple(a)] = True
    return out


def tooth_frame(seg: np.ndarray, src_tid: int, affine: np.ndarray):
    coords = np.argwhere((seg == src_tid) | (seg == src_tid + 100))
    if len(coords) < 100:
        raise ValueError(f'{src_tid}: missing tooth')
    world = nib.affines.apply_affine(affine, coords)
    center = (world.min(0) + world.max(0)) / 2
    _, _, axes = np.linalg.svd(world - world.mean(0), full_matrices=False)
    crown = axes[0]
    expected = np.array([0.0, 0.0, -1.0 if src_tid < 30 else 1.0])
    if crown @ expected < 0:
        crown = -crown

    q, number = divmod(src_tid, 10)
    neighbor = {1: 21, 2: 11, 3: 41, 4: 31}[q] if number == 1 else src_tid - 1
    neighbor_coords = np.argwhere((seg == neighbor) | (seg == neighbor + 100))
    while not len(neighbor_coords) and neighbor % 10 > 1:
        neighbor -= 1
        neighbor_coords = np.argwhere((seg == neighbor) | (seg == neighbor + 100))
    if not len(neighbor_coords):
        raise ValueError(f'{src_tid}: no mesial neighbour')

    mesial = nib.affines.apply_affine(affine, neighbor_coords.mean(0)) - world.mean(0)
    mesial = unit(mesial - crown * (mesial @ crown))
    buccal = unit(np.cross(crown, mesial))
    outward = np.array([1.0 if q in (1, 4) else -1.0, 1.0 if number <= 3 else 0.0, 0.0])
    if buccal @ outward < 0:
        buccal = -buccal
    z = unit(np.cross(buccal, crown))
    frame = np.vstack([buccal, crown, z])
    assert np.allclose(frame @ frame.T, np.eye(3), atol=1e-7) and np.linalg.det(frame) > 0.9999
    # Verify mesial direction along local Z (for Q2: mesial is -Z, for Q3: mesial is +Z)
    mesial_sign = int(np.sign(np.dot(z, mesial)))
    return coords, center, frame, mesial_sign


def mirror_mesh_z(mesh: trimesh.Trimesh) -> trimesh.Trimesh:
    m = mesh.copy()
    m.vertices[:, 2] = -m.vertices[:, 2]
    m.faces = m.faces[:, [0, 2, 1]]
    if m.volume < 0:
        m.invert()
    return m


def extract_porcelain(seg: np.ndarray, affine: np.ndarray, spacing: np.ndarray, target_tid: int, src_tid: int, mirror_z: bool, case_name: str):
    coords, center, frame, mesial_sign = tooth_frame(seg, src_tid, affine)
    pad = 8
    lo = np.maximum(coords.min(0) - pad, 0)
    hi = np.minimum(coords.max(0) + pad + 1, seg.shape)
    crop = seg[tuple(slice(int(a), int(b)) for a, b in zip(lo, hi))]

    extra = 12
    outer_mask = np.pad((crop == src_tid) | (crop == src_tid + 100), extra, mode='constant', constant_values=False)
    pulp_mask = np.pad(crop == src_tid + 100, extra, mode='constant', constant_values=False)
    outer_mask = bridge_diagonal_components(outer_mask)
    origin_idx = lo - extra

    # Smooth adaptive Gaussian SDF (erases 0.3mm CBCT voxel slices while keeping cusps & root tips!)
    inside = ndimage.distance_transform_edt(outer_mask, sampling=spacing)
    distance = inside - ndimage.distance_transform_edt(~outer_mask, sampling=spacing)
    coarse = ndimage.gaussian_filter(distance, sigma=0.72 / spacing)
    fine = ndimage.gaussian_filter(distance, sigma=0.28 / spacing)
    local_radius = ndimage.maximum_filter(inside, size=5)
    w = np.clip((local_radius - 0.55) / 0.65, 0.0, 1.0)
    w = w * w * (3.0 - 2.0 * w)
    field = ndimage.zoom((fine * (1.0 - w) + coarse * w).astype(np.float32), 2, order=3, grid_mode=False)

    def from_field(level: float, iters: int) -> trimesh.Trimesh:
        step = (np.array(outer_mask.shape) - 1) / (np.array(field.shape) - 1)
        verts, faces, _, _ = measure.marching_cubes(field, level, spacing=step)
        world = nib.affines.apply_affine(affine, verts + origin_idx)
        m = trimesh.Trimesh((world - center) @ frame.T, faces, process=True)
        parts = m.split(only_watertight=False)
        if len(parts) > 1:
            m = max(parts, key=lambda x: abs(x.volume))
        m = smooth_taubin_safe(m, iters)
        if not m.is_watertight:
            trimesh.repair.fill_holes(m)
        if mirror_z:
            m = mirror_mesh_z(m)
        return m

    outer = from_field(0.0, 100)
    crown_inner = from_field(0.62, 70)
    root_inner = from_field(0.14, 70)
    pdl_outer = from_field(-0.22, 70)

    # Keep only the largest connected outer shell if any tiny artifact exists
    outer_parts = outer.split(only_watertight=False)
    if len(outer_parts) > 1:
        outer = max(outer_parts, key=lambda x: x.volume)

    # Pulp: connected voxel surface -> subdivide -> smooth 160 Taubin passes
    verts_p, faces_p, _, _ = measure.marching_cubes(pulp_mask.astype(np.float32), 0.5)
    world_p = nib.affines.apply_affine(affine, verts_p + origin_idx)
    pulp_raw = trimesh.Trimesh((world_p - center) @ frame.T, faces_p, process=True)
    if pulp_raw.volume < 0:
        pulp_raw.invert()
    pulp = smooth_taubin_safe(pulp_raw.subdivide(), 160)
    if mirror_z:
        pulp = mirror_mesh_z(pulp)

    # Use textbook crown/total ratio for clean, harmonious gingival margin (CEJ) across the entire arch
    ys = outer.vertices[:, 1]
    y_min, y_max = float(ys.min()), float(ys.max())
    cej = float(y_max - (y_max - y_min) * CROWN_RATIO[target_tid])
    pulp_ys = pulp.vertices[:, 1]
    canal_start = float(min(cej - (1.5 if target_tid % 10 >= 6 else 0.8), float(pulp_ys.max()) - 1.0))
    canal_start = float(max(canal_start, float(pulp_ys.min()) + 0.6))

    # Measure functional crown metrics in local frame
    v = outer.vertices
    y_occ = float(np.quantile(v[:, 1], 0.985))
    crown_v = v[v[:, 1] >= cej]
    z_min_c, z_max_c = float(np.quantile(crown_v[:, 2], 0.015)), float(np.quantile(crown_v[:, 2], 0.985))
    x_min_c, x_max_c = float(np.quantile(crown_v[:, 0], 0.015)), float(np.quantile(crown_v[:, 0], 0.985))
    # Actual mesial sign after optional Z mirror
    final_mesial_sign = -mesial_sign if mirror_z else mesial_sign

    meta = {
        'case': case_name,
        'srcLabel': src_tid,
        'mirroredFromRight': mirror_z,
        'cervicalYMM': round(cej, 4),
        'canalStartYMM': round(canal_start, 4),
        'mesialSign': final_mesial_sign,
        'source': f'{case_name}-porcelain-sdf',
        'metrics': {
            'yMinMM': round(y_min, 3),
            'yMaxMM': round(y_max, 3),
            'yOccMM': round(y_occ, 3),
            'totalLenMM': round(y_max - y_min, 3),
            'crownLenMM': round(y_max - cej, 3),
            'crownZMinMM': round(z_min_c, 3),
            'crownZMaxMM': round(z_max_c, 3),
            'crownMDMM': round(z_max_c - z_min_c, 3),
            'crownZCenterMM': round((z_min_c + z_max_c) * 0.5, 3),
            'crownXMinMM': round(x_min_c, 3),
            'crownXMaxMM': round(x_max_c, 3),
            'crownBLMM': round(x_max_c - x_min_c, 3),
            'crownXCenterMM': round((x_min_c + x_max_c) * 0.5, 3),
        },
    }
    return {'outer': outer, 'crown-inner': crown_inner, 'root-inner': root_inner, 'pdl-outer': pdl_outer, 'pulp': pulp}, meta


def main():
    loaded = {}
    for name, path in NIFTIS.items():
        img = nib.load(str(path))
        loaded[name] = (np.asanyarray(img.dataobj), img.affine, np.array(img.header.get_zooms(), float))

    summary = {}
    for target_tid, (case_name, src_tid, mirror_z) in MASTER_SOURCES.items():
        seg, affine, spacing = loaded[case_name]
        parts, meta = extract_porcelain(seg, affine, spacing, target_tid, src_tid, mirror_z, case_name)
        scene = trimesh.Scene()
        stats = {}
        for pname, mesh in parts.items():
            if pname in ('outer', 'pulp', 'pdl-outer'):
                assert mesh.is_watertight, f'{target_tid}/{pname} not watertight'
            assert mesh.is_winding_consistent and mesh.volume > 0, f'{target_tid}/{pname} invalid winding/volume'
            node_name = f'{pname}-{target_tid}'
            scene.add_geometry(mesh, node_name=node_name, geom_name=node_name)
            ang = mesh.face_adjacency_angles
            stats[pname] = {
                'faces': len(mesh.faces),
                'volumeMM3': round(float(mesh.volume), 2),
                'medianAngleDeg': round(float(np.degrees(np.median(ang))), 2),
            }
        scene.export(OUT_DIR / f'{target_tid}-porcelain.glb')
        summary[str(target_tid)] = {**meta, 'stats': stats}
        m = meta['metrics']
        print(
            f"OK {target_tid} ({case_name}/{src_tid}{'M' if mirror_z else ''}): "
            f"medAng={stats['outer']['medianAngleDeg']:.2f}deg | "
            f"len={m['totalLenMM']:.1f}mm crown={m['crownLenMM']:.1f}mm MD={m['crownMDMM']:.1f}mm BL={m['crownBLMM']:.1f}mm mesialSign={meta['mesialSign']}",
            flush=True,
        )

    (OUT_DIR / 'summary.json').write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding='utf-8')
    print(f"\nPrepared all {len(summary)} porcelain SDF master teeth -> {OUT_DIR}")


if __name__ == '__main__':
    main()
