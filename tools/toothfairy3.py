"""Audit paired TF3 labels and compare smoothing without changing production assets."""
import argparse
import hashlib
import json
from pathlib import Path

import nibabel as nib
import numpy as np
import trimesh
from scipy import ndimage
from scipy.spatial import cKDTree
from skimage import measure
from skimage.morphology import skeletonize
from trimesh.smoothing import filter_taubin

ROOT = Path(__file__).resolve().parents[1]
FDI = [q * 10 + n for q in range(1, 5) for n in range(1, 9)]
PRESETS = {
    'gentle': {'outer_sigma_mm': 0.27, 'outer_iterations': 12, 'pulp_iterations': 36},
    'smoother': {'outer_sigma_mm': 0.45, 'outer_iterations': 36, 'pulp_iterations': 120},
}


def save_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding='utf-8')


def load_case(case, label_file=None):
    label = nib.load(label_file or case / 'seg.nii.gz')
    image = None if label_file else nib.load(case / 'data.nii.gz')
    if image is not None and (label.shape != image.shape or not np.allclose(label.affine, image.affine)):
        raise ValueError('Tooth labels and CT do not share a physical grid')
    if label.header.get_xyzt_units()[0] not in ('mm', 'unknown'):
        raise ValueError('Expected millimetre coordinates')
    spacing = np.array(label.header.get_zooms(), float)
    if len(label.shape) != 3 or not np.allclose(spacing, 0.3):
        raise ValueError('This calibration has only been checked on 0.3 mm TF3 volumes')
    seg = np.asanyarray(label.dataobj)
    if not np.issubdtype(seg.dtype, np.integer):
        raise ValueError('Expected integer labels')
    return label, seg, spacing


def label_info(seg, box, value, spacing):
    if box is None:
        return {'voxels': 0}
    mask = seg[box] == value
    labels, count = ndimage.label(mask)
    lo = np.array([s.start for s in box])
    hi = np.array([s.stop - 1 for s in box])
    return {
        'voxels': int(mask.sum()), 'components6': int(count),
        'components26': int(ndimage.label(mask, np.ones((3, 3, 3)))[1]),
        'componentSizes6': sorted(np.bincount(labels.ravel())[1:].tolist(), reverse=True),
        'bboxMin': lo.tolist(), 'bboxMax': hi.tolist(),
        'bboxSizeMM': ((hi - lo + 1) * spacing).tolist(),
        'touchesVolumeEdge': bool(np.any(lo == 0) or np.any(hi == np.array(seg.shape) - 1)),
    }


def audit(case, image, seg, spacing, label_file=None):
    boxes = ndimage.find_objects(seg)
    teeth = []
    for tid in FDI:
        row = {'tooth': tid}
        for key, value in [('hard', tid), ('pulp', tid + 100)]:
            row[key] = label_info(seg, boxes[value - 1] if value <= len(boxes) else None, value, spacing)
        issues = []
        if not row['hard']['voxels']:
            issues.append('missing-tooth')
        if not row['pulp']['voxels']:
            issues.append('missing-pulp')
        elif row['pulp']['voxels'] < 100:
            issues.append('very-small-pulp-requires-anatomical-review')
        if any(row[key].get('touchesVolumeEdge') for key in ['hard', 'pulp']):
            issues.append('truncated-at-volume-boundary')
        row['screeningIssues'] = issues
        row['pairedCandidate'] = not issues
        row['requiresDiagonalContactReview'] = any(row[key].get('components6', 0) > 1 for key in ['hard', 'pulp'])
        teeth.append(row)
    return {
        'case': case.name, 'shape': list(seg.shape), 'spacingMM': spacing.tolist(),
        'affine': image.affine.tolist(), 'axisCodes': list(nib.aff2axcodes(image.affine)),
        'files': {p.name: {'bytes': p.stat().st_size, 'sha256': hashlib.sha256(p.read_bytes()).hexdigest()}
                  for p in ([label_file] if label_file else [case / f for f in ['data.nii.gz', 'seg.nii.gz']])},
        'teeth': teeth,
        'pairedCandidates': [r['tooth'] for r in teeth if r['pairedCandidate']],
        'additionalCasesRequiredFor': [r['tooth'] for r in teeth if not r['pairedCandidate']],
        'limitations': [
            'Candidate screening is not an assertion of complete roots, full canals or mature anatomy',
            'No independent enamel, dentin, cementum or chamber/canal partition labels',
            'No missing tooth, branch or apex is synthesized or mirrored',
        ],
    }


def unit(vector):
    length = np.linalg.norm(vector)
    if length < 1e-8:
        raise ValueError('Degenerate tooth frame')
    return vector / length


