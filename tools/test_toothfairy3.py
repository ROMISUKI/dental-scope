import unittest

import numpy as np
import trimesh

from toothfairy3 import inside_mesh, label_info, smooth_mesh, topology, unit


class AnatomyValidationTests(unittest.TestCase):
    def test_inside_uses_real_closed_geometry(self):
        mesh = trimesh.creation.icosphere(subdivisions=2, radius=1.)
        np.testing.assert_array_equal(inside_mesh(mesh, np.array([[0., 0., 0.], [2., 0., 0.]])), [True, False])
        self.assertEqual(topology(mesh)['components'], 1)

    def test_inventory_retains_single_voxel_fragments(self):
        seg = np.zeros((8, 8, 8), np.uint8)
        seg[2:4, 2:4, 2:4] = 11
        seg[5, 5, 5] = 11
        info = label_info(seg, (slice(2, 6),) * 3, 11, np.array([0.3] * 3))
        self.assertEqual(info['voxels'], 9)
        self.assertEqual(info['componentSizes6'], [8, 1])
        self.assertFalse(info['touchesVolumeEdge'])

    def test_degenerate_frame_fails(self):
        with self.assertRaisesRegex(ValueError, 'Degenerate'):
            unit(np.zeros(3))

    def test_pulp_smoothing_preserves_a_closed_isthmus_loop(self):
        raw = trimesh.creation.torus(major_radius=1., minor_radius=0.3, major_sections=16, minor_sections=12)
        smooth = smooth_mesh(raw, 48)
        self.assertEqual(topology(raw), topology(smooth))
        self.assertEqual(smooth.euler_number, 0)
        self.assertGreater(len(smooth.vertices), len(raw.vertices))
        self.assertGreater(smooth.volume, raw.volume * 0.8)


if __name__ == '__main__':
    unittest.main()