def tooth_frame(seg, tid, affine):
    coords = np.argwhere((seg == tid) | (seg == tid + 100))
    if len(coords) < 100:
        raise ValueError(f'{tid}: missing tooth envelope')
    world = nib.affines.apply_affine(affine, coords)
    center = (world.min(0) + world.max(0)) / 2
    _, _, axes = np.linalg.svd(world - world.mean(0), full_matrices=False)
    crown = axes[0]
    expected = np.array([0., 0., -1. if tid < 30 else 1.])
    if crown @ expected < 0:
        crown = -crown
    q, number = divmod(tid, 10)
    neighbor = ({1: 21, 2: 11, 3: 41, 4: 31}[q] if number == 1 else tid - 1)
    neighbor_coords = np.argwhere((seg == neighbor) | (seg == neighbor + 100))
    while not len(neighbor_coords) and neighbor % 10 > 1:
        neighbor -= 1
        neighbor_coords = np.argwhere((seg == neighbor) | (seg == neighbor + 100))
    if not len(neighbor_coords):
        raise ValueError(f'{tid}: no mesial neighbour available for orientation')
    mesial = nib.affines.apply_affine(affine, neighbor_coords.mean(0)) - world.mean(0)
    mesial = unit(mesial - crown * (mesial @ crown))
    buccal = unit(np.cross(crown, mesial))
    # RAS: anterior for incisors, patient-right / left for posterior teeth.
    outward = np.array([1. if q in (1, 4) else -1., 1. if number <= 3 else 0., 0.])
    if buccal @ outward < 0:
        buccal = -buccal
    frame = np.vstack([buccal, crown, unit(np.cross(buccal, crown))])
    assert np.allclose(frame @ frame.T, np.eye(3), atol=1e-8) and np.linalg.det(frame) > 0.99999
    return coords, center, frame


def field_for(mask, spacing, sigma_mm):
    inside = ndimage.distance_transform_edt(mask, sampling=spacing)
    distance = inside - ndimage.distance_transform_edt(~mask, sampling=spacing)
    coarse = ndimage.gaussian_filter(distance, sigma=np.array(sigma_mm) / spacing)
    fine = ndimage.gaussian_filter(distance, sigma=0.105 / spacing)
    local_radius = ndimage.maximum_filter(inside, size=5)
    weight = np.clip((local_radius - 0.6) / 0.6, 0, 1)
    weight = weight * weight * (3 - 2 * weight)
    field = fine * (1 - weight) + coarse * weight
    return ndimage.zoom(field.astype(np.float32), 2, order=3, grid_mode=False)


def mesh_field(field, native_shape, origin, affine, center, frame, iterations=0, level=0.):
    step = (np.array(native_shape) - 1) / (np.array(field.shape) - 1)
    vertices, faces, _, _ = measure.marching_cubes(field, level, spacing=step)
    world = nib.affines.apply_affine(affine, vertices + origin)
    mesh = trimesh.Trimesh((world - center) @ frame.T, faces, process=True)
    if mesh.volume < 0:
        mesh.invert()
    if iterations:
        filter_taubin(mesh, lamb=0.5, nu=0.53, iterations=iterations)
    return mesh


def smooth_mesh(raw, iterations):
    # Keep the original connections where remeshing drops small anatomical features.
    mesh = raw.subdivide()
    filter_taubin(mesh, lamb=0.5, nu=0.53, iterations=iterations)
    return mesh


def topology(mesh):
    return {'watertight': bool(mesh.is_watertight), 'windingConsistent': bool(mesh.is_winding_consistent),
            'components': len(mesh.split(only_watertight=False)), 'euler': int(mesh.euler_number)}


def inside_mesh(mesh, points):
    inside = []
    for point in points:
        a, b, c = np.moveaxis(mesh.triangles - point, 1, 0)
        la, lb, lc = [np.linalg.norm(v, axis=1) for v in (a, b, c)]
        determinant = np.einsum('ij,ij->i', a, np.cross(b, c))
        denominator = la * lb * lc + np.einsum('ij,ij->i', a, b) * lc + np.einsum('ij,ij->i', b, c) * la + np.einsum('ij,ij->i', c, a) * lb
        winding = np.arctan2(determinant, denominator).sum() * 2
        inside.append(abs(winding) > 2 * np.pi)
    return np.array(inside)


def compare_mesh(raw, smooth, mask, spacing, tips):
    raw_topology, smooth_topology = topology(raw), topology(smooth)
    deviations = np.r_[cKDTree(raw.vertices).query(smooth.vertices)[0], cKDTree(smooth.vertices).query(raw.vertices)[0]]
    result = {
        **smooth_topology, 'rawTopology': raw_topology, 'triangles': len(smooth.faces),
        'volumeMM3': float(smooth.volume), 'voxelVolumeRatio': float(smooth.volume / (mask.sum() * np.prod(spacing))),
        'rawMeshVolumeRatio': float(smooth.volume / raw.volume), 'rawAreaRatio': float(smooth.area / raw.area),
        'symmetricVertexDeviationP95MM': float(np.quantile(deviations, 0.95)),
        'symmetricVertexDeviationMaxMM': float(deviations.max()),
        'deviationMethod': 'bidirectional nearest-vertex upper bound, not exact surface Hausdorff',
    }
    violations = []
    if smooth_topology != raw_topology or not smooth.is_watertight or not smooth.is_winding_consistent:
        violations.append('topology-or-closed-surface-changed')
    if result['symmetricVertexDeviationP95MM'] >= 0.3 or result['symmetricVertexDeviationMaxMM'] >= 0.6:
        violations.append('surface-deviation-exceeds-bound')
    if not 0.8 < result['voxelVolumeRatio'] < 1.05:
        violations.append('volume-outside-bound')
    if len(tips):
        contained = inside_mesh(smooth, tips)
        _, distance, _ = trimesh.proximity.closest_point_naive(smooth, tips)
        distance[contained] = 0
        result['rawSkeletonEndpoints'] = len(tips)
        result['endpointMaxOutsideMM'] = float(distance.max())
        if distance.max() >= 0.3:
            violations.append('resolved-pulp-tip-lost')
    result['violations'] = violations
    result['passed'] = not violations
    return result


def compare(case, image, seg, spacing, teeth, out):
    reports = []
    methods = {17: 'connected-mesh', 44: 'connected-mesh', 47: 'gentler-distance-field'} if case.name == 'F011' else {}
    for tid in teeth:
        coords, center, frame = tooth_frame(seg, tid, image.affine)
        if not np.any(seg == tid + 100):
            raise ValueError(f'{tid}: no paired pulp label')
        lo, hi = coords.min(0) - 5, coords.max(0) + 6
        if np.any(lo < 0) or np.any(hi > np.array(seg.shape)):
            raise ValueError(f'{tid}: truncated envelope, select another case')
        crop = seg[tuple(slice(a, b) for a, b in zip(lo, hi))]
        masks = {'outer': (crop == tid) | (crop == tid + 100), 'pulp': crop == tid + 100}
        report = {'tooth': tid, 'case': case.name, 'centerRAS': center.tolist(), 'localAxesRAS': frame.tolist(),
                  'labelVoxelsChanged': 0, 'labelComponentsDiscarded': 0,
                  'methods': {'outer': 'adaptive signed distance Gaussian + cubic 2x resampling + Taubin',
                              'pulp': 'original triangle connectivity + one subdivision + Taubin; no implicit remeshing'}, 'variants': {}}
        variants = {'raw': {}}
        presets = dict(PRESETS)
        if case.name == 'F037' and tid == 38:
            # Only adjust the estimated display boundary; the measured surfaces use the same smoothing.
            presets['smoother'] = {**PRESETS['smoother'], 'root_inner_offset_mm': 0.56}
        if tid in methods:
            presets['recovered'] = {**PRESETS['smoother'], 'outer_sigma_mm': 0.27, 'outer_iterations': 24,
                                    'outer_method': methods[tid]}
            if methods[tid] == 'connected-mesh':
                presets['recovered'].update(outer_mesh_iterations=120, root_inner_offset_mm=0.62 if tid == 17 else 0.56, pdl_outer_offset_mm=0.36)
        for tissue, mask in masks.items():
            raw = mesh_field(mask.astype(np.float32), mask.shape, lo, image.affine, center, frame, level=0.5)
            if tissue == 'outer':
                upper_ratios = [0.45, 0.41, 0.37, 0.38, 0.38, 0.37, 0.38, 0.39]
                lower_ratios = [0.42, 0.40, 0.41, 0.38, 0.36, 0.35, 0.35, 0.38]
                ratio = (upper_ratios if tid < 30 else lower_ratios)[tid % 10 - 1]
                cej = float(raw.bounds[1, 1] - np.ptp(raw.vertices[:, 1]) * ratio)
                report['estimatedPartitions'] = {'cervicalYMM': cej, 'canalStartYMM': cej - (1.5 if tid % 10 >= 6 else 0.8),
                                                   'crownInnerOffsetMM': 0.65, 'rootInnerOffsetMM': 0.12, 'pdlOuterOffsetMM': 0.20,
                                                   'status': 'display partitions only; not independent tissue labels'}
            if tissue == 'pulp':
                skeleton = skeletonize(mask, method='lee')
                degree = ndimage.convolve(skeleton.astype(np.int16), np.ones((3, 3, 3), np.int16)) - skeleton
                points = np.argwhere(skeleton & (degree <= 1))
                tips = (nib.affines.apply_affine(image.affine, points + lo) - center) @ frame.T
            else:
                tips = np.empty((0, 3))
            variants['raw'][tissue] = raw
            for preset, config in presets.items():
                if tissue == 'pulp':
                    smooth = smooth_mesh(raw, config['pulp_iterations'])
                else:
                    field = field_for(mask, spacing, config['outer_sigma_mm'])
                    smooth = mesh_field(field, mask.shape, lo, image.affine, center, frame, config['outer_iterations'])
                    if config.get('outer_method') == 'connected-mesh':
                        smooth = smooth_mesh(raw, config['outer_mesh_iterations'])
                    if preset in ('smoother', 'recovered'):
                        for name, level in [('crown-inner', 0.65), ('root-inner', config.get('root_inner_offset_mm', 0.12)), ('pdl-outer', -config.get('pdl_outer_offset_mm', 0.20))]:
                            variants.setdefault(preset, {})[name] = mesh_field(field, mask.shape, lo, image.affine, center, frame, config['outer_iterations'], level=level)
                variants.setdefault(preset, {})[tissue] = smooth
                metrics = compare_mesh(raw, smooth, mask, spacing, tips)
                if tissue == 'outer' and not 0.9 < metrics['voxelVolumeRatio'] < 1.05:
                    metrics['violations'].append('outer-volume-outside-bound')
                    metrics['passed'] = False
                if tissue == 'outer' and preset == 'recovered':
                    shift = abs(float(smooth.bounds[0, 1] - raw.bounds[0, 1]))
                    metrics['apicalExtentShiftMM'] = shift
                    if shift >= 0.3:
                        metrics['violations'].append('outer-apical-extent-changed')
                        metrics['passed'] = False
                report['variants'].setdefault(preset, {'parameters': config})[tissue] = metrics
                print(f'{tid}/{preset}/{tissue}: passed={metrics["passed"]}, p95={metrics["symmetricVertexDeviationP95MM"]:.3f} mm, volume={metrics["voxelVolumeRatio"]:.3f}', flush=True)
        for preset, parts in variants.items():
            scene = trimesh.Scene()
            for tissue, mesh in parts.items():
                scene.add_geometry(mesh, node_name=f'{tissue}-{tid}', geom_name=f'{tissue}-{tid}')
            path = out / f'{tid}-{preset}.glb'
            path.parent.mkdir(parents=True, exist_ok=True)
            scene.export(path)
        save_json(out / f'{tid}-metrics.json', report)
        reports.append(report)
    save_json(out / 'comparison.json', {'case': case.name, 'teeth': reports,
              'productionAssetsChanged': False, 'labelVoxelsChanged': 0,
              'limitations': ['Smoothing comparisons only; not a 32-tooth replacement release',
                              'Native 0.3 mm labels do not resolve every canal or anatomical foramen']})
    if not all(r['variants'].get('recovered', r['variants']['smoother'])[t]['passed'] for r in reports for t in ('outer', 'pulp')):
        raise ValueError('One or more stronger-smoothing comparisons failed; diagnostics retained, no production asset changed')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('operation', choices=['audit', 'compare'])
    parser.add_argument('--case', type=Path, default=ROOT.parent / 'toothfairy3' / 'F011')
    parser.add_argument('--labels-only', type=Path, help='Use the segmentation affine without claiming raw CT verification')
    parser.add_argument('--teeth', type=int, nargs='+', default=[11, 14, 16])
    parser.add_argument('--out', type=Path, default=ROOT / 'qa-results' / 'toothfairy3')
    args = parser.parse_args()
    if any(tid not in FDI for tid in args.teeth):
        parser.error('Expected permanent FDI tooth numbers')
    image, seg, spacing = load_case(args.case, args.labels_only)
    inventory = audit(args.case, image, seg, spacing, args.labels_only)
    save_json(args.out / f'{args.case.name}-inventory.json', inventory)
    print(json.dumps({k: inventory[k] for k in ['case', 'pairedCandidates', 'additionalCasesRequiredFor']}, indent=2), flush=True)
    if args.operation == 'compare':
        compare(args.case, image, seg, spacing, args.teeth, args.out / 'smoothing')


if __name__ == '__main__':
    main()
